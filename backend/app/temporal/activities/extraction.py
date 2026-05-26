"""
Temporal activities for pipeline batch extraction.

Each activity is an isolated, retryable unit of work:
- resolve_source_connection: Look up connection credentials
- ensure_stage: CREATE STAGE IF NOT EXISTS on the runtime
- estimate_row_count: Get approximate row count from source
- extract_and_stage_batch: Fetch rows → write Parquet → PUT to stage
- load_to_target: COPY INTO from stage to target table
- cleanup_stage: REMOVE files from stage

Activities run in the Temporal worker process and have access to
the database, connectors, and runtime providers.
"""

from __future__ import annotations

import logging
import os
import time
from typing import Any

from temporalio import activity
from temporalio.exceptions import ApplicationError

from app.temporal.schemas import BatchResult, ExtractionParams, LoadResult

logger = logging.getLogger(__name__)

# Snowflake error codes that indicate permanent connection failures (auth / network policy).
# These will never resolve on retry — fail fast so the workflow surfaces the real error.
_SNOWFLAKE_PERMANENT_CONNECT_CODES = {
    250001,  # Failed to connect / Network policy is required
    390100,  # Incorrect username or password
    390144,  # IP is not allowed by network policy
    390189,  # MFA token required
}
_PERMANENT_CONNECT_PHRASES = (
    "network policy is required",
    "failed to connect to db",
    "incorrect username or password",
    "ip is not allowed",
)


def _create_session(provider, config: dict) -> None:
    """Call provider.create_session, converting permanent connection errors to non-retryable."""
    try:
        provider.create_session(config)
    except Exception as exc:
        msg = str(exc).lower()
        errno = getattr(exc, "errno", None)
        is_permanent = (
            (errno is not None and errno in _SNOWFLAKE_PERMANENT_CONNECT_CODES)
            or any(phrase in msg for phrase in _PERMANENT_CONNECT_PHRASES)
        )
        if is_permanent:
            raise ApplicationError(
                str(exc),
                non_retryable=True,
            ) from exc
        raise


# ─── Activity: Resolve Source Connection ──────────────────────────────────────


@activity.defn
async def resolve_source_connection(params: dict[str, Any]) -> dict[str, Any]:
    """
    Resolve connection credentials from the database.

    Input: {"connection_id": str, "workspace_id": str}
    Output: {"source_config": dict, "connector_type": str}
    """
    from uuid import UUID

    from app.core.database import SessionLocal
    from app.models.data import DataSource

    connection_id = UUID(params["connection_id"])
    workspace_id = UUID(params["workspace_id"])

    activity.logger.info("Resolving source connection: %s", connection_id)

    db = SessionLocal()
    try:
        # Try DataSource model
        record = (
            db.query(DataSource)
            .filter(
                DataSource.id == connection_id,
                DataSource.workspace_id == workspace_id,
                DataSource.deleted_at.is_(None),
            )
            .first()
        )

        if record is None:
            raise ValueError(
                f"Connection {connection_id} not found in workspace {workspace_id}"
            )

        connector_type = getattr(record, "connector_type", None) or "postgres"
        auth_config = record.auth_config or {}

        activity.logger.info(
            "Resolved connector_type=%s for connection=%s",
            connector_type, connection_id,
        )

        return {
            "source_config": auth_config,
            "connector_type": connector_type,
        }
    finally:
        db.close()


# ─── Activity: Ensure Stage ──────────────────────────────────────────────────


