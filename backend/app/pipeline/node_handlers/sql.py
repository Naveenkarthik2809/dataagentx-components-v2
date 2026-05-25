"""
SqlNodeHandler — builds SqlNodeConfig and executes SQL against the configured runtime.

Handles:
- Reading component.code (the SQL to execute)
- Merging postProcessing (scalar + grid variable capture)
- execute(): runs the SQL via the runtime provider, then processes post-processing variables

node_types: ["sql", "transform", "ddl", "transaction", "pii-masking",
             "prepare", "aggregate", "filter", "dedup", "typecast",
             "null", "validate", "standardize", "custom"]
"""
from __future__ import annotations

import logging
from typing import Any, Optional

from temporalio import activity

from app.pipeline.node_handlers import BaseNodeHandler, SqlNodeConfig, NodeExecutionError

logger = logging.getLogger(__name__)

# Node types whose components hold executable SQL code
_SQL_NODE_TYPES = [
    "sql", "transform", "ddl", "transaction",
    "pii-masking", "prepare", "aggregate", "filter",
    "dedup", "typecast", "null", "validate", "standardize", "custom",
]


class SqlNodeHandler(BaseNodeHandler):
    """
    Handles arbitrary SQL execution nodes.

    prepare(): reads code from component, merges postProcessing config.
    execute(): runs the SQL via the runtime provider (Temporal activity).
    """

    node_types = _SQL_NODE_TYPES

    # ── prepare ───────────────────────────────────────────────────────────────

    def prepare(
        self, node: dict, component: Any, context: Any
    ) -> Optional[SqlNodeConfig]:
        """Build SqlNodeConfig from component code + node config."""
        if not component or not component.code:
            return None

        node_def  = node
        node_type = node_def.get("type", "sql")
        node_data = node_def.get("data", {})
        node_cfg  = node_def.get("config", {})
        comp_cfg  = (component.config or {}) if component else {}

        # postProcessing comes from draft node config first, then component config
        post_proc = node_cfg.get("postProcessing") or comp_cfg.get("postProcessing") or {}

        from app.temporal.pipeline_service import TemporalPipelineService  # noqa: PLC0415
        svc = TemporalPipelineService()
        node_name = svc._resolve_node_name(node_def, node_type, component)

        return SqlNodeConfig(
            node_id=node_def["id"],
            node_name=node_name,
            node_type=node_type,
            is_dry_run=context.is_dry_run,
            code=component.code,
            target_table="",   # filled in by bridge assembler if applicable
            post_processing=post_proc,
            bridge_steps=[],
        )

    # ── execute ───────────────────────────────────────────────────────────────

    @activity.defn(name="execute_sql_node_handler")
    async def execute(self, params: dict[str, Any]) -> dict[str, Any]:
        """
        Execute a SQL node's code on the configured runtime.

        Accepts the same params dict as the legacy execute_sql_node activity:
            node_id, node_name, code, runtime_type, runtime_config,
            target_table, post_processing

        Returns:
            {"status": "success", "node_id": str, "query_ids": dict,
             "variable_results": dict}
        """
        from app.services.runtimes.factory import get_runtime_provider  # noqa: PLC0415

        node_id      = params["node_id"]
        node_name    = params.get("node_name", node_id)
        code         = params["code"]
        target_table = params.get("target_table", "")
        post_proc    = params.get("post_processing", {}) or {}

        activity.logger.info("SqlNodeHandler executing '%s'", node_name)
        activity.logger.info("SQL (len=%d):\n%s", len(code), code)
        activity.heartbeat(f"SQL node '{node_name}': executing")

        provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
        provider.create_session(params["runtime_config"])

        try:
            result   = provider.execute_query(code)
            query_ids = result if isinstance(result, dict) else {}
            activity.logger.info("SQL node '%s' complete: %s", node_name, query_ids)

            variable_results = _process_post_processing(
                post_proc, target_table, provider, node_name
            )

            return {
                "status": "success",
                "node_id": node_id,
                "node_name": node_name,
                "query_ids": query_ids,
                "variable_results": variable_results,
            }
        except Exception as e:
            activity.logger.error("SQL node '%s' failed: %s", node_name, e)
            raise
        finally:
            provider.close_session()


# ── Shared post-processing helper ─────────────────────────────────────────────

def _process_post_processing(
    post_proc: dict,
    target_table: str,
    provider: Any,
    label: str,
) -> dict:
    """
    Run scalar and grid variable queries defined in a node's postProcessing config.

    Returns a dict mapping variable_name → captured value / rows.
    """
    variable_results: dict = {}
    scalar_vars = post_proc.get("scalarVariables", []) or []
    grid_vars   = post_proc.get("gridVariables", []) or []

    # ── Scalar variables ──────────────────────────────────────────────────────
    for sv in scalar_vars:
        var_name   = (sv.get("variable") or "").strip()
        expression = (sv.get("expression") or "").strip()
        if not var_name or not expression:
            continue
        try:
            sql_upper = expression.upper().lstrip()
            if sql_upper.startswith("SELECT"):
                scalar_sql = expression
            elif target_table:
                scalar_sql = f"SELECT ({expression}) AS _val FROM {target_table} LIMIT 1"
            else:
                scalar_sql = f"SELECT ({expression}) AS _val"

            rows  = provider._session.sql(scalar_sql).collect()
            value = str(rows[0][0]) if rows else None
            qid   = provider._get_last_query_id()
            variable_results[var_name] = {"type": "scalar", "value": value, "query_id": qid}
            logger.info("[%s] scalar var %r = %r", label, var_name, value)
        except Exception as ve:
            logger.warning("[%s] scalar var %r failed: %s", label, var_name, ve)
            variable_results[var_name] = {"type": "scalar", "error": str(ve)}

    # ── Grid variables ────────────────────────────────────────────────────────
    for gv in grid_vars:
        var_name  = (gv.get("variable") or "").strip()
        col_defs  = gv.get("columns") or []
        data_rows = gv.get("dataRows") or []
        if not var_name:
            continue

        # New table-editor format
        if isinstance(col_defs, list) and col_defs and not isinstance(col_defs[0], str):
            row_data = [
                {c["name"]: (dr.get("cells") or {}).get(c["id"], "")
                 for c in col_defs if c.get("name")}
                for dr in data_rows
            ]
            variable_results[var_name] = row_data
            logger.info("[%s] grid var %r: %d rows from table editor", label, var_name, len(row_data))
            continue

        # Legacy: query from target table
        columns  = (gv.get("columns") or "*") if isinstance(gv.get("columns"), str) else "*"
        rows_val = (gv.get("rows") or "").strip() if isinstance(gv.get("rows"), str) else ""
        if not target_table:
            logger.warning("[%s] grid var %r skipped: no target_table", label, var_name)
            continue
        try:
            limit_clause = f" LIMIT {int(rows_val)}" if rows_val and rows_val.isdigit() else ""
            grid_sql     = f"SELECT {columns} FROM {target_table}{limit_clause}"
            sf_rows      = provider._session.sql(grid_sql).collect()
            row_data     = []
            for row in sf_rows:
                try:
                    row_data.append(row.as_dict())
                except Exception:
                    try:
                        row_data.append(dict(zip(row.__fields__, row)))
                    except Exception:
                        row_data.append({str(i): v for i, v in enumerate(row)})
            variable_results[var_name] = row_data
            logger.info("[%s] grid var %r: %d rows from %s", label, var_name, len(row_data), target_table)
        except Exception as ve:
            logger.warning("[%s] grid var %r failed: %s", label, var_name, ve)
            variable_results[var_name] = {"error": str(ve)}

    return variable_results
