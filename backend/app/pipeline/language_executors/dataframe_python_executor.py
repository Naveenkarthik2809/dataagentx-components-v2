"""
DataFrame Python Executor — executes Python code with a live DataFrame session.

Handles: python_snowpark, python_pyspark, python_dataframe

This executor runs user Python code with a live runtime session injected.
The runtime provider supplies the execution context (session + functions)
via get_python_execution_context().

Snowflake → Snowpark session + snowpark.functions
Databricks → SparkSession + pyspark.sql.functions

The user code must assign output to `result` or `df`.
If a target_table is specified, the result DataFrame is written there.
"""
from __future__ import annotations

import logging
from typing import Any

from app.pipeline.language_executors import BaseLanguageExecutor, register_language_executor

logger = logging.getLogger(__name__)


@register_language_executor("python_snowpark", "python_pyspark", "python_dataframe")
class DataFramePythonExecutor(BaseLanguageExecutor):
    """
    Executes Python code with a live DataFrame session from the runtime provider.

    The runtime provider's get_python_execution_context() returns the appropriate
    session and function library for the active runtime:
    - Snowflake: {session, F (snowpark.functions), col, lit, when, ...}
    - Databricks: {spark, F (pyspark.sql.functions), col, lit, when, ...}

    User code has access to:
    - session / spark — the live session
    - F — functions module
    - df / source_data — upstream DataFrame (if source_table provided)
    - Common shortcuts: col, lit, when, sum_, avg_, count, max_, min_

    User code MUST assign output to `result` or `df`.
    """

    languages = ["python_snowpark", "python_pyspark", "python_dataframe"]

    def execute(
        self,
        code: str,
        runtime_provider: Any,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        node_id = context["node_id"]
        node_name = context.get("node_name", node_id)
        source_table = context.get("source_table", "")
        target_table = context.get("target_table", "")
        write_mode = context.get("write_mode", "overwrite")

        logger.info("DataFramePythonExecutor: executing '%s' (len=%d)", node_name, len(code))

        # Get runtime-specific execution context
        exec_context = runtime_provider.get_python_execution_context()

        # Build execution globals
        exec_globals: dict[str, Any] = {
            "__builtins__": __builtins__,
            **exec_context,
        }

        # Load upstream data as `source_data` / `df`
        if source_table:
            session = exec_context.get("session") or exec_context.get("spark")
            if session and hasattr(session, "table"):
                try:
                    src_df = session.table(source_table)
                    exec_globals["source_data"] = src_df
                    exec_globals["df"] = src_df
                    logger.info("source_data = table(%r)", source_table)
                except Exception as e:
                    logger.warning("Could not load source table %r: %s", source_table, e)

        # Execute user code
        exec_locals: dict[str, Any] = {}
        try:
            exec(code, exec_globals, exec_locals)  # noqa: S102
        except Exception as exec_err:
            logger.error("DataFrame Python node '%s' runtime error: %s", node_name, exec_err)
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": str(exec_err),
            }

        # Resolve result DataFrame
        result_df = (
            exec_locals.get("result")
            or exec_locals.get("df")
            or exec_globals.get("df")
        )

        # Write to target table if specified
        rows_written = 0
        if result_df is not None and target_table:
            logger.info("Writing result DataFrame to %r (mode=%s)", target_table, write_mode)
            try:
                write_result = runtime_provider.write_dataframe_to_table(
                    result_df, target_table, write_mode
                )
                rows_written = write_result.get("rows_written", 0)
                logger.info("Wrote %d rows to %s", rows_written, target_table)
            except Exception as write_err:
                logger.error("Failed to write DataFrame to %s: %s", target_table, write_err)
                return {
                    "status": "failed",
                    "node_id": node_id,
                    "node_name": node_name,
                    "error": f"DataFrame write failed: {write_err}",
                }
        elif result_df is None:
            logger.warning(
                "DataFrame Python node '%s': code did not assign 'result' or 'df'",
                node_name,
            )

        return {
            "status": "success",
            "node_id": node_id,
            "node_name": node_name,
            "rows_written": rows_written,
            "target_table": target_table,
        }

    def validate(self, code: str) -> dict[str, Any]:
        """Validate Python syntax without executing."""
        try:
            compile(code, "<node>", "exec")
            return {"valid": True}
        except SyntaxError as e:
            return {"valid": False, "error": str(e)}