@activity.defn
async def ensure_stage(params: dict[str, Any]) -> dict[str, Any]:
    """
    Create the Snowflake internal stage if it doesn't exist.

    Input: {"stage_name": str, "runtime_type": str, "runtime_config": dict}
    Output: {"status": "ok", "stage_name": str}
    """
    from app.services.runtimes.factory import get_runtime_provider

    stage_name = params["stage_name"]
    runtime_type = params["runtime_type"]
    runtime_config = params["runtime_config"]

    activity.logger.info("Ensuring stage exists: @%s", stage_name)

    provider = get_runtime_provider(runtime_type, runtime_config)
    _create_session(provider, runtime_config)

    try:
        clean_name = stage_name.lstrip("@")
        provider.execute_query(
            f"CREATE STAGE IF NOT EXISTS {clean_name} "
            f"FILE_FORMAT = (TYPE = 'PARQUET')"
        )
        return {"status": "ok", "stage_name": stage_name}
    except Exception as e:
        activity.logger.warning("Could not ensure stage %s: %s", stage_name, e)
        return {"status": "warning", "stage_name": stage_name, "error": str(e)}
    finally:
        provider.close_session()


# ─── Activity: Estimate Row Count ────────────────────────────────────────────


@activity.defn
async def estimate_row_count(params: dict[str, Any]) -> dict[str, Any]:
    """
    Estimate the number of rows in the source table.

    Input: {"source_config": dict, "connector_type": str, "schema_name": str, "table_name": str}
    Output: {"estimated_rows": int}
    """
    from app.services.connectors.factory import build_connector

    connector = build_connector(params["connector_type"])

    try:
        count = connector.estimate_row_count(
            params["source_config"],
            params["schema_name"],
            params["table_name"],
        )
        activity.logger.info(
            "Estimated %d rows in %s.%s",
            count, params["schema_name"], params["table_name"],
        )
        return {"estimated_rows": count}
    except Exception as e:
        activity.logger.warning("Could not estimate row count: %s", e)
        return {"estimated_rows": 0}


# ─── Activity: Extract and Stage Batch ───────────────────────────────────────


@activity.defn
async def extract_and_stage_batch(params: dict[str, Any]) -> BatchResult:
    """
    Single batch extraction: fetch rows → write Parquet → stage to Snowflake.

    This is the core activity that runs once per batch. It's idempotent
    and retryable — Temporal handles retry on failure.

    Input params:
        source_config, connector_type, schema_name, table_name,
        batch_size, cursor_column, cursor_state, batch_num,
        pipeline_id, stage_name, runtime_type, runtime_config
    """
    from app.services.connectors.factory import build_connector
    from app.services.pipelines.file_writer import BatchFileWriter
    from app.services.runtimes.factory import get_runtime_provider

    batch_num = params["batch_num"]
    pipeline_id = params["pipeline_id"]
    stage_name = params["stage_name"]

    activity.logger.info("Batch %d: starting extraction", batch_num)
    activity.heartbeat(f"Batch {batch_num}: connecting to source")

    # Build connector
    connector = build_connector(params["connector_type"])

    # Open cursor for this specific batch
    # Without cursor_column, use offset-based approach for stateless batch activities
    cursor_column = params.get("cursor_column")
    cursor_state = params.get("cursor_state")
    batch_size = params["batch_size"]

    # Use custom_query if provided; rebuild from individual fields if empty
    custom_query = params.get("custom_query", "").strip()
    if not custom_query:
        schema_name = params.get("schema_name", "")
        table_name  = params.get("table_name", "")
        data_sel    = (params.get("data_selection") or "").strip()
        filt        = (params.get("data_source_filter") or "").strip()
        rlimit      = (params.get("row_limit") or "").strip()
        if schema_name and table_name:
            select_cols  = data_sel if data_sel else "*"
            from_table   = f"{schema_name}.{table_name}"
            where_clause = f" WHERE {filt}" if filt else ""
            limit_clause = f" LIMIT {rlimit}" if rlimit else ""
            custom_query = f"SELECT {select_cols} FROM {from_table}{where_clause}{limit_clause}"
    activity.logger.info("Batch %d: custom_query=%r", batch_num, custom_query)

    # For stateless activities without cursor_column, use OFFSET to skip already-processed rows
    if not cursor_column and batch_num > 0:
        cursor_state = {"offset": batch_num * batch_size}

    cursor_handle = connector.open_batch_cursor(
        config=params["source_config"],
        schema_name=params["schema_name"],
        table_name=params["table_name"],
        batch_size=batch_size,
        cursor_column=cursor_column,
        cursor_state=cursor_state,
        custom_query=custom_query,
    )

    try:
        activity.heartbeat(f"Batch {batch_num}: fetching rows")
        rows, cursor_state = connector.fetch_batch(cursor_handle, params["batch_size"])

        if not rows:
            activity.logger.info("Batch %d: no rows returned (extraction complete)", batch_num)
            return BatchResult(is_empty=True)

        row_count = len(rows)
        activity.logger.info("Batch %d: fetched %d rows", batch_num, row_count)
        activity.heartbeat(f"Batch {batch_num}: writing {row_count} rows to Parquet")

        # Write to Parquet
        writer = BatchFileWriter()
        file_info = writer.write(
            rows=rows,
            batch_num=batch_num,
            pipeline_id=pipeline_id,
        )

        activity.logger.info(
            "Batch %d: wrote %d bytes to %s",
            batch_num, file_info["size_bytes"], file_info["file_name"],
        )
        activity.heartbeat(f"Batch {batch_num}: staging {file_info['file_name']}")

        # Stage to Snowflake
        provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
        _create_session(provider, params["runtime_config"])

        try:
            provider.stage_file(
                local_path=file_info["path"],
                stage_name=stage_name,
                overwrite=True,
            )
            activity.logger.info(
                "Batch %d: staged to @%s/%s",
                batch_num, stage_name, file_info["file_name"],
            )
        finally:
            provider.close_session()

        # Cleanup local file
        writer.cleanup_file(file_info["path"])

        return BatchResult(
            is_empty=False,
            row_count=row_count,
            file_name=file_info["file_name"],
            size_bytes=file_info["size_bytes"],
            cursor_state=cursor_state,
        )

    finally:
        try:
            connector.close_batch_cursor(cursor_handle)
        except Exception:
            pass


