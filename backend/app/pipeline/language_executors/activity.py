"""
Unified code execution Temporal activity.

Dispatches to the appropriate language executor based on the "language" parameter.
This single activity replaces the need for separate execute_sql_node,
execute_python_node, and execute_python_snowpark activities.

The workflow calls this activity for all code execution steps, regardless of language.
The language executor registry handles dispatch.
"""
from __future__ import annotations

import logging
from typing import Any

from temporalio import activity

logger = logging.getLogger(__name__)


@activity.defn(name="execute_node_code")
async def execute_node_code(params: dict[str, Any]) -> dict[str, Any]:
    """
    Universal code execution activity — dispatches by language.

    Input params:
        node_id: str — unique node identifier
        node_name: str — human-readable name
        code: str — the code to execute
        language: str — language identifier (sql, python_snowpark, python, java, etc.)
        runtime_type: str — runtime provider type (snowflake, databricks, etc.)
        runtime_config: dict — runtime connection config
        source_table: str (optional) — upstream table for DataFrame nodes
        target_table: str (optional) — where to write results
        write_mode: str (optional) — "overwrite" | "append" (default: overwrite)
        variables: dict (optional) — pipeline variables
        is_dry_run: bool (optional) — dry run flag
        output_var: str (optional) — variable name to capture (default: "result")
        post_processing: dict (optional) — scalar/grid variable definitions
        timeout_seconds: int (optional) — execution timeout (default: 60)

    Output:
        dict with at minimum: status, node_id
        Additional keys depend on the language executor.
    """
    from app.pipeline.language_executors import get_language_executor
    from app.services.runtimes.factory import get_runtime_provider

    node_id = params["node_id"]
    node_name = params.get("node_name", node_id)
    code = params.get("code", "")
    language = params.get("language", "sql")

    activity.logger.info(
        "execute_node_code: node='%s' language='%s' code_len=%d",
        node_name, language, len(code),
    )
    activity.heartbeat(f"Node '{node_name}': executing ({language})")

    # Resolve language executor
    try:
        executor = get_language_executor(language)
    except ValueError as e:
        activity.logger.error("Unsupported language '%s': %s", language, e)
        return {
            "status": "failed",
            "node_id": node_id,
            "node_name": node_name,
            "error": str(e),
        }

    # Get runtime provider and create session
    provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])

    # Some executors (sandboxed python) don't need a runtime session
    needs_session = language not in ("python", "python_restricted")
    if needs_session:
        from app.temporal.activities._session import create_provider_session
        create_provider_session(provider, params["runtime_config"])

    try:
        # Build execution context
        context: dict[str, Any] = {
            "node_id": node_id,
            "node_name": node_name,
            "source_table": params.get("source_table", ""),
            "target_table": params.get("target_table", ""),
            "write_mode": params.get("write_mode", "overwrite"),
            "variables": params.get("variables", {}),
            "is_dry_run": params.get("is_dry_run", False),
            "output_var": params.get("output_var", "result"),
            "post_processing": params.get("post_processing", {}),
            "timeout_seconds": params.get("timeout_seconds", 60),
        }

        result = executor.execute(code, provider, context)

        activity.logger.info(
            "execute_node_code: node='%s' completed with status='%s'",
            node_name, result.get("status", "unknown"),
        )
        return result

    except Exception as e:
        activity.logger.error("execute_node_code: node='%s' failed: %s", node_name, e)
        return {
            "status": "failed",
            "node_id": node_id,
            "node_name": node_name,
            "error": str(e),
        }
    finally:
        if needs_session:
            provider.close_session()
