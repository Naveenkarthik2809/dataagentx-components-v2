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

from app.temporal.schemas import BatchResult, ExtractionParams, LoadResult

logger = logging.getLogger(__name__)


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
    provider.create_session(runtime_config)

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
        provider.create_session(params["runtime_config"])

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

    activity.logger.info(
        "Loading %d rows from @%s into %s (mappings: %d)",
        total_rows, stage_name, target_table, len(column_mappings),
    )
    activity.heartbeat(f"COPY INTO {target_table}")

    provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
    provider.create_session(params["runtime_config"])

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

            target_cols = ", ".join(
                f'"{m["destinationColumn"]}"' for m in active_mappings
                if m.get("destinationColumn")
            )
            source_exprs = ", ".join(
                f'$1:"{m["sourceColumn"]}"::VARCHAR' for m in active_mappings
                if m.get("destinationColumn")
            )

            if target_cols and source_exprs:
                sql = (
                    f"COPY INTO {target_table} ({target_cols}) "
                    f"FROM (SELECT {source_exprs} FROM {stage_ref}) "
                    f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                    f"ON_ERROR='CONTINUE'"
                )
            else:
                # Fallback if no valid mappings
                sql = (
                    f"COPY INTO {target_table} FROM {stage_ref} "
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
                f"COPY INTO {target_table} FROM {stage_ref} "
                f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                f"ON_ERROR='CONTINUE'"
            )

        activity.logger.info("Executing: %s", sql)
        result = provider._session.sql(sql).collect()

        activity.logger.info("COPY INTO complete: %s", result)
        return LoadResult(
            status="success",
            target_table=target_table,
            rows_loaded=total_rows,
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
    provider.create_session(params["runtime_config"])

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

    node_id = params["node_id"]
    code = params["code"]

    activity.logger.info("Executing SQL node %s", node_id)
    activity.heartbeat(f"SQL node {node_id}: executing")

    provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
    provider.create_session(params["runtime_config"])

    try:
        result = provider.execute_query(code)
        query_ids = result if isinstance(result, dict) else {}
        activity.logger.info("SQL node %s complete: %s", node_id, query_ids)
        return {"status": "success", "node_id": node_id, "query_ids": query_ids}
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

        # Merge metrics
        metrics = dict(transfer_run.metrics or {})
        metrics["node_results"] = node_results
        metrics["logs"] = logs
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