# ─── Activity: Load to Target ────────────────────────────────────────────────


@activity.defn
async def load_to_target(params: dict[str, Any]) -> LoadResult:
    """
    Execute COPY INTO to load all staged files into the target table.

    If column_mappings are provided, uses a SELECT with column aliases
    to map source columns to target columns. Only mapped columns are loaded.

    Input: {"stage_name": str, "target_table": str, "file_format": str,
            "runtime_type": str, "runtime_config": dict, "total_rows": int,
            "column_mappings": list[dict] (optional)}
    Output: LoadResult
    """
    from app.services.runtimes.factory import get_runtime_provider

    stage_name = params["stage_name"]
    target_table = params["target_table"]
    file_format = params.get("file_format", "parquet")
    total_rows = params.get("total_rows", 0)
    column_mappings = params.get("column_mappings", [])

    # Quote each part of the fully-qualified table name to preserve case
    # e.g. "DATAAGENTX_DEV.RAW_LANDING.asas" → '"DATAAGENTX_DEV"."RAW_LANDING"."asas"'
    def _quote_table_ref(table_ref: str) -> str:
        parts = table_ref.split(".")
        return ".".join(f'"{p}"' if not p.startswith('"') else p for p in parts)

    quoted_target = _quote_table_ref(target_table)

    activity.logger.info(
        "Loading %d rows from @%s into %s (mappings: %d)",
        total_rows, stage_name, target_table, len(column_mappings),
    )
    activity.heartbeat(f"COPY INTO {target_table}")

    provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
    _create_session(provider, params["runtime_config"])

    try:
        # Filter to only mapped columns
        active_mappings = [m for m in column_mappings if m.get("mapped", True)]

        if active_mappings:
            # Use INSERT INTO ... SELECT with column mapping from stage
            # Parquet columns are accessed as $1:column_name in Snowflake
            if not stage_name.startswith("@"):
                stage_ref = f"@{stage_name}"
            else:
                stage_ref = stage_name

            # Support both key naming conventions:
            # - "destinationColumn" (from source node config / old format)
            # - "targetColumn" (from mapping node config / new format)
            def _get_target_col(m: dict) -> str:
                return m.get("destinationColumn") or m.get("targetColumn") or ""

            target_cols = ", ".join(
                f'"{_get_target_col(m)}"' for m in active_mappings
                if _get_target_col(m)
            )
            source_exprs = ", ".join(
                f'$1:"{m["sourceColumn"]}"::VARCHAR' for m in active_mappings
                if _get_target_col(m)
            )

            if target_cols and source_exprs:
                sql = (
                    f"COPY INTO {quoted_target} ({target_cols}) "
                    f"FROM (SELECT {source_exprs} FROM {stage_ref}) "
                    f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                    f"ON_ERROR='CONTINUE'"
                )
            else:
                # Fallback if no valid mappings
                sql = (
                    f"COPY INTO {quoted_target} FROM {stage_ref} "
                    f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                    f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                    f"ON_ERROR='CONTINUE'"
                )
        else:
            # No mappings — use MATCH_BY_COLUMN_NAME as fallback
            if not stage_name.startswith("@"):
                stage_ref = f"@{stage_name}"
            else:
                stage_ref = stage_name

            sql = (
                f"COPY INTO {quoted_target} FROM {stage_ref} "
                f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                f"ON_ERROR='CONTINUE'"
            )

        activity.logger.info("Executing: %s", sql)
        result = provider._session.sql(sql).collect()

        activity.logger.info("COPY INTO complete: %s", result)

        # Parse COPY INTO result to get actual rows loaded and detect errors
        actual_rows_loaded = 0
        total_rows_parsed = 0
        total_errors_seen = 0
        failed_files: list[dict[str, Any]] = []

        for row in result:
            # Snowpark Row supports asDict(), dict-style access, and attribute access
            try:
                if hasattr(row, "asDict"):
                    row_dict = row.asDict()
                elif hasattr(row, "as_dict"):
                    row_dict = row.as_dict()
                else:
                    row_dict = row.__dict__
            except Exception:
                # Fallback: try dict-style key access directly on the Row
                row_dict = {
                    "file": row["file"] if "file" in row else "unknown",
                    "status": row["status"] if "status" in row else "",
                    "rows_parsed": row["rows_parsed"] if "rows_parsed" in row else 0,
                    "rows_loaded": row["rows_loaded"] if "rows_loaded" in row else 0,
                    "errors_seen": row["errors_seen"] if "errors_seen" in row else 0,
                    "first_error": row["first_error"] if "first_error" in row else None,
                }

            # Snowflake COPY INTO result columns (case-insensitive lookup)
            row_lower = {k.lower(): v for k, v in row_dict.items()}

            rows_loaded_val = row_lower.get("rows_loaded", 0) or 0
            rows_parsed_val = row_lower.get("rows_parsed", 0) or 0
            errors_seen_val = row_lower.get("errors_seen", 0) or 0
            status_val = str(row_lower.get("status", "")).upper()
            first_error = row_lower.get("first_error", None)
            file_name = row_lower.get("file", "unknown")

            actual_rows_loaded += int(rows_loaded_val)
            total_rows_parsed += int(rows_parsed_val)
            total_errors_seen += int(errors_seen_val)

            if status_val == "LOAD_FAILED" or int(errors_seen_val) > 0:
                failed_files.append({
                    "file": file_name,
                    "status": status_val,
                    "rows_parsed": int(rows_parsed_val),
                    "rows_loaded": int(rows_loaded_val),
                    "errors_seen": int(errors_seen_val),
                    "first_error": first_error,
                })

        # Determine overall load status
        if actual_rows_loaded == 0 and total_rows > 0:
            # Complete failure — no rows loaded at all
            error_details = "; ".join(
                f"[{f['file']}] {f['first_error']} "
                f"(parsed={f['rows_parsed']}, loaded={f['rows_loaded']}, errors={f['errors_seen']})"
                for f in failed_files
            )
            error_msg = (
                f"LOAD_FAILED: 0 of {total_rows_parsed} rows loaded into {target_table}. "
                f"Errors: {error_details}"
            )
            activity.logger.error(error_msg)
            return LoadResult(
                status="failed",
                target_table=target_table,
                rows_loaded=0,
                error=error_msg,
                details=str(result),
            )
        elif total_errors_seen > 0:
            # Partial failure — some rows loaded, some failed
            error_details = "; ".join(
                f"[{f['file']}] {f['first_error']} "
                f"(parsed={f['rows_parsed']}, loaded={f['rows_loaded']}, errors={f['errors_seen']})"
                for f in failed_files
            )
            error_msg = (
                f"PARTIAL_LOAD: {actual_rows_loaded} of {total_rows_parsed} rows loaded into {target_table}. "
                f"{total_errors_seen} errors. Details: {error_details}"
            )
            activity.logger.warning(error_msg)
            return LoadResult(
                status="partial",
                target_table=target_table,
                rows_loaded=actual_rows_loaded,
                error=error_msg,
                details=str(result),
            )
        else:
            # Full success
            activity.logger.info(
                "COPY INTO successful: %d rows loaded into %s",
                actual_rows_loaded, target_table,
            )
            return LoadResult(
                status="success",
                target_table=target_table,
                rows_loaded=actual_rows_loaded,
                details=str(result),
            )
    except Exception as e:
        activity.logger.error("COPY INTO failed: %s", e)
        return LoadResult(
            status="failed",
            target_table=target_table,
            error=str(e),
        )
    finally:
        provider.close_session()


