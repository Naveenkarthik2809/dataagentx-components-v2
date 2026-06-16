"""
Unified code execution activity — language-agnostic.

Dispatches to the appropriate language executor based on the "language" parameter.
This single activity replaces the need for separate execute_sql_node,
execute_python_node, and execute_python_snowpark activities.

The workflow calls this activity for ALL code execution steps, regardless of language.
The language executor registry handles dispatch to the correct implementation.

Activities:
- execute_node_code: Universal code execution dispatcher
"""

from __future__ import annotations

import logging
from typing import Any

from temporalio import activity

from app.temporal.activities._session import runtime_session, create_provider_session
from app.services.runtimes.factory import get_runtime_provider

logger = logging.getLogger(__name__)

# Languages that don't need a runtime session (sandboxed execution)
_SESSIONLESS_LANGUAGES = ("python", "python_restricted")

# Maximum error message size to prevent Temporal payload size limit errors
_MAX_ERROR_LENGTH = 2048


def _truncate_error(error: str, max_length: int = _MAX_ERROR_LENGTH) -> str:
    """Truncate error messages to prevent Temporal payload size limit failures."""
    if len(error) <= max_length:
        return error
    return error[:max_length] + f"... [truncated, total {len(error)} chars]"


def _resolve_credentials(code: str, params: dict[str, Any]) -> str:
    """
    Resolve credential placeholders in code (e.g., S3 {{AWS_KEY_ID}}).

    Uses credential_resolver which reads connector field definitions dynamically.
    If resolution fails, the original code is returned unchanged with a warning.
    """
    s3_credential_id = params.get("s3_credential_id", "")
    if not s3_credential_id or "{{" not in code:
        return code

    try:
        from app.core.database import SessionLocal
        from app.services.pipelines.credential_resolver import (
            inject_credentials,
            resolve_cloud_credential,
        )

        db = SessionLocal()
        try:
            creds = resolve_cloud_credential(db, s3_credential_id)
            if creds:
                code = inject_credentials(code, creds)
                logger.info("Credentials resolved for credential %s", s3_credential_id)
            else:
                logger.warning("Credential %s not found or empty", s3_credential_id)
        finally:
            db.close()
    except Exception as cred_err:
        logger.warning("Credential resolution failed: %s", cred_err)

    return code


@activity.defn(name="execute_node_code")
async def execute_node_code(params: dict[str, Any]) -> dict[str, Any]:
    """
    Universal code execution activity — dispatches by language.

    This is the single entry point for all code execution in the pipeline.
    It resolves the appropriate language executor and delegates execution.

    Input params:
        node_id: str — unique node identifier
        node_name: str — human-readable name
        code: str — the code to execute
        language: str — language identifier (sql, python_snowpark, python, java, scala)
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
        s3_credential_id: str (optional) — credential ID for S3 placeholder resolution

    Output:
        dict with at minimum: status, node_id, node_name
        Additional keys depend on the language executor:
        - SQL: query_ids, variable_results
        - Python/Snowpark: rows_written, target_table
        - Sandboxed Python: output
        - JVM: query_ids
    """
    from app.pipeline.language_executors import get_language_executor

    node_id = params["node_id"]
    node_name = params.get("node_name", node_id)
    code = params.get("code", "")
    language = params.get("language", "sql")
    _workflow_id = params.get("workflow_id", "")

    activity.logger.info(
        "execute_node_code: node='%s' language='%s' code_len=%d",
        node_name,
        language,
        len(code),
    )

    # Structured heartbeat + Redis push for real-time log delivery
    def _heartbeat_log(stage: str, message: str, level: str = "info", **kwargs: Any) -> None:
        from datetime import datetime, timezone as tz
        entry = {
            "stage": stage,
            "message": message,
            "level": level,
            "tag": level.upper(),
            "state": stage,
            "timestamp": datetime.now(tz.utc).isoformat(),
            "node_name": node_name,
            "node_id": node_id,
        }
        if kwargs.get("error"):
            entry["error"] = kwargs["error"]
        activity.heartbeat(entry)
        if _workflow_id:
            try:
                from app.temporal.log_stream import push_log
                push_log(_workflow_id, entry)
            except Exception:
                pass

    _heartbeat_log("code_exec_start", f"Node '{node_name}': executing ({language})")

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

    # Pre-process: resolve credential placeholders
    code = _resolve_credentials(code, params)

    # Build execution context (passed to executor.execute())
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

    # Determine if we need a runtime session
    needs_session = language not in _SESSIONLESS_LANGUAGES

    if needs_session:
        try:
            with runtime_session(params["runtime_type"], params["runtime_config"]) as provider:
                result = executor.execute(code, provider, context)
        except (KeyboardInterrupt, SystemExit) as e:
            activity.logger.error(
                "execute_node_code: node='%s' interrupted (worker shutdown)", node_name
            )
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": f"Execution interrupted (worker shutdown) for node '{node_name}'",
            }
        except Exception as e:
            error_msg = _truncate_error(str(e))
            activity.logger.error(
                "execute_node_code: node='%s' failed: %s", node_name, error_msg
            )
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": error_msg,
            }
    else:
        # Sandboxed execution — no runtime session needed
        try:
            result = executor.execute(code, None, context)
        except (KeyboardInterrupt, SystemExit) as e:
            activity.logger.error(
                "execute_node_code: node='%s' interrupted (worker shutdown)", node_name
            )
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": f"Execution interrupted (worker shutdown) for node '{node_name}'",
            }
        except Exception as e:
            error_msg = _truncate_error(str(e))
            activity.logger.error(
                "execute_node_code: node='%s' failed: %s", node_name, error_msg
            )
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": error_msg,
            }

    activity.logger.info(
        "execute_node_code: node='%s' completed with status='%s'",
        node_name,
        result.get("status", "unknown"),
    )
    return result
