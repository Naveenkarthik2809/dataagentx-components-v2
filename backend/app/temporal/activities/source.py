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
    Fetch rows from source connector and write to a local Parquet file.

    This activity is connector-only — it does NOT interact with the runtime
    provider or staging. The resulting file path is returned so a separate
    staging activity can upload it.

    Input:
        source_config: dict — connection credentials
        connector_type: str — connector identifier
        schema_name: str — schema containing the table
        table_name: str — source table name
        batch_size: int — rows per batch
        cursor_column: str|None — column for cursor-based pagination
        cursor_state: dict|None — current cursor position
        batch_num: int — sequential batch number
        pipeline_id: str — pipeline identifier (for file naming)
        custom_query: str — pre-built extraction query (REQUIRED)

    Output:
        {
            "is_empty": bool,
            "row_count": int,
            "file_path": str,       # local path to Parquet file
            "file_name": str,       # filename only
            "size_bytes": int,
            "cursor_state": dict|None,
        }
        or {"is_empty": True} if no rows returned.

    Raises:
        ApplicationError(non_retryable=True): If custom_query is missing.
    """
    from app.services.connectors.factory import build_connector
    from app.services.pipelines.file_writer import BatchFileWriter

    batch_num = params["batch_num"]
    pipeline_id = params["pipeline_id"]
    batch_size = params["batch_size"]
    custom_query = (params.get("custom_query") or "").strip()

    # custom_query must be pre-built by pipeline_service
    if not custom_query:
        raise ApplicationError(
            "extract_batch_to_file requires 'custom_query' in params. "
            "The pipeline service must build the query before dispatching.",
            non_retryable=True,
        )

    activity.logger.info("Batch %d: starting extraction", batch_num)
    activity.heartbeat(f"Batch {batch_num}: connecting to source")

    # Build connector
    connector = build_connector(params["connector_type"])

    # Resolve cursor state
    cursor_column = params.get("cursor_column")
    cursor_state = params.get("cursor_state")

    # For stateless activities without cursor_column, use OFFSET
    if not cursor_column and batch_num > 0:
        cursor_state = {"offset": batch_num * batch_size}

    # Open cursor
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

        # Fetch raw tuples directly from connector (no dict overhead)
        raw_rows, column_names, new_cursor_state = connector.fetch_batch(
            cursor_handle, batch_size
        )

        if not raw_rows:
            activity.logger.info(
                "Batch %d: no rows returned (extraction complete)", batch_num
            )
            return {"is_empty": True}

        row_count = len(raw_rows)
        activity.logger.info("Batch %d: fetched %d rows", batch_num, row_count)
        activity.heartbeat(f"Batch {batch_num}: writing {row_count} rows to Parquet")

        # Write to Parquet via Polars (raw tuples → columnar → Parquet)
        writer = BatchFileWriter()
        file_info = writer.write(
            raw_rows=raw_rows,
            column_names=column_names,
            batch_num=batch_num,
            pipeline_id=pipeline_id,
        )

        activity.logger.info(
            "Batch %d: wrote %d bytes to %s",
            batch_num,
            file_info["size_bytes"],
            file_info["file_name"],
        )

        return {
            "is_empty": False,
            "row_count": row_count,
            "file_path": file_info["path"],
            "file_name": file_info["file_name"],
            "size_bytes": file_info["size_bytes"],
            "cursor_state": new_cursor_state,
        }

    finally:
        try:
            connector.close_batch_cursor(cursor_handle)
        except Exception:
            pass