# ─── Activity: Cleanup Stage ─────────────────────────────────────────────────


@activity.defn
async def cleanup_stage(params: dict[str, Any]) -> dict[str, Any]:
    """
    Remove files from the Snowflake stage after successful load.

    Input: {"stage_name": str, "runtime_type": str, "runtime_config": dict}
    Output: {"status": "cleaned" | "failed", ...}
    """
    from app.services.runtimes.factory import get_runtime_provider

    stage_name = params["stage_name"]

    activity.logger.info("Cleaning up stage: @%s", stage_name)

    provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
    _create_session(provider, params["runtime_config"])

    try:
        result = provider.cleanup_stage(stage_name)
        return result
    except Exception as e:
        activity.logger.warning("Stage cleanup failed: %s", e)
        return {"status": "cleanup_failed", "error": str(e)}
    finally:
        provider.close_session()


# ─── Activity: Execute SQL Node ──────────────────────────────────────────────


@activity.defn
async def execute_sql_node(params: dict[str, Any]) -> dict[str, Any]:
    """
    Execute a SQL node's code on the runtime.

    Input: {"node_id": str, "code": str, "runtime_type": str, "runtime_config": dict}
    Output: {"status": "success", "query_ids": dict} or {"status": "failed", "error": str}
    """
    from app.services.runtimes.factory import get_runtime_provider

    node_id      = params["node_id"]
    code         = params["code"]
    target_table = params.get("target_table", "")
    post_proc    = params.get("post_processing", {}) or {}

    activity.logger.info("Executing SQL node %s", node_id)
    activity.logger.info("SQL code for %s (len=%d):\n%s", node_id, len(code), code)
    activity.heartbeat(f"SQL node {node_id}: executing")

    provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
    _create_session(provider, params["runtime_config"])

    try:
        result = provider.execute_query(code)
        query_ids = result if isinstance(result, dict) else {}
        activity.logger.info("SQL node %s complete: %s", node_id, query_ids)

        # ── Post-processing: update scalar and grid variables ──────────────
        variable_results: dict = {}
        scalar_vars = post_proc.get("scalarVariables", []) or []
        grid_vars   = post_proc.get("gridVariables", []) or []

        for sv in scalar_vars:
            var_name   = (sv.get("variable") or "").strip()
            expression = (sv.get("expression") or "").strip()
            if not var_name or not expression:
                continue
            try:
                # Allow full SELECT or wrap a bare expression
                sql_upper = expression.upper().lstrip()
                if sql_upper.startswith("SELECT"):
                    scalar_sql = expression
                elif target_table:
                    scalar_sql = f"SELECT ({expression}) AS _val FROM {target_table} LIMIT 1"
                else:
                    scalar_sql = f"SELECT ({expression}) AS _val"

                rows = provider._session.sql(scalar_sql).collect()
                value = str(rows[0][0]) if rows else None
                qid = provider._get_last_query_id()
                variable_results[var_name] = {"type": "scalar", "value": value, "query_id": qid}
                activity.logger.info("Scalar var %r = %r", var_name, value)
            except Exception as ve:
                activity.logger.warning("Scalar variable %r failed: %s", var_name, ve)
                variable_results[var_name] = {"type": "scalar", "error": str(ve)}

        for gv in grid_vars:
            var_name  = (gv.get("variable") or "").strip()
            col_defs  = gv.get("columns") or []   # new format: [{id, name}, ...]
            data_rows = gv.get("dataRows") or []  # new format: [{id, cells: {colId: val}}, ...]
            if not var_name:
                continue

            # New table-editor format: convert columns + dataRows to [{colName: val, ...}, ...]
            if isinstance(col_defs, list) and col_defs:
                row_data = []
                for dr in data_rows:
                    cells = dr.get("cells") or {}
                    row_dict = {c["name"]: cells.get(c["id"], "") for c in col_defs if c.get("name")}
                    row_data.append(row_dict)
                variable_results[var_name] = row_data
                activity.logger.info("Grid var %r: %d rows from table editor", var_name, len(row_data))
                continue

            # Legacy fallback: query from target table using comma-sep columns string
            columns  = (gv.get("columns") or "*") if isinstance(gv.get("columns"), str) else "*"
            rows_val = (gv.get("rows") or "").strip() if isinstance(gv.get("rows"), str) else ""
            if not target_table:
                activity.logger.warning("Grid variable %r skipped: no target_table", var_name)
                continue
            try:
                limit_clause = f" LIMIT {int(rows_val)}" if rows_val and rows_val.isdigit() else ""
                grid_sql = f"SELECT {columns} FROM {target_table}{limit_clause}"
                sf_rows = provider._session.sql(grid_sql).collect()
                row_data = []
                for row in sf_rows:
                    try:
                        row_data.append(row.as_dict())
                    except Exception:
                        try:
                            row_data.append(dict(zip(row.__fields__, row)))
                        except Exception:
                            row_data.append({str(i): v for i, v in enumerate(row)})
                variable_results[var_name] = row_data
                activity.logger.info("Grid var %r: %d rows captured from %s", var_name, len(row_data), target_table)
            except Exception as ve:
                activity.logger.warning("Grid variable %r failed: %s", var_name, ve)
                variable_results[var_name] = {"error": str(ve)}

        return {
            "status": "success",
            "node_id": node_id,
            "query_ids": query_ids,
            "variable_results": variable_results,
        }
    except Exception as e:
        activity.logger.error("SQL node %s failed: %s", node_id, e)
        raise
    finally:
        provider.close_session()


