"""
bridge_assembler.py — assembles the bridge CTE chain from registered bridge nodes.

Called by pipeline_service.py after all nodes have been processed by their
handlers.  Reads context.direct_bridge_input and context.direct_bridge_output,
then:

  1. Resolves source_table_ref from the bridge input node config.
  2. Resolves target_table_ref + write config from the bridge output node config.
  3. Replaces `source_data` placeholders in every sql_node with the real table ref.
  4. Wraps SQL nodes in a WITH … CTE chain.
  5. Generates runtime-appropriate write SQL (CREATE OR REPLACE / INSERT INTO / etc.)
  6. Appends the final SqlNodeConfig(s) to context.sql_nodes.

If no bridge input or output is registered, the function is a no-op.
"""
from __future__ import annotations

import logging
from typing import Any

from app.pipeline.node_handlers import SqlNodeConfig

logger = logging.getLogger(__name__)


# ── Identifier quoting ────────────────────────────────────────────────────────

def _quote(name: str) -> str:
    """Always quote SQL identifiers to preserve case and handle reserved words."""
    if not name:
        return name
    if name.startswith('"') and name.endswith('"'):
        return name  # already quoted
    return f'"{name}"'


# ── Write SQL generation (runtime-aware) ─────────────────────────────────────

def _build_write_statements(
    runtime_type: str,
    output_type: str,
    write_mode: str,
    target: str,
    select_sql: str,
    order_by: str = "",
    is_dry_run: bool = False,
    dry_run_row_limit: int = 1,
) -> list[dict]:
    """
    Generate runtime-appropriate write statement(s) for the bridge output.

    Returns a list of {"id": str, "code": str} dicts.
    Multiple statements are returned for append/truncate modes.
    """
    order_clause = f" ORDER BY {order_by}" if order_by else ""

    # For dry runs, limit the number of rows written
    if is_dry_run:
        select_sql = f"SELECT * FROM ({select_sql}) AS __dry_run_limit LIMIT {dry_run_row_limit}"

    if output_type == "rewrite-table":
        if runtime_type in ("snowflake", "bigquery", "databricks"):
            sql = f"CREATE OR REPLACE TABLE {target} AS\n{select_sql}{order_clause};"
        elif runtime_type in ("postgresql", "redshift"):
            sql = (
                f"DROP TABLE IF EXISTS {target};\n"
                f"CREATE TABLE {target} AS\n{select_sql}{order_clause};"
            )
        else:
            sql = f"CREATE OR REPLACE TABLE {target} AS\n{select_sql}{order_clause};"
        return [{"id": "bridge::rewrite", "code": sql}]

    # Append / truncate+reload modes
    stmts = [
        {
            "id": "bridge::create",
            "code": f"CREATE TABLE IF NOT EXISTS {target} AS\n{select_sql} WHERE 1=0;",
        }
    ]
    if write_mode == "truncate":
        stmts.append({"id": "bridge::truncate", "code": f"TRUNCATE TABLE {target};"})
    stmts.append({
        "id": "bridge::insert",
        "code": f"INSERT INTO {target}\n{select_sql}{order_clause};",
    })
    return stmts


# ── Nested-CTE flattener ─────────────────────────────────────────────────────

def _flatten_nested_cte(sql: str, step_name: str) -> str:
    """
    SQL starting with WITH cannot be placed directly inside a CTE body.
    Convert it to a subquery form so it can be safely embedded.

    Handles the single-CTE case (e.g. old dedup template):
        WITH ranked AS (...) SELECT * FROM ranked WHERE _row_num = 1
        →
        SELECT * FROM (...) AS _step_ranked WHERE _row_num = 1
    """
    import re  # noqa: PLC0415

    stripped = sql.strip()
    if not stripped.upper().startswith("WITH "):
        return sql

    # Extract CTE name and find the matching closing paren using a depth counter
    m = re.match(r"(?i)^WITH\s+(\w+)\s+AS\s*\(", stripped)
    if not m:
        logger.warning("bridge_assembler: unparseable nested CTE in step %s", step_name)
        return sql

    inner_name = m.group(1)
    start      = m.end() - 1  # index of the opening '('
    depth      = 0
    pos        = start
    for pos, ch in enumerate(stripped[start:], start):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                break

    inner_body  = stripped[start + 1 : pos].strip()
    outer_query = stripped[pos + 1 :].strip().lstrip(",").strip()
    alias       = f"_{step_name}_{inner_name}"

    # Replace bare references to inner_name in the outer query with the alias
    outer_rewritten = re.sub(
        rf"\b{re.escape(inner_name)}\b", alias, outer_query, flags=re.IGNORECASE
    )
    return f"SELECT * FROM (\n  {inner_body}\n) AS {alias}\n{outer_rewritten}"


