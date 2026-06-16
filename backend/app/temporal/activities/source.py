"""
Source extraction activities — connector-driven.

These activities interact with source connectors (Postgres, MySQL, S3, etc.)
to extract data. They have NO knowledge of runtime providers or staging.

Activities:
- estimate_row_count: Get approximate row count from source
- extract_batch_to_file: Fetch rows → write Parquet file locally
"""

from __future__ import annotations

import logging
from typing import Any

from temporalio import activity
from temporalio.exceptions import ApplicationError

logger = logging.getLogger(__name__)


@activity.defn(name="estimate_row_count")
async def estimate_row_count(params: dict[str, Any]) -> dict[str, Any]:
    """
    Estimate the number of rows in the source table.

    Delegates to connector.estimate_row_count() which uses
    runtime-specific statistics queries (pg_stat, INFORMATION_SCHEMA, etc.)

    Input:
        source_config: dict — connection credentials
        connector_type: str — connector identifier
        schema_name: str — schema containing the table
        table_name: str — table to estimate

    Output:
        {"estimated_rows": int}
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
            count,
            params["schema_name"],
            params["table_name"],
        )
        return {"estimated_rows": count}
    except Exception as e:
        activity.logger.warning("Could not estimate row count: %s", e)
        return {"estimated_rows": 0}


@activity.defn(name="extract_batch_to_file")
async def extract_batch_to_file(params: dict[str, Any]) -> dict[str, Any]:
    """
    Extract data from source → Parquet file via Polars + ConnectorX.

    Uses connector.extract_to_parquet() which picks the fastest native path:
    - SQL DBs (Postgres, MySQL): ConnectorX Rust binary protocol → Arrow → Parquet
    - File sources (S3): Direct download + Polars scan
    - APIs/Others: Streaming pages → ParquetWriter
    - Fallback: cursor + zip transpose → streaming ParquetWriter

    Fault Tolerance & State Management:
    - IDEMPOTENT: Output path is deterministic (pipeline_id + batch_num).
      Re-running the same activity overwrites the file — safe for retries.
    - HEARTBEAT: Reports progress so Temporal knows the activity is alive.
      If heartbeat times out, Temporal will retry on another worker.
    - CLEANUP ON FAILURE: Partial/corrupt files are removed before retry.
    - CONNECTORX FALLBACK: If ConnectorX fails (unsupported data type,
      connection issue), automatically falls back to cursor-based extraction.
    - DETERMINISTIC NAMING: File names are based on pipeline_id + batch_num,
      so retries produce the same file path (no orphaned files).

    Input:
        source_config: dict — connection credentials
        connector_type: str — connector identifier
        schema_name: str — schema containing the table
        table_name: str — source table name
        batch_size: int — row_group_size for Parquet
        batch_num: int — sequential batch number
        pipeline_id: str — pipeline identifier (for file naming)
        custom_query: str — pre-built extraction query (REQUIRED)
        cursor_column: str|None — column for partitioned parallel reads
        partition_num: int — number of parallel partitions (default 1)
        max_rows: int|None — optional row limit for this batch

    Output:
        {
            "is_empty": bool,
            "row_count": int,
            "file_path": str,
            "file_name": str,
            "size_bytes": int,
            "duration_ms": int,
            "partitions_used": int,
        }
        or {"is_empty": True} if no rows returned.
    """
    import os
    from app.services.connectors.factory import build_connector

    batch_num = params["batch_num"]
    pipeline_id = params["pipeline_id"]
    batch_size = params.get("batch_size", 250_000)
    custom_query = (params.get("custom_query") or "").strip()

    if not custom_query:
        raise ApplicationError(
            "extract_batch_to_file requires 'custom_query' in params. "
            "The pipeline service must build the query before dispatching.",
            non_retryable=True,
        )

    # Deterministic output path — ensures idempotent retries
    output_dir = "/tmp/dataagentx_batches"
    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(output_dir, f"batch_{pipeline_id}_{batch_num:05d}.parquet")

    # Cleanup any leftover from a previous failed attempt (idempotent retry)
    if os.path.exists(output_path):
        os.remove(output_path)

    activity.logger.info(
        "Batch %d: starting Polars extraction (pipeline=%s)", batch_num, pipeline_id
    )

    # Structured heartbeat + Redis log push
    _workflow_id = params.get("workflow_id", "")
    _node_id = params.get("node_id", "")
    _node_name = params.get("node_name", f"Source (batch {batch_num})")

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

    _heartbeat_log("extract_init", f"Batch {batch_num}: initializing connector")

    # Build connector
    connector = build_connector(params["connector_type"])

    # Extraction parameters
    partition_column = params.get("cursor_column")
    partition_num = params.get("partition_num", 1)
    max_rows = params.get("max_rows")

    _heartbeat_log("extract_run", f"Batch {batch_num}: extracting to Parquet via Polars")

    try:
        # Single call — connector picks its fastest path
        result = connector.extract_to_parquet(
            config=params["source_config"],
            query=custom_query,
            output_path=output_path,
            row_group_size=batch_size,
            max_rows=max_rows,
            partition_column=partition_column,
            partition_num=partition_num,
        )
    except Exception as e:
        # Cleanup partial file on failure before Temporal retries
        if os.path.exists(output_path):
            try:
                os.remove(output_path)
            except OSError:
                pass
        activity.logger.error("Batch %d: extraction failed: %s", batch_num, e)
        raise  # Let Temporal retry with its retry policy

    if result.row_count == 0:
        activity.logger.info("Batch %d: no rows returned (extraction complete)", batch_num)
        # Cleanup empty file
        if os.path.exists(output_path):
            try:
                os.remove(output_path)
            except OSError:
                pass
        return {"is_empty": True}

    activity.logger.info(
        "Batch %d: extracted %d rows (%d bytes, %dms, %d partitions) → %s",
        batch_num,
        result.row_count,
        result.size_bytes,
        result.duration_ms,
        result.partitions_used,
        os.path.basename(result.file_path),
    )

    return {
        "is_empty": False,
        "row_count": result.row_count,
        "file_path": result.file_path,
        "file_name": os.path.basename(result.file_path),
        "size_bytes": result.size_bytes,
        "duration_ms": result.duration_ms,
        "partitions_used": result.partitions_used,
        "cursor_state": None,  # Not needed — extraction is self-contained
    }