# ─── Activity: Update TransferRun ────────────────────────────────────────────


@activity.defn
async def update_transfer_run(params: dict[str, Any]) -> dict[str, Any]:
    """
    Update the TransferRun record with final status and results.

    Called at the end of the workflow to persist the outcome to the database.

    Input: {"transfer_run_id": str, "status": str, "node_results": dict, "logs": list}
    Output: {"status": "updated"}
    """
    from datetime import datetime, timezone
    from uuid import UUID

    from sqlalchemy.orm.attributes import flag_modified

    from app.core.database import SessionLocal
    from app.models.data import TransferRun

    transfer_run_id = UUID(params["transfer_run_id"])
    status = params["status"]
    node_results = params.get("node_results", {})
    logs = params.get("logs", [])

    activity.logger.info(
        "Updating TransferRun %s → status=%s", transfer_run_id, status
    )

    db = SessionLocal()
    try:
        transfer_run = (
            db.query(TransferRun)
            .filter(TransferRun.id == transfer_run_id)
            .first()
        )

        if transfer_run is None:
            activity.logger.error("TransferRun %s not found", transfer_run_id)
            return {"status": "not_found"}

        transfer_run.status = status
        transfer_run.completed_at = datetime.now(timezone.utc)

        if transfer_run.started_at:
            duration = (transfer_run.completed_at - transfer_run.started_at).total_seconds()
            transfer_run.duration_ms = int(duration * 1000)

        # Merge metrics — collect all variable results from node results
        metrics = dict(transfer_run.metrics or {})
        metrics["node_results"] = node_results
        metrics["logs"] = logs

        # Aggregate variable results from all nodes into a single map
        # Grid vars are stored as plain arrays: { "employee_grid": [{...}, {...}] }
        # Scalar vars are stored as: { "row_count": "5" }
        all_variable_results: dict = {}
        for node_result in node_results.values():
            if isinstance(node_result, dict):
                for var_name, var_data in (node_result.get("variable_results") or {}).items():
                    all_variable_results[var_name] = var_data
        if all_variable_results:
            metrics["variable_results"] = all_variable_results
            activity.logger.info("Variable results stored: %s", list(all_variable_results.keys()))

        transfer_run.metrics = metrics
        flag_modified(transfer_run, "metrics")

        db.commit()
        activity.logger.info("TransferRun %s updated successfully", transfer_run_id)
        return {"status": "updated"}
    except Exception as e:
        db.rollback()
        activity.logger.error("Failed to update TransferRun: %s", e)
        raise
    finally:
        db.close()


