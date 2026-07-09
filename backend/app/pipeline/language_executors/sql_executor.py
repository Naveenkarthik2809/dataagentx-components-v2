"""
SQL Language Executor — executes SQL code on any runtime provider.

Handles: sql, snowsql (Snowflake-specific SQL dialect)

SQL is the most common execution path. The code is passed directly to
provider.execute_query() which handles multi-statement splitting,
query ID tracking, and error classification.

Post-processing (scalar/grid variable capture) is also handled here
since it's SQL-based regardless of the node's primary language.
"""
from __future__ import annotations

import logging
from typing import Any

from app.pipeline.language_executors import BaseLanguageExecutor, register_language_executor

logger = logging.getLogger(__name__)


@register_language_executor("sql", "snowsql")
class SqlExecutor(BaseLanguageExecutor):
    """
    Executes SQL code on the configured runtime provider.

    Works with any runtime that implements execute_query().
    Also handles post-processing variable capture via
    execute_scalar_query() and execute_query_to_rows().
    """

    languages = ["sql", "snowsql"]

    def execute(
        self,
        code: str,
        runtime_provider: Any,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        node_id = context["node_id"]
        node_name = context.get("node_name", node_id)
        target_table = context.get("target_table", "")
        post_proc = context.get("post_processing", {}) or {}

        # Sanitize SQL for the target runtime dialect
        code = self._sanitize_dialect(code, runtime_provider)

        logger.info("SqlExecutor: executing node '%s' (len=%d)", node_name, len(code))

        # Execute the main SQL
        result = runtime_provider.execute_query(code)
        query_ids = result if isinstance(result, dict) else {}

        # Post-processing: capture scalar and grid variables
        variable_results = self._process_post_processing(
            post_proc, target_table, runtime_provider, node_name
        )

        return {
            "status": "success",
            "node_id": node_id,
            "node_name": node_name,
            "query_ids": query_ids,
            "variable_results": variable_results,
        }

    def validate(self, code: str) -> dict[str, Any]:
        """Basic SQL validation — check for empty code."""
        stripped = code.strip()
        if not stripped:
            return {"valid": False, "error": "Empty SQL code"}
        return {"valid": True}

    # ── Dialect Sanitization ─────────────────────────────────────────────────

    def _sanitize_dialect(self, code: str, runtime_provider: Any) -> str:
        """
        Replace incompatible SQL functions with runtime-specific equivalents.

        This handles cases where code generators (LLMs, template engines) produce
        SQL with functions from the wrong dialect (e.g., INSTR for Snowflake).
        """
        import re

        runtime_type = getattr(runtime_provider, "runtime_type", "") or ""

        if runtime_type.lower() in ("snowflake", ""):
            # Snowflake dialect replacements
            # INSTR(string, substring) → CHARINDEX(substring, string)
            # Note: INSTR has args (haystack, needle) but CHARINDEX has (needle, haystack)
            code = re.sub(
                r"\bINSTR\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)",
                r"CHARINDEX(\2, \1)",
                code,
                flags=re.IGNORECASE,
            )
            # NVL2(expr, val_if_not_null, val_if_null) — Snowflake supports NVL2 natively
            # GROUP_CONCAT → LISTAGG
            code = re.sub(
                r"\bGROUP_CONCAT\(",
                "LISTAGG(",
                code,
                flags=re.IGNORECASE,
            )
            # IF(cond, true_val, false_val) → IFF(cond, true_val, false_val)
            code = re.sub(
                r"\bIF\(\s*",
                "IFF(",
                code,
                flags=re.IGNORECASE,
            )

        return code

    # ── Post-processing helpers ───────────────────────────────────────────────

    def _process_post_processing(
        self,
        post_proc: dict,
        target_table: str,
        provider: Any,
        label: str,
    ) -> dict:
        """
        Run scalar and grid variable queries defined in postProcessing config.

        Uses provider.execute_scalar_query() and execute_query_to_rows()
        for runtime-agnostic execution.
        """
        variable_results: dict = {}
        scalar_vars = post_proc.get("scalarVariables", []) or []
        grid_vars = post_proc.get("gridVariables", []) or []

        # Scalar variables
        for sv in scalar_vars:
            var_name = (sv.get("variable") or "").strip()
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

                value = provider.execute_scalar_query(scalar_sql)
                variable_results[var_name] = {
                    "type": "scalar",
                    "value": str(value) if value is not None else None,
                }
                logger.info("[%s] scalar var %r = %r", label, var_name, value)
            except Exception as ve:
                logger.warning("[%s] scalar var %r failed: %s", label, var_name, ve)
                variable_results[var_name] = {"type": "scalar", "error": str(ve)}

        # Grid variables
        for gv in grid_vars:
            var_name = (gv.get("variable") or "").strip()
            col_defs = gv.get("columns") or []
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
            columns = (gv.get("columns") or "*") if isinstance(gv.get("columns"), str) else "*"
            rows_val = (gv.get("rows") or "").strip() if isinstance(gv.get("rows"), str) else ""
            if not target_table:
                logger.warning("[%s] grid var %r skipped: no target_table", label, var_name)
                continue
            try:
                limit_clause = f" LIMIT {int(rows_val)}" if rows_val and rows_val.isdigit() else ""
                grid_sql = f"SELECT {columns} FROM {target_table}{limit_clause}"
                row_data = provider.execute_query_to_rows(grid_sql)
                variable_results[var_name] = row_data
                logger.info("[%s] grid var %r: %d rows from %s", label, var_name, len(row_data), target_table)
            except Exception as ve:
                logger.warning("[%s] grid var %r failed: %s", label, var_name, ve)
                variable_results[var_name] = {"error": str(ve)}

        return variable_results