# ── Main assembler ────────────────────────────────────────────────────────────

def assemble_bridge_chain(context: Any) -> None:
    """
    Build the bridge CTE and add the final SqlNodeConfig(s) to context.sql_nodes.

    Mutates context.sql_nodes in-place.
    No-op if context.direct_bridge_input or context.direct_bridge_output is empty.
    """
    bridge_input  = getattr(context, "direct_bridge_input", {})
    bridge_output = getattr(context, "direct_bridge_output", {})

    if not bridge_input or not bridge_output:
        return

    component_map = getattr(context, "component_map", {})
    runtime_type  = (getattr(context, "runtime_type", "snowflake") or "snowflake").lower()
    is_dry_run    = getattr(context, "is_dry_run", False)
    dry_run_limit = getattr(context, "dry_run_row_limit", 1)

    # ── 1. Source table ref ───────────────────────────────────────────────────
    source_table_ref = ""
    for bi_id, bi_node in bridge_input.items():
        bi_cfg = bi_node.get("config", {})
        bi_comp = component_map.get(bi_id)
        if bi_comp and bi_comp.config:
            bi_cfg = {**bi_comp.config, **bi_cfg}
        bi_db     = _quote(bi_cfg.get("database", ""))
        bi_schema = _quote(bi_cfg.get("schema", ""))
        bi_table  = _quote(bi_cfg.get("table", ""))
        if bi_db and bi_schema and bi_table:
            source_table_ref = f"{bi_db}.{bi_schema}.{bi_table}"
        elif bi_schema and bi_table:
            source_table_ref = f"{bi_schema}.{bi_table}"
        elif bi_table:
            source_table_ref = bi_table
        break

    # ── 2. Target table ref ───────────────────────────────────────────────────
    target_table_ref   = ""
    output_node_type   = ""
    output_write_mode  = "append"
    output_order_by    = ""
    output_col_mapping: list[dict] = []
    output_node_name   = ""
    output_post_proc: dict = {}

    for bo_id, (bo_node, bo_comp) in bridge_output.items():
        output_node_type = bo_node.get("type", "")
        bo_cfg = bo_node.get("config", {})
        if bo_comp and bo_comp.config:
            bo_cfg = {**bo_comp.config, **bo_cfg}
        bo_db     = _quote(bo_cfg.get("database", ""))
        bo_schema = _quote(bo_cfg.get("schema", ""))
        bo_table  = _quote(bo_cfg.get("table", ""))
        output_write_mode  = bo_cfg.get("write_mode") or bo_cfg.get("writeMode") or "append"
        output_order_by    = bo_cfg.get("order_by")   or bo_cfg.get("orderBy")   or ""
        raw_pairs = bo_cfg.get("column_mapping_pairs") or bo_cfg.get("columnMappingPairs") or []
        output_col_mapping = raw_pairs if isinstance(raw_pairs, list) else []

        bo_nd_cfg = bo_node.get("config", {})
        bo_cp_cfg = (bo_comp.config or {}) if bo_comp else {}
        output_post_proc = (
            bo_nd_cfg.get("postProcessing") or bo_cp_cfg.get("postProcessing") or {}
        )

        from app.temporal.pipeline_service import TemporalPipelineService  # noqa: PLC0415
        _svc = TemporalPipelineService()
        output_node_name = _svc._resolve_node_name(bo_node, output_node_type, bo_comp)

        if bo_db and bo_schema and bo_table:
            target_table_ref = f"{bo_db}.{bo_schema}.{bo_table}"
        elif bo_schema and bo_table:
            target_table_ref = f"{bo_schema}.{bo_table}"
        elif bo_table:
            target_table_ref = bo_table
        break

    if not source_table_ref or not target_table_ref:
        logger.warning(
            "assemble_bridge_chain: missing source=%r or target=%r — skipping bridge",
            source_table_ref,
            target_table_ref,
        )
        return

    # ── 3. Replace source_data placeholder in transform SQL nodes ─────────────
    sql_nodes: list = getattr(context, "sql_nodes", [])
    for cfg in sql_nodes:
        if hasattr(cfg, "code") and "source_data" in (cfg.code or "") and source_table_ref:
            cfg.code = cfg.code.replace("source_data", source_table_ref)

    # ── 4. Build CTE chain from accumulated sql_nodes ─────────────────────────
    if output_col_mapping:
        select_cols = (
            ", ".join(
                f'{p["source"]} AS {p["target"]}'
                for p in output_col_mapping
                if p.get("source") and p.get("target")
            )
            or "*"
        )
    else:
        select_cols = "*"

    raw_transforms = list(sql_nodes)
    sql_nodes.clear()  # will be replaced by the assembled chain

    if raw_transforms:
        cte_parts = []
        for i, t in enumerate(raw_transforms):
            sql      = t.code.rstrip(";").strip()
            cte_name = f"__step_{i}"
            if i > 0:
                sql = sql.replace(source_table_ref, f"__step_{i - 1}")
            # A SQL that starts with WITH cannot be nested directly inside a CTE body.
            # Flatten it: pull its inner CTEs out and prefix names to avoid conflicts,
            # then let the outer SELECT become the CTE body.
            sql = _flatten_nested_cte(sql, cte_name)
            cte_parts.append(f"{cte_name} AS (\n  {sql}\n)")
        last_step = f"__step_{len(cte_parts) - 1}"
        cte_block = "WITH " + ",\n".join(cte_parts)
        final_sel = f"SELECT {select_cols} FROM {last_step}"
    else:
        cte_block = ""
        final_sel = f"SELECT {select_cols} FROM {source_table_ref}"

    def _write_sql() -> str:
        return f"{cte_block}\n{final_sel}" if cte_block else final_sel

    # ── 5. Bridge-steps metadata for live logs ────────────────────────────────
    from app.temporal.pipeline_service import TemporalPipelineService  # noqa: PLC0415
    _svc = TemporalPipelineService()
    source_node_name = next(
        (
            _svc._resolve_node_name(n, n.get("type", ""), component_map.get(n["id"]))
            for n in bridge_input.values()
        ),
        "Table Input",
    )
    transform_names = [t.node_name for t in raw_transforms if getattr(t, "node_name", "")]
    bridge_steps = [
        {"role": "source",    "name": source_node_name, "ref": source_table_ref},
        *[{"role": "transform", "name": n} for n in transform_names],
        {"role": "sink",      "name": output_node_name, "ref": target_table_ref},
    ]

    # ── 6. Generate write statement(s) ────────────────────────────────────────
    write_stmts = _build_write_statements(
        runtime_type=runtime_type,
        output_type=output_node_type,
        write_mode=output_write_mode,
        target=target_table_ref,
        select_sql=_write_sql(),
        order_by=output_order_by,
        is_dry_run=is_dry_run,
        dry_run_row_limit=dry_run_limit,
    )

    for i, ws in enumerate(write_stmts):
        sql_nodes.append(SqlNodeConfig(
            node_id=ws["id"],
            node_name=output_node_name,
            node_type=output_node_type or "sql",
            is_dry_run=is_dry_run,
            code=ws["code"],
            target_table=target_table_ref,
            post_processing=output_post_proc if i == len(write_stmts) - 1 else {},
            bridge_steps=bridge_steps if i == 0 else [],
        ))

    final_sql = sql_nodes[0].code if sql_nodes else ""
    logger.info(
        "assemble_bridge_chain: source=%r target=%r transforms=%d sql_len=%d",
        source_table_ref,
        target_table_ref,
        len(raw_transforms),
        len(final_sql),
    )