# ─── Activity: Execute Python Node ───────────────────────────────────────────


@activity.defn
async def execute_python_node(params: dict[str, Any]) -> dict[str, Any]:
    """Execute a python-execution node in a RestrictedPython sandbox.

    Input: {"node_id": str, "node_name": str, "code": str,
            "input_vars": dict, "output_var": str|None,
            "timeout_seconds": int, "is_dry_run": bool,
            "runtime_type": str, "runtime_config": dict}
    Output: {"status": "success", "node_id": str, "node_name": str, "output": dict}
    """
    from app.pipeline.node_handlers.python_execution import PythonNodeHandler, PythonNodeConfig

    node_id   = params["node_id"]
    node_name = params.get("node_name", node_id)
    activity.logger.info("Executing Python node '%s'", node_name)

    config = PythonNodeConfig(
        node_id=node_id,
        node_name=node_name,
        node_type="python-execution",
        is_dry_run=params.get("is_dry_run", False),
        code=params.get("code", ""),
        input_vars=params.get("input_vars", {}),
        output_var=params.get("output_var"),
        timeout_seconds=int(params.get("timeout_seconds", 60)),
        runtime_type=params.get("runtime_type", ""),
        runtime_config=params.get("runtime_config", {}),
    )

    handler = PythonNodeHandler()
    return await handler.execute(config, None)


