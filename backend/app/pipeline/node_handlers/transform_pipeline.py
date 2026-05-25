"""
TransformPipelineHandler — inlines a referenced sub-pipeline's SQL nodes into the
main pipeline's bridge CTE chain.

A "transform-pipeline" node (also called "run-transformation") is a stub with
code = "SELECT 1".  At prepare() time we:
  1. Detect the node by type or by transformationPipelineId in config.
  2. Load the referenced sub-pipeline from the DB.
  3. Walk its non-bridge nodes in topological order.
  4. For each node, resolve its SQL via:
       a. Saved pipeline_component.code
       b. node.config["code"] / node.config["sql"]
       c. Backend code generator (generate_code) — result is persisted back.
  5. Add each resolved SQL as a SqlNodeConfig into the main context.

The stub's SELECT 1 code is NEVER used.

execute() delegates to SqlNodeHandler for the assembled SQL — transform-pipeline
nodes themselves do not execute independently; their SQL is absorbed into the
bridge CTE by bridge_assembler.py.
"""
from __future__ import annotations

import logging
from typing import Any, Optional
from uuid import UUID

from app.pipeline.node_handlers import BaseNodeHandler, SqlNodeConfig

logger = logging.getLogger(__name__)

# Node type strings this handler covers
_TYPES = ["run-transformation", "transform-pipeline"]


class TransformPipelineHandler(BaseNodeHandler):
    """
    Inlines sub-pipeline SQL nodes into the calling pipeline's sql_node_configs.

    prepare() returns a *list* of SqlNodeConfigs (one per non-bridge node in
    the sub-pipeline), or an empty list if nothing could be resolved.
    The caller must handle list returns (context.route() iterates them).
    """

    node_types = _TYPES

    # ── prepare ───────────────────────────────────────────────────────────────

    def prepare(
        self, node: dict, component: Any, context: Any
    ) -> Optional[list[SqlNodeConfig]]:
        node_def    = node
        node_id     = node_def.get("id", "")
        node_data   = node_def.get("data", {})
        comp_cfg    = (component.config or {}) if component else {}
        nd_cfg      = {**node_def.get("config", {}), **node_data.get("config", {})}
        merged_cfg  = {**comp_cfg, **nd_cfg}

        transform_pipeline_id = (
            merged_cfg.get("transformationPipelineId")
            or merged_cfg.get("pipelineId")
            or ""
        )
        if not transform_pipeline_id:
            return None

        db           = getattr(context, "db", None)
        workspace_id = getattr(context, "workspace_id", None)
        if db is None or workspace_id is None:
            logger.warning("TransformPipelineHandler: context.db / workspace_id missing")
            return None

        from app.models.pipeline_components import PipelineComponent  # noqa: PLC0415
        from app.models.pipelines import Pipeline                      # noqa: PLC0415
        from app.services.pipelines.code_merger import CodeMergerService  # noqa: PLC0415
        from app.temporal.pipeline_service import TemporalPipelineService  # noqa: PLC0415

        svc          = TemporalPipelineService()
        code_merger  = CodeMergerService()

        try:
            t_pipeline = (
                db.query(Pipeline)
                .filter(
                    Pipeline.id == UUID(transform_pipeline_id),
                    Pipeline.workspace_id == UUID(str(workspace_id)),
                    Pipeline.deleted_at.is_(None),
                )
                .first()
            )
            if not t_pipeline:
                logger.warning("TransformPipelineHandler: sub-pipeline %s not found", transform_pipeline_id)
                return None

            t_comps = (
                db.query(PipelineComponent)
                .filter(
                    PipelineComponent.pipeline_id == t_pipeline.id,
                    PipelineComponent.workspace_id == UUID(str(workspace_id)),
                    PipelineComponent.deleted_at.is_(None),
                )
                .all()
            )
            t_comp_map = {c.node_id: c for c in t_comps}

            t_draft = t_pipeline.drafts[-1] if t_pipeline.drafts else {}
            t_nodes = t_draft.get("nodes", [])
            t_conns = t_draft.get("connections", [])

            t_ids   = [n["id"] for n in t_nodes if n.get("type") != "start"]
            t_edges = [
                (c.get("source") or c.get("source_node"), c.get("target") or c.get("target_node"))
                for c in t_conns
                if (c.get("source") or c.get("source_node")) and (c.get("target") or c.get("target_node"))
            ]
            t_sorted = code_merger._topological_sort(t_ids, t_edges)

            logger.info(
                "TransformPipelineHandler %s: sub-pipeline %s — %d nodes, %d components",
                node_id, transform_pipeline_id, len(t_nodes), len(t_comps),
            )

            _BRIDGE_SKIP = (
                "table-input", "multi-table-input",
                "table-output", "rewrite-table", "table-update",
                "start", "mapping",
            )

            node_name = svc._resolve_node_name(node_def, node_def.get("type", ""), component)
            results: list[SqlNodeConfig] = []

            for t_nid in t_sorted:
                t_node = next((n for n in t_nodes if n["id"] == t_nid), {})
                t_type = t_node.get("type", "")
                if t_type in _BRIDGE_SKIP:
                    continue

                t_comp     = t_comp_map.get(t_nid)
                t_comp_cfg = (t_comp.config or {}) if t_comp else {}
                t_nd_data  = t_node.get("data", {})
                t_merged   = {
                    **t_nd_data.get("config", {}),
                    **t_node.get("config", {}),
                    **t_comp_cfg,
                }

                # Resolution cascade: config.code → code generator
                # For nodes with a transformType (pii-masking, filter, dedup, null-handling, etc.)
                # always regenerate from the current config so user changes are reflected immediately.
                # For hand-authored SQL (custom scripts, etc.) the saved code is used as-is.
                has_transform_type = bool(t_merged.get("transformType"))

                if has_transform_type:
                    # Always regenerate so the current config drives the SQL
                    t_code = _generate_and_persist(
                        t_node, t_type, t_merged, t_comp, t_pipeline, workspace_id, db
                    )
                else:
                    t_code = (t_comp.code or "").strip() if t_comp else ""
                    if not t_code:
                        t_code = (t_merged.get("code") or t_merged.get("sql") or "").strip()
                    if not t_code or "{{" in t_code:
                        t_code = _generate_and_persist(
                            t_node, t_type, t_merged, t_comp, t_pipeline, workspace_id, db
                        )

                if not t_code or "{{" in t_code:
                    logger.info(
                        "TransformPipelineHandler: sub-node %s (type=%s) — no usable code, skipping",
                        t_nid, t_type,
                    )
                    continue

                logger.info(
                    "TransformPipelineHandler: inlined sub-node %s (type=%s, len=%d)",
                    t_nid, t_type, len(t_code),
                )
                results.append(SqlNodeConfig(
                    node_id=f"{node_id}::{t_nid}",
                    node_name=node_name,
                    node_type=t_type,
                    is_dry_run=context.is_dry_run,
                    code=t_code,
                    target_table="",
                    post_processing={},
                    bridge_steps=[],
                ))

            # Mark this node so the standalone run-transformation handler below
            # in pipeline_service.py doesn't double-execute it.
            inlined = getattr(context, "bridge_inlined_run_transforms", None)
            if inlined is not None:
                inlined.add(node_id)

            return results if results else None

        except Exception as exc:
            logger.warning("TransformPipelineHandler: failed to inline %s — %s", transform_pipeline_id, exc)
            return None

    # ── execute ───────────────────────────────────────────────────────────────

    def execute(self, config: Any, context: Any) -> Any:
        """
        Transform-pipeline nodes do not execute independently.

        Their SQL is absorbed into the bridge CTE assembled by bridge_assembler.py.
        If somehow a SqlNodeConfig produced by this handler ends up in sql_nodes,
        delegate to SqlNodeHandler.execute().
        """
        from app.pipeline.node_handlers.sql import SqlNodeHandler  # noqa: PLC0415
        return SqlNodeHandler().execute(config, context)


