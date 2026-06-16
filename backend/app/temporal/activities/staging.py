"""
Staging activities — runtime provider-driven.

These activities interact with the runtime provider (Snowflake, Databricks, etc.)
for staging operations. They have NO knowledge of source connectors.

Activities:
- ensure_stage: Create staging area if not exists
- stage_batch_file: Upload local file to runtime stage
- load_to_target: Bulk load from stage to target table
- cleanup_stage: Remove files from stage after load
"""

from __future__ import annotations

import logging
from typing import Any

from temporalio import activity

from app.temporal.activities._session import runtime_session
from app.temporal.schemas import LoadResult

logger = logging.getLogger(__name__)


@activity.defn(name="ensure_stage")
async def ensure_stage(params: dict[str, Any]) -> dict[str, Any]:
    """
    Ensure the staging area exists on the runtime.

    Delegates to provider.ensure_staging_area() — each runtime handles
    this differently (Snowflake: CREATE STAGE, Databricks: CREATE VOLUME, etc.)

    Input:
        stage_name: str — logical name for the staging area
        runtime_type: str — runtime provider type
        runtime_config: dict — runtime connection config

    Output:
        {"status": "ok" | "warning", "stage_name": str}
    """
    stage_name = params["stage_name"]

    activity.logger.info("Ensuring staging area exists: %s", stage_name)

    try:
        with runtime_session(params["runtime_type"], params["runtime_config"]) as provider:
            result = provider.ensure_staging_area(stage_name)
            return result
    except Exception as e:
        activity.logger.warning("Could not ensure staging area %s: %s", stage_name, e)
        return {"status": "warning", "stage_name": stage_name, "error": str(e)}


@activity.defn(name="stage_batch_file")
async def stage_batch_file(params: dict[str, Any]) -> dict[str, Any]:
    """
    Upload a local Parquet file to the runtime's staging area.

    After successful staging, cleans up the local file.

    Input:
        file_path: str — absolute path to local file
        file_name: str — filename (for logging/tracking)
        stage_name: str — target stage name
        runtime_type: str — runtime provider type
        runtime_config: dict — runtime connection config

    Output:
        {"status": "staged", "file_name": str}
    """
    from app.services.pipelines.file_writer import BatchFileWriter

    file_path = params["file_path"]
    file_name = params["file_name"]
    stage_name = params["stage_name"]

    activity.logger.info("Staging file %s to @%s", file_name, stage_name)

    # Structured heartbeat + Redis push
    _workflow_id = params.get("workflow_id", "")
    _node_id = params.get("node_id", "")
    _node_name = params.get("node_name", "")

    def _heartbeat_log(stage: str, message: str) -> None:
        from datetime import datetime, timezone as tz
        entry = {
            "stage": stage,
            "message": message,
            "level": "info",
            "tag": "INFO",
            "state": stage,
            "timestamp": datetime.now(tz.utc).isoformat(),
            "node_name": _node_name,
            "node_id": _node_id,
        }
        activity.heartbeat(entry)
        if _workflow_id:
            try:
                from app.temporal.log_stream import push_log
                push_log(_workflow_id, entry)
            except Exception:
                pass

    _heartbeat_log("staging", f"Staging {file_name}")

    with runtime_session(params["runtime_type"], params["runtime_config"]) as provider:
        provider.stage_file(
            local_path=file_path,
            stage_name=stage_name,
            overwrite=True,
        )

    activity.logger.info("Staged %s to @%s", file_name, stage_name)

    # Cleanup local file after successful staging
    writer = BatchFileWriter()
    writer.cleanup_file(file_path)

    return {"status": "staged", "file_name": file_name}