# ─── Activity: Execute Python via Snowpark ───────────────────────────────────


@activity.defn
async def execute_python_snowpark(params: dict[str, Any]) -> dict[str, Any]:
    """
    Execute user-supplied Python code using a live Snowpark session.

    The code runs in a real Python interpreter (not RestrictedPython) with these
    names pre-injected as globals:

        session       — live snowflake.snowpark.Session
        source_data   — Snowpark DataFrame of the upstream table (if supplied)
        df            — alias for source_data
        F             — snowflake.snowpark.functions module
        lit, col, when, sum_, avg_, count, max_, min_  — common Snowpark funcs

    The code MUST assign its output to one of:
        result        — preferred output name (Snowpark DataFrame)
        df            — also accepted

    If a target_table is supplied, the result DataFrame is written there
    (CREATE OR REPLACE TABLE semantics).

    Example code:
        result = df.with_column("salary", lit(100))

        # or multi-step:
        filtered = df.filter(col("salary") > 50000)
        result   = filtered.with_column("bonus", col("salary") * lit(0.1))
    """
    from app.services.runtimes.factory import get_runtime_provider  # noqa: PLC0415

    node_id      = params["node_id"]
    node_name    = params.get("node_name", node_id)
    code         = params.get("code", "")
    source_table = params.get("source_table", "")
    target_table = params.get("target_table", "")
    write_mode   = params.get("write_mode", "overwrite")

    activity.logger.info("Executing Python/Snowpark node '%s'", node_name)
    activity.logger.info("Python code (len=%d):\n%s", len(code), code)
    activity.heartbeat(f"Python/Snowpark node '{node_name}': executing")

    provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
    _create_session(provider, params["runtime_config"])

    try:
        import snowflake.snowpark.functions as _spF  # noqa: PLC0415

        session = provider._session

        # Build the execution globals — everything the user needs for Snowpark
        exec_globals: dict[str, Any] = {
            "__builtins__": __builtins__,
            "session":      session,
            "F":            _spF,
            # Common shortcuts so users don't need to prefix with F.
            "lit":   _spF.lit,
            "col":   _spF.col,
            "when":  _spF.when,
            "sum_":  _spF.sum,
            "avg_":  _spF.avg,
            "count": _spF.count,
            "max_":  _spF.max,
            "min_":  _spF.min,
        }

        # Make upstream data available as `source_data` / `df`
        if source_table:
            try:
                _src_df = session.table(source_table)
                exec_globals["source_data"] = _src_df
                exec_globals["df"]          = _src_df
                activity.logger.info("Snowpark source_data = table(%r)", source_table)
            except Exception as _te:
                activity.logger.warning("Could not load source table %r: %s", source_table, _te)

        exec_locals: dict[str, Any] = {}

        try:
            exec(code, exec_globals, exec_locals)  # noqa: S102
        except Exception as exec_err:
            raise RuntimeError(
                f"Python/Snowpark node '{node_name}' runtime error: {exec_err}"
            ) from exec_err

        # Resolve result DataFrame — prefer explicit `result`, fall back to `df`
        result_df = (
            exec_locals.get("result")
            or exec_locals.get("df")
            or exec_globals.get("df")
        )

        rows_written = 0
        if result_df is not None and target_table:
            activity.logger.info("Writing result DataFrame to %r (mode=%s)", target_table, write_mode)
            result_df.write.mode(write_mode).save_as_table(target_table)
            rows_written = result_df.count()
            activity.logger.info("Python/Snowpark node '%s': wrote %d rows to %s",
                                  node_name, rows_written, target_table)
        elif result_df is None:
            activity.logger.warning(
                "Python/Snowpark node '%s': code did not assign 'result' or 'df' — no data written",
                node_name,
            )

        return {
            "status": "success",
            "node_id": node_id,
            "node_name": node_name,
            "rows_written": rows_written,
            "target_table": target_table,
        }

    except Exception as e:
        activity.logger.error("Python/Snowpark node '%s' failed: %s", node_name, e)
        raise
    finally:
        provider.close_session()


# ─── Dynamic Node Activity ────────────────────────────────────────────────────
# Registered as a catch-all so the workflow can call activities by the NODE's
# human-readable display name (e.g. "Create Table", "Run Transformation").
# The Temporal timeline then shows the node name instead of the function name.
#
# The caller must embed `_impl` in the params dict to tell us which
# internal implementation to dispatch to.
#
# Supported _impl values:
#   "execute_sql_node"    → delegate to execute_sql_node()
#   "load_to_target"      → delegate to load_to_target()
#   "execute_python_node" → delegate to execute_python_node()
# ─────────────────────────────────────────────────────────────────────────────

# Note: dynamic activity approach was removed because Temporal Python SDK
# requires Sequence[temporalio.common.RawValue] signature for dynamic=True,
# which conflicts with get_type_hints() resolution in some environments.
# Node names are instead conveyed via activity_id (visible in Event History).
