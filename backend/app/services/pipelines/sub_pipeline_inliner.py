"""
Sub-pipeline inliner — load a referenced pipeline and return its nodes as
executable step configs.

Two near-identical ~400-line blocks existed in TemporalPipelineService:
  • bridge path  (~lines 595–837)  — appended to sql_node_configs
  • transform path (~lines 1678–2012) — appended to transformation_sql_nodes

Both are replaced by a single call to inline_sub_pipeline().
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.services.pipelines.code_merger import CodeMergerService

logger = logging.getLogger(__name__)

# ── Node type constants ───────────────────────────────────────────────────────

BRIDGE_INPUT_TYPES = ("table-input", "multi-table-input")
BRIDGE_OUTPUT_TYPES = ("table-output", "rewrite-table", "table-update")
BRIDGE_TYPES = BRIDGE_INPUT_TYPES + BRIDGE_OUTPUT_TYPES

_SKIP_TYPES = BRIDGE_TYPES + (
    "start",
    "mapping",
    "source",
    "source-table",
    "s3-load",
    "python-execution",
    "logic",
)

_SNOWPARK_PATTERNS = (
    "df.with_column(", "df.filter(", "df.select(", "df.drop(", "df.rename(",
    "df.sort(", "df.limit(", "df.join(", "df.union(", "df.distinct(",
    "df.group_by(", "df.agg(", "df.write.",
    "session.table(", "session.sql(", "session.create_dataframe(",
    ".collect()", ".to_pandas()", ".write.mode(", ".save_as_table(",
    "lit(", "col(",
)


# ── Return type ───────────────────────────────────────────────────────────────

@dataclass
class InlinedPipeline:
    """Result of inlining a referenced sub-pipeline."""

    sql_nodes: list[dict] = field(default_factory=list)
    python_nodes: list[dict] = field(default_factory=list)
    source_table_ref: str = ""
    target_table_ref: str = ""
    output_write_mode: str = "append"
    output_order_by: str = ""
    output_col_mapping: list[dict] = field(default_factory=list)
    output_node_type: str = ""


# ── Helpers ───────────────────────────────────────────────────────────────────

def _quote_id(name: str) -> str:
    """Always quote identifiers to preserve mixed-case in Snowflake."""
    if not name:
        return name
    if name.startswith('"') and name.endswith('"'):
        return name
    return f'"{name}"'


def _is_unusable_for_cte(code: str, merged_cfg: dict | None = None) -> bool:
    """Return True if *code* cannot be used as the body of a SQL CTE step."""
    if not code or not code.strip():
        return True

    # Known stub patterns
    if "SELECT 1" in code:
        return True
    if "transform-pipeline node" in code or "run-transformation node" in code:
        return True

    # Old PII format (pre-REPLACE fix)
    if "_masked" in code and "* REPLACE" not in code:
        return True

    # Unquoted PII column check (bridge path)
    if merged_cfg:
        pii_cols = list(
            merged_cfg.get("columns") or
            ([merged_cfg.get("column")] if merged_cfg.get("column") else [])
        )
        if any(
            f"LENGTH({c})" in code or f"MD5({c})" in code or f"LEFT({c}" in code
            for c in pii_cols if c and not c.startswith('"')
        ):
            return True

    upper = code.upper().lstrip()

    # DDL/DML that cannot appear inside a CTE
    for bad in ("COPY INTO", "INSERT INTO", "CREATE ", "DROP ", "TRUNCATE",
                "MERGE INTO", "UPDATE ", "DELETE "):
        if upper.startswith(bad):
            return True

    # Python code patterns
    if "df[" in code or "pandas" in code or "import " in code:
        return True
    if any(p in code for p in _SNOWPARK_PATTERNS):
        return True
    # Python assignment expressions (e.g. `result = df.with_column(...)`)
    if re.search(r"^\s*\w+\s*=\s*\w+\.", code, re.MULTILINE):
        return True

    # Comment-only stubs
    lines = [ln.strip() for ln in code.splitlines() if ln.strip()]
    non_comment = [ln for ln in lines if not ln.startswith("--")]
    if not non_comment:
        return True

    # Common placeholder stubs
    if code.strip() in (
        "-- Custom SQL\nSELECT * FROM source_data;",
        "-- Custom SQL\nSELECT * FROM source_data",
        "SELECT *\nFROM source_data",
    ):
        return True

    return False


def _is_python_code(code: str, merged_cfg: dict) -> bool:
    """Return True when code should execute as Python/Snowpark, not SQL."""
    lang = (merged_cfg.get("codeLanguage") or merged_cfg.get("language") or "").lower()
    if lang == "python":
        return True
    # Check scriptCode.language for custom:script nodes
    script_code = merged_cfg.get("scriptCode") or merged_cfg.get("script_code") or {}
    if isinstance(script_code, dict):
        script_lang = (script_code.get("language") or "").lower()
        if script_lang == "python":
            return True
    return bool(code and any(p in code for p in _SNOWPARK_PATTERNS))


def _resolve_code(
    t_comp,
    t_merged_cfg: dict,
    t_type: str,
    t_nid: str,
    pipeline_id: UUID,
    workspace_id: UUID,
    db: Session,
) -> str:
    """
    Resolve executable code for a sub-pipeline node via three-step fallback:
      1. component.code (reject stubs)
      2. merged_cfg["code"] / ["sql"]
      3. code generator (auto-persist on success)

    For rules: and transform-pipeline: nodes, always regenerate from config
    to ensure code reflects current visual config (not stale persisted code).

    Returns empty string if nothing usable is found.
    """
    # For rules/transform-pipeline nodes: always regenerate from config
    # (visual config may have changed without re-running the pipeline directly)
    _is_user_modified = t_comp and getattr(t_comp, "code_modified", False)
    if t_type.startswith(("rules", "transform-pipeline")) and not _is_user_modified:
        try:
            from app.services.pipelines.components import build_component

            resolved_type = t_type
            if t_type == "transform-pipeline":
                tt = (
                    t_merged_cfg.get("transformType")
                    or t_merged_cfg.get("transform_type")
                    or t_merged_cfg.get("subtype")
                )
                if tt:
                    resolved_type = f"transform-pipeline:{tt}"
            elif t_type == "rules":
                # Bare "rules" → resolve to qualified type
                st = t_merged_cfg.get("subtype") or "business-rule"
                resolved_type = f"rules:{st}"

            _component = build_component(resolved_type)
            _normalized = _component.normalize_config(t_merged_cfg)
            generated = _component.config_to_code(_normalized, "sql")
            gen_ok = (
                bool(generated)
                and "No template" not in generated
                and "{{" not in generated
                and not _is_unusable_for_cte(generated, t_merged_cfg)
            )
            if gen_ok:
                logger.info(
                    "[sub-pipeline-inline] sub-node %s (type=%s) — regenerated from config (len=%d)",
                    t_nid[:8], t_type, len(generated),
                )
                # Persist updated code
                try:
                    if t_comp:
                        t_comp.code = generated
                        db.add(t_comp)
                        db.commit()
                except Exception as _save_err:
                    db.rollback()
                    logger.warning(
                        "[sub-pipeline-inline] failed to persist regenerated code for %s: %s",
                        t_nid[:8], _save_err,
                    )
                return generated
        except Exception as _regen_err:
            logger.warning(
                "[sub-pipeline-inline] regeneration failed for %s (type=%s): %s — falling back",
                t_nid[:8], t_type, _regen_err,
            )

    # Step 1: saved component code
    raw = (t_comp.code or "").strip() if t_comp else ""
    code = "" if _is_unusable_for_cte(raw, t_merged_cfg) else raw
    if raw and not code:
        logger.info("[sub-pipeline-inline] sub-node %s — component code is a stub, trying fallbacks", t_nid[:8])

    # Step 2: inline code from config
    if not code:
        code = (t_merged_cfg.get("code") or t_merged_cfg.get("sql") or "").strip()
        if code:
            logger.info("[sub-pipeline-inline] sub-node %s — using config.code (len=%d)", t_nid[:8], len(code))

    # Step 3: component factory code generation
    if not code or "{{" in code:
        try:
            from app.services.pipelines.components import build_component

            # Resolve qualified type from config (same logic as code_generation router)
            resolved_type = t_type
            if t_type == "transform-pipeline":
                tt = (
                    t_merged_cfg.get("transformType")
                    or t_merged_cfg.get("transform_type")
                    or t_merged_cfg.get("subtype")
                )
                if not tt:
                    # Try to derive from node label
                    _label = t_node_def.get("label", "")
                    if _label:
                        tt = re.sub(r"([a-z])([A-Z])", r"\1-\2", _label).replace(" ", "-").lower()
                if tt:
                    resolved_type = f"transform-pipeline:{tt}"
            elif t_type == "custom":
                action = t_merged_cfg.get("action")
                if action:
                    resolved_type = f"custom:{action}"
            elif t_type == "rules":
                # Try subtype or label-based resolution
                st = t_merged_cfg.get("subtype")
                if not st:
                    _label = t_node_def.get("label", "")
                    if _label:
                        st = re.sub(r"([a-z])([A-Z])", r"\1-\2", _label).replace(" ", "-").lower()
                if st:
                    resolved_type = f"rules:{st}"

            _component = build_component(resolved_type)
            _normalized = _component.normalize_config(t_merged_cfg)
            generated = _component.config_to_code(_normalized, "sql")
            gen_ok = (
                bool(generated)
                and "No template" not in generated
                and "{{" not in generated
                and not _is_unusable_for_cte(generated, t_merged_cfg)
            )
            if gen_ok:
                code = generated
                logger.info(
                    "[sub-pipeline-inline] sub-node %s (type=%s) — generated SQL accepted (len=%d)",
                    t_nid[:8], t_type, len(code),
                )
                # Persist for future runs
                try:
                    if t_comp:
                        t_comp.code = code
                        db.add(t_comp)
                    else:
                        db.add(PipelineComponent(
                            pipeline_id=pipeline_id,
                            node_id=t_nid,
                            code=code,
                            language="sql",
                            config=t_merged_cfg,
                            workspace_id=workspace_id,
                            created_by=None,
                            updated_by=None,
                        ))
                    db.commit()
                except Exception as _save_err:
                    db.rollback()
                    logger.warning(
                        "[sub-pipeline-inline] failed to persist code for %s: %s",
                        t_nid[:8], _save_err,
                    )
            else:
                logger.warning(
                    "[sub-pipeline-inline] sub-node %s — generated SQL rejected: %r",
                    t_nid[:8], generated[:80] if generated else "",
                )
        except Exception as _gen_err:
            logger.warning(
                "[sub-pipeline-inline] code generation failed for %s: %s",
                t_nid[:8], _gen_err,
            )

    return code


# ── Public API ────────────────────────────────────────────────────────────────

def inline_sub_pipeline(
    db: Session,
    pipeline_id: str,
    workspace_id: UUID,
    parent_node_id: str,
    parent_node_name: str,
    code_merger: CodeMergerService,
    runtime_config: dict | None = None,
) -> InlinedPipeline:
    """
    Load the pipeline identified by *pipeline_id*, topologically sort its nodes,
    resolve executable code for each non-bridge node, and return an
    :class:`InlinedPipeline` with sql_nodes, python_nodes, and bridge table info.

    Args:
        db:               SQLAlchemy session.
        pipeline_id:      UUID string of the referenced pipeline.
        workspace_id:     Caller's workspace UUID.
        parent_node_id:   ID of the run-transformation node — used to build compound
                          node IDs like ``"<parent>::<sub_node>"``.
        parent_node_name: Human-readable name for the parent node (used as node_name
                          on every returned step, matching existing behaviour).
        code_merger:      CodeMergerService instance (provides _topological_sort).
        runtime_config:   Runtime config dict; used to fall back to its "database"
                          when the output bridge node has no database configured.

    Returns:
        :class:`InlinedPipeline` — empty if the referenced pipeline is not found.
    """
    result = InlinedPipeline()

    # ── 1. Load pipeline ──────────────────────────────────────────────────────
    try:
        pipeline_uuid = UUID(pipeline_id)
    except (ValueError, AttributeError):
        logger.warning("[sub-pipeline-inline] invalid pipeline_id %r", pipeline_id)
        return result

    t_pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_uuid,
            Pipeline.workspace_id == workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )
    if not t_pipeline:
        logger.warning("[sub-pipeline-inline] pipeline %s not found", pipeline_id)
        return result

    # ── 2. Load components ────────────────────────────────────────────────────
    t_comps = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.pipeline_id == t_pipeline.id,
            PipelineComponent.workspace_id == workspace_id,
            PipelineComponent.deleted_at.is_(None),
        )
        .all()
    )
    t_comp_map = {c.node_id: c for c in t_comps}

    # ── 3. Extract draft ──────────────────────────────────────────────────────
    t_draft = t_pipeline.drafts[-1] if t_pipeline.drafts else {}
    t_nodes = t_draft.get("nodes", [])
    t_conns = t_draft.get("connections", [])

    logger.info(
        "[sub-pipeline-inline] pipeline %s: %d nodes, %d components",
        pipeline_id, len(t_nodes), len(t_comps),
    )

    # ── 4. Topological sort ───────────────────────────────────────────────────
    t_ids = [n["id"] for n in t_nodes if (n.get("type", "") or n.get("data", {}).get("node_type", "")) != "start"]
    t_edges = [
        (c.get("source") or c.get("source_node", ""), c.get("target") or c.get("target_node", ""))
        for c in t_conns
        if (c.get("source") or c.get("source_node")) and (c.get("target") or c.get("target_node"))
    ]
    t_sorted = code_merger._topological_sort(t_ids, t_edges)

    t_node_type_map = {n["id"]: (n.get("type", "") or n.get("data", {}).get("node_type", "")) for n in t_nodes}

    # ── 5. Resolve source_table_ref from bridge input node ────────────────────
    for t_node in t_nodes:
        _node_type = t_node.get("type", "") or t_node.get("data", {}).get("node_type", "")
        if _node_type not in BRIDGE_INPUT_TYPES:
            continue
        t_cfg = {**(t_node.get("config") or {})}
        t_comp = t_comp_map.get(t_node["id"])
        if t_comp and t_comp.config:
            t_cfg = {**t_comp.config, **t_cfg}
        db_ = _quote_id(t_cfg.get("database", ""))
        schema_ = _quote_id(t_cfg.get("schema", ""))
        table_ = _quote_id(t_cfg.get("table", ""))
        if db_ and schema_ and table_:
            result.source_table_ref = f"{db_}.{schema_}.{table_}"
        elif schema_ and table_:
            result.source_table_ref = f"{schema_}.{table_}"
        elif table_:
            result.source_table_ref = table_
        break

    # ── 6. Resolve target_table_ref + output config from bridge output node ───
    for t_node in t_nodes:
        t_type = t_node.get("type", "") or t_node.get("data", {}).get("node_type", "")
        if t_type not in BRIDGE_OUTPUT_TYPES:
            continue
        result.output_node_type = t_type
        t_cfg = {**(t_node.get("config") or {})}
        t_comp = t_comp_map.get(t_node["id"])
        if t_comp and t_comp.config:
            t_cfg = {**t_comp.config, **t_cfg}
        db_ = _quote_id(t_cfg.get("database", ""))
        schema_ = _quote_id(t_cfg.get("schema", ""))
        table_ = _quote_id(t_cfg.get("table", ""))
        if not db_ and runtime_config:
            db_ = _quote_id(runtime_config.get("database", ""))
        result.output_write_mode = (
            t_cfg.get("write_mode") or t_cfg.get("writeMode") or "append"
        )
        result.output_order_by = (
            t_cfg.get("order_by") or t_cfg.get("orderBy") or ""
        )
        raw_pairs = (
            t_cfg.get("column_mapping_pairs") or t_cfg.get("columnMappingPairs") or []
        )
        result.output_col_mapping = raw_pairs if isinstance(raw_pairs, list) else []
        if db_ and schema_ and table_:
            result.target_table_ref = f"{db_}.{schema_}.{table_}"
        elif schema_ and table_:
            result.target_table_ref = f"{schema_}.{table_}"
        elif table_:
            result.target_table_ref = table_
        break

    # ── 7. Walk sorted nodes → classify and resolve code ─────────────────────
    for t_nid in t_sorted:
        t_type = t_node_type_map.get(t_nid, "")

        if t_type in _SKIP_TYPES:
            continue

        t_comp = t_comp_map.get(t_nid)
        t_comp_cfg = (t_comp.config or {}) if t_comp else {}

        # Skip mapping nodes identified by component config
        if t_comp_cfg.get("mappingConfig"):
            continue

        logger.info(
            "[sub-pipeline-inline] processing node %s type=%r comp_code_len=%d config_keys=%s",
            t_nid[:8], t_type,
            len(t_comp.code or "") if t_comp else 0,
            list(t_comp_cfg.keys())[:10],
        )

        # Skip source connector nodes identified by component config
        if t_comp_cfg.get("connection_id") or t_comp_cfg.get("connectionId"):
            continue

        t_node_def = next((n for n in t_nodes if n["id"] == t_nid), {})
        t_node_data = t_node_def.get("data", {})
        t_merged_cfg: dict = {
            **t_node_data.get("config", {}),
            **t_node_def.get("config", {}),
            **t_comp_cfg,
        }

        # Python node: collect separately
        raw_for_py = (t_comp.code or "").strip() if t_comp else ""
        py_code = (raw_for_py or t_merged_cfg.get("code") or "").strip()
        if _is_python_code(py_code, t_merged_cfg):
            if py_code:
                # Use the sub-node's own label for visibility in logs
                sub_node_label = (
                    t_node_def.get("label")
                    or t_node_def.get("data", {}).get("label")
                    or t_nid[:8]
                )
                result.python_nodes.append({
                    "node_id":   f"{parent_node_id}::py::{t_nid}",
                    "node_name": f"{parent_node_name} > {sub_node_label}",
                    "code":      py_code,
                })
                logger.info(
                    "[sub-pipeline-inline] Python node %s queued for Snowpark",
                    t_nid[:8],
                )
            continue

        # SQL node: resolve via 3-step fallback
        code = _resolve_code(
            t_comp, t_merged_cfg, t_type, t_nid,
            t_pipeline.id, workspace_id, db,
        )

        if not code or "{{" in code or "SELECT 1" in code or "transform-pipeline node" in code:
            logger.warning(
                "[sub-pipeline-inline] sub-node %s (type=%s) — no usable code after all fallbacks, skipping",
                t_nid[:8], t_type,
            )
            continue

        # Resolve `source_data` placeholder with the actual source table ref
        if "source_data" in code and result.source_table_ref:
            code = code.replace("source_data", result.source_table_ref)

        # Use the sub-node's own label for visibility in logs
        sub_node_label = (
            t_node_def.get("label")
            or t_node_def.get("data", {}).get("label")
            or t_nid[:8]
        )

        result.sql_nodes.append({
            "node_id":        f"{parent_node_id}::{t_nid}",
            "node_name":      f"{parent_node_name} > {sub_node_label}",
            "code":           code,
            "post_processing": {},
        })
        logger.info(
            "[sub-pipeline-inline] inlined %s (len=%d) preview=%r",
            t_nid[:8], len(code), code[:80],
        )

    logger.info(
        "[sub-pipeline-inline] FINAL RESULT: sql_nodes=%d python_nodes=%d "
        "source=%r target=%r output_type=%r node_names=%s",
        len(result.sql_nodes), len(result.python_nodes),
        result.source_table_ref, result.target_table_ref,
        result.output_node_type,
        [sn["node_name"] for sn in result.sql_nodes],
    )

    return result