# ── Code generator fallback ───────────────────────────────────────────────────

def _generate_and_persist(
    t_node: dict,
    t_type: str,
    t_merged_cfg: dict,
    t_comp: Any,
    t_pipeline: Any,
    workspace_id: Any,
    db: Any,
) -> str:
    """
    Generate SQL for a sub-node using the backend code generator, then persist
    the result to pipeline_components so future runs use the saved code directly.
    """
    from app.models.pipeline_components import PipelineComponent  # noqa: PLC0415
    from app.schemas.code_generation import CodeGenerationRequest  # noqa: PLC0415
    from app.services.pipelines.code_generator import generate_code  # noqa: PLC0415
    from uuid import UUID  # noqa: PLC0415

    try:
        label = t_node.get("label", "") or t_type
        req   = CodeGenerationRequest(
            node_type=t_type, node_label=label, config=t_merged_cfg
        )
        gen    = generate_code(req, db)
        t_code = (gen.get("sql") or "").strip()

        if not t_code or "No template" in t_code or "{{" in t_code:
            return ""

        logger.info(
            "TransformPipelineHandler: generated SQL for sub-node %s (type=%s, len=%d)",
            t_node.get("id", "?"), t_type, len(t_code),
        )

        # Persist so next run hits the fast path
        try:
            if t_comp:
                t_comp.code = t_code
                db.add(t_comp)
            else:
                db.add(PipelineComponent(
                    pipeline_id=t_pipeline.id,
                    node_id=t_node.get("id", ""),
                    code=t_code,
                    language="sql",
                    config=t_merged_cfg,
                    workspace_id=UUID(str(workspace_id)),
                    created_by=None,
                    updated_by=None,
                ))
            db.commit()
        except Exception as save_err:
            db.rollback()
            logger.warning("Failed to persist generated code for %s: %s", t_node.get("id"), save_err)

        return t_code

    except Exception as gen_err:
        logger.warning("Code generation fallback failed for %s: %s", t_node.get("id"), gen_err)
        return ""