@activity.defn(name="load_to_target")
async def load_to_target(params: dict[str, Any]) -> LoadResult:
    """
    Load staged files into the target table via the runtime provider.

    Delegates to provider.load_from_stage() which handles runtime-specific
    bulk load logic (Snowflake COPY INTO, Databricks COPY INTO, etc.)

    Input:
        stage_name: str — stage containing files
        target_table: str — fully qualified target table
        file_format: str — format type (default: "parquet")
        runtime_type: str — runtime provider type
        runtime_config: dict — runtime connection config
        total_rows: int — expected row count (for logging)
        column_mappings: list[dict] — optional column mapping pairs

    Output:
        LoadResult dataclass
    """
    stage_name = params["stage_name"]
    target_table = params["target_table"]
    file_format = params.get("file_format", "parquet")
    total_rows = params.get("total_rows", 0)
    column_mappings = params.get("column_mappings", [])

    activity.logger.info(
        "Loading %d rows from @%s into %s (mappings: %d)",
        total_rows,
        stage_name,
        target_table,
        len(column_mappings),
    )

    # Structured heartbeat + Redis push
    _workflow_id = params.get("workflow_id", "")
    _node_id = params.get("node_id", "")
    _node_name = params.get("node_name", "")

    def _heartbeat_log(stage: str, message: str) -> None:
        from datetime import datetime, timezone as tz
        entry = {
            "stage": stage,
            "message": message,
            "level": "info",
            "tag": "INFO",
            "state": stage,
            "timestamp": datetime.now(tz.utc).isoformat(),
            "node_name": _node_name,
            "node_id": _node_id,
        }
        activity.heartbeat(entry)
        if _workflow_id:
            try:
                from app.temporal.log_stream import push_log
                push_log(_workflow_id, entry)
            except Exception:
                pass

    _heartbeat_log("load_start", f"Loading into {target_table}")

    try:
        with runtime_session(params["runtime_type"], params["runtime_config"]) as provider:
            result = provider.load_from_stage(
                stage_name=stage_name,
                target_table=target_table,
                file_format={"type": file_format},
                options={
                    "column_mappings": column_mappings,
                    "on_error": "CONTINUE",
                },
            )

            status = result.get("status", "failed")
            rows_loaded = result.get("rows_loaded", 0)
            error_msg = result.get("error", "")
            failed_files = result.get("failed_files", [])

            if status == "failed":
                if failed_files:
                    error_details = "; ".join(
                        f"[{f['file']}] {f['first_error']} "
                        f"(parsed={f['rows_parsed']}, loaded={f['rows_loaded']}, errors={f['errors_seen']})"
                        for f in failed_files
                    )
                    error_msg = (
                        f"LOAD_FAILED: 0 of {result.get('rows_parsed', 0)} rows "
                        f"loaded into {target_table}. Errors: {error_details}"
                    )
                activity.logger.error(error_msg or f"Load into {target_table} failed")
                return LoadResult(
                    status="failed",
                    target_table=target_table,
                    rows_loaded=0,
                    error=error_msg,
                    details=str(result.get("details", "")),
                )
            elif status == "partial":
                error_details = "; ".join(
                    f"[{f['file']}] {f['first_error']} "
                    f"(parsed={f['rows_parsed']}, loaded={f['rows_loaded']}, errors={f['errors_seen']})"
                    for f in failed_files
                )
                error_msg = (
                    f"PARTIAL_LOAD: {rows_loaded} of {result.get('rows_parsed', 0)} rows "
                    f"loaded into {target_table}. "
                    f"{result.get('errors_seen', 0)} errors. Details: {error_details}"
                )
                activity.logger.warning(error_msg)
                return LoadResult(
                    status="partial",
                    target_table=target_table,
                    rows_loaded=rows_loaded,
                    error=error_msg,
                    details=str(result.get("details", "")),
                )
            else:
                activity.logger.info(
                    "Load successful: %d rows loaded into %s",
                    rows_loaded,
                    target_table,
                )
                return LoadResult(
                    status="success",
                    target_table=target_table,
                    rows_loaded=rows_loaded,
                    details=str(result.get("details", "")),
                )
    except Exception as e:
        activity.logger.error("Load into %s failed: %s", target_table, e)
        return LoadResult(
            status="failed",
            target_table=target_table,
            error=str(e),
        )


@activity.defn(name="cleanup_stage")
async def cleanup_stage(params: dict[str, Any]) -> dict[str, Any]:
    """
    Remove files from the staging area after successful load.

    Input:
        stage_name: str — stage to clean
        runtime_type: str — runtime provider type
        runtime_config: dict — runtime connection config

    Output:
        {"status": "cleaned" | "cleanup_failed", ...}
    """
    stage_name = params["stage_name"]

    activity.logger.info("Cleaning up stage: @%s", stage_name)

    try:
        with runtime_session(params["runtime_type"], params["runtime_config"]) as provider:
            result = provider.cleanup_stage(stage_name)
            return result
    except Exception as e:
        activity.logger.warning("Stage cleanup failed: %s", e)
        return {"status": "cleanup_failed", "error": str(e)}
