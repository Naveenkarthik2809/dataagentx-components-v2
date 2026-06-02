"""
SourceNodeExecutor — executes source-table pipeline nodes via batch extraction.

Orchestrates the full extraction flow:
1. Try fast-path: connector.extract_to_parquet() (ConnectorX, zero-copy)
2. Fallback: cursor-based batch extraction with overlapped fetch/stage
3. Upload (stage) each file to the runtime (Snowflake internal stage)
4. Execute COPY INTO to load staged data into target table
5. Cleanup stage

Performance optimizations:
- Fast-path uses ConnectorX (Rust binary protocol → Arrow → Parquet) when available
- Batched DB writes: logs and tracker updates are buffered and flushed once per batch
- Overlapped I/O: staging batch N while fetching batch N+1 via asyncio
- Zero-copy Parquet writes via Polars (columnar transpose in C, Rust writer)
- Reduced log granularity in hot loop (detailed logs every 10 batches)

Supports:
- Resume from failure (via BatchTracker reading TransferRun.tasks)
- Per-batch retry with exponential backoff
- Memory-efficient streaming (only one batch in memory/disk at a time)
- Any source connector that implements batch extraction methods
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.data import TransferRun
from app.services.connectors.base import BaseConnector
from app.services.connectors.factory import build_connector
from app.services.pipelines.batch_tracker import BatchTracker
from app.services.pipelines.file_writer import BatchFileWriter
from app.services.runtimes.base import RuntimeProviderBase

logger = logging.getLogger(__name__)

# Default configuration
DEFAULT_BATCH_SIZE = 250_000
DEFAULT_MAX_RETRIES = 3
DEFAULT_RETRY_BASE_DELAY = 2.0  # seconds
DEFAULT_STAGE_NAME_TEMPLATE = "pipeline_{pipeline_id}_extract"
# How often to flush logs/progress to DB (every N batches)
DB_FLUSH_INTERVAL = 10


class SourceNodeExecutor:
    """Executes a source-table pipeline node via batch extraction.

    Uses a two-tier strategy:
    1. Fast-path: connector.extract_to_parquet() for connectors that support it
       (ConnectorX → Arrow → Parquet in Rust, bypasses Python entirely)
    2. Fallback: cursor-based batch extraction with overlapped staging
    """

    def __init__(
        self,
        db: Session,
        runtime_provider: RuntimeProviderBase,
        transfer_run: TransferRun,
        workspace_id: UUID,
    ):
        self.db = db
        self.runtime = runtime_provider
        self.transfer_run = transfer_run
        self.workspace_id = workspace_id
        self.file_writer = BatchFileWriter()
        self.tracker = BatchTracker(db, transfer_run)
        # Thread pool for overlapping staging I/O with fetch
        self._stage_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="stage")
        # Buffered log entries — flushed periodically instead of per-call
        self._log_buffer: list[dict[str, Any]] = []

    # ─── Logging (Buffered) ───────────────────────────────────────────────────

    def _log_task(self, stage: str, message: str, status: str = "info", flush: bool = False, **extra) -> None:
        """Buffer a log entry. Only flushes to DB when flush=True or buffer is large."""
        entry = {
            "stage": stage,
            "message": message,
            "status": status,
            "tag": status.upper(),
            "state": stage,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            **extra,
        }
        self._log_buffer.append(entry)
        logger.info("[%s] %s", stage, message)

        # Flush to DB on explicit request or when buffer gets large
        if flush or len(self._log_buffer) >= 20:
            self._flush_logs()

    def _flush_logs(self) -> None:
        """Persist buffered log entries to TransferRun.metrics in a single DB write."""
        if not self._log_buffer:
            return
        metrics = dict(self.transfer_run.metrics or {})
        logs = list(metrics.get("logs", []))
        logs.extend(self._log_buffer)
        metrics["logs"] = logs
        self.transfer_run.metrics = metrics
        flag_modified(self.transfer_run, "metrics")
        self.db.flush()
        self._log_buffer.clear()

    # ─── Main Execute ─────────────────────────────────────────────────────────

    async def execute(self, node_config: dict[str, Any]) -> dict[str, Any]:
        """
        Execute the source node extraction flow.

        Tries fast-path (extract_to_parquet) first, falls back to cursor-based.
        """
        # ─── Parse config ─────────────────────────────────────────────────
        connection_id = UUID(node_config["connection_id"])
        schema_name = node_config.get("schema_name", "public")
        table_name = node_config["table_name"]
        batch_size = node_config.get("batch_size", DEFAULT_BATCH_SIZE)
        cursor_column = node_config.get("cursor_column") or None
        stage_name = node_config.get(
            "stage_name",
            DEFAULT_STAGE_NAME_TEMPLATE.format(pipeline_id=str(self.transfer_run.runner_id)[:8]),
        )
        target_table = node_config["target_table"]
        file_format = node_config.get("file_format", "parquet")
        max_retries = node_config.get("max_retries", DEFAULT_MAX_RETRIES)
        # Custom query from the Configure step (data_selection, filters, etc.)
        custom_query = node_config.get("custom_query", "")

        self._log_task(
            "config",
            f"Starting extraction: {schema_name}.{table_name} → {target_table} "
            f"(batch_size={batch_size}, cursor_column={cursor_column})",
            flush=True,
        )

        # ─── Resolve source connector ────────────────────────────────────
        source_config, connector_type = self._resolve_source(connection_id)
        connector = build_connector(connector_type)
        self._log_task("connect", f"Resolved source connector: type={connector_type}")

        # ─── Build extraction query from connector ────────────────────────
        extraction_config = connector.build_extraction_config(node_config)
        query = custom_query or extraction_config.get("custom_query", "")
        if not query:
            qualified = f"{schema_name}.{table_name}" if schema_name else table_name
            query = f"SELECT * FROM {qualified}"

        # ─── Ensure stage exists ──────────────────────────────────────────
        self._ensure_stage(stage_name)
        self._log_task("stage_setup", f"Stage ready: @{stage_name}", flush=True)

        # ─── Try fast-path: extract_to_parquet ────────────────────────────
        fast_path_result = await self._try_fast_path(
            connector=connector,
            source_config=source_config,
            query=query,
            stage_name=stage_name,
            target_table=target_table,
            file_format=file_format,
            batch_size=batch_size,
        )
        if fast_path_result is not None:
            return fast_path_result

        # ─── Fallback: cursor-based batch extraction ──────────────────────
        return await self._execute_batch_extraction(
            connector=connector,
            source_config=source_config,
            schema_name=schema_name,
            table_name=table_name,
            batch_size=batch_size,
            cursor_column=cursor_column,
            stage_name=stage_name,
            target_table=target_table,
            file_format=file_format,
            max_retries=max_retries,
            query=query,
        )

    # ─── Fast Path: ConnectorX extract_to_parquet ─────────────────────────────

    async def _try_fast_path(
        self,
        connector: BaseConnector,
        source_config: dict,
        query: str,
        stage_name: str,
        target_table: str,
        file_format: str,
        batch_size: int,
    ) -> Optional[dict[str, Any]]:
        """
        Try the fast-path extraction via connector.extract_to_parquet().

        Returns result dict on success, None if fast-path is not available.
        ConnectorX (Postgres, Snowflake) reads directly into Arrow columnar memory
        using the binary wire protocol — no Python objects, no tuple/dict conversion.
        """
        # Check if connector supports direct extraction
        capabilities = connector.get_capabilities()
        if not capabilities.batch_extraction:
            self._log_task("fast_path", "Connector does not support fast-path extraction, using cursor fallback")
            return None

        pipeline_id = str(self.transfer_run.runner_id)[:8]
        output_path = os.path.join("/tmp/dataagentx_batches", f"extract_{pipeline_id}.parquet")

        self._log_task("fast_path", f"Attempting ConnectorX fast-path extraction...", flush=True)
        start = time.perf_counter()

        try:
            # Run extract_to_parquet in thread pool to avoid blocking the event loop
            loop = asyncio.get_event_loop()
            extract_result = await loop.run_in_executor(
                self._stage_pool,
                lambda: connector.extract_to_parquet(
                    config=source_config,
                    query=query,
                    output_path=output_path,
                    row_group_size=batch_size,
                ),
            )

            duration_ms = int((time.perf_counter() - start) * 1000)
            row_count = extract_result.row_count
            size_bytes = extract_result.size_bytes

            self._log_task(
                "fast_path",
                f"ConnectorX extraction complete: {row_count:,} rows, "
                f"{size_bytes:,} bytes in {duration_ms}ms",
                flush=True,
                row_count=row_count,
                size_bytes=size_bytes,
                duration_ms=duration_ms,
            )

            if row_count == 0:
                self._log_task("fast_path", "No rows extracted — skipping load", status="warning", flush=True)
                self.file_writer.cleanup_file(output_path)
                return {
                    "status": "success",
                    "rows_extracted": 0,
                    "estimated_total_rows": 0,
                    "batches_completed": 0,
                    "batches_failed": 0,
                    "target_table": target_table,
                    "stage_name": stage_name,
                    "bytes_staged": 0,
                    "fast_path": True,
                    "duration_ms": duration_ms,
                }

            # Stage the single parquet file
            self._log_task("stage_file", f"Staging {size_bytes:,} bytes to @{stage_name}...")
            self.runtime.stage_file(local_path=output_path, stage_name=stage_name, overwrite=True)
            self.file_writer.cleanup_file(output_path)
            self._log_task("stage_file", "Staged successfully")

            # COPY INTO
            self._log_task("load_start", f"COPY INTO {target_table}...", flush=True)
            load_result = self.runtime.load_from_stage(
                stage_name=stage_name,
                target_table=target_table,
                file_format={"type": file_format.upper()},
                options={"on_error": "CONTINUE"},
            )
            self._log_task("load_complete", f"COPY INTO complete: {load_result}", status="success")

            # Cleanup
            try:
                self.runtime.cleanup_stage(stage_name)
            except Exception:
                pass

            self._flush_logs()
            total_duration = int((time.perf_counter() - start) * 1000)

            return {
                "status": "success",
                "rows_extracted": row_count,
                "estimated_total_rows": row_count,
                "batches_completed": 1,
                "batches_failed": 0,
                "target_table": target_table,
                "stage_name": stage_name,
                "bytes_staged": size_bytes,
                "fast_path": True,
                "duration_ms": total_duration,
            }

        except (NotImplementedError, Exception) as e:
            # Fast-path failed — fall through to cursor-based
            self._log_task(
                "fast_path",
                f"Fast-path unavailable or failed ({type(e).__name__}: {e}), using cursor fallback",
                status="warning",
            )
            self.file_writer.cleanup_file(output_path)
            return None

    # ─── Cursor-Based Batch Extraction (with overlapped staging) ──────────────

    async def _execute_batch_extraction(
        self,
        connector: BaseConnector,
        source_config: dict,
        schema_name: str,
        table_name: str,
        batch_size: int,
        cursor_column: Optional[str],
        stage_name: str,
        target_table: str,
        file_format: str,
        max_retries: int,
        query: str,
    ) -> dict[str, Any]:
        """Cursor-based extraction with overlapped fetch/stage I/O."""

        # ─── Get resume point ─────────────────────────────────────────────
        resume_batch, cursor_state = self.tracker.get_resume_point()
        if resume_batch > 0:
            self._log_task("resume", f"Resuming from batch {resume_batch}", flush=True)

        # ─── Estimate rows ────────────────────────────────────────────────
        estimated_rows = 0
        try:
            estimated_rows = connector.estimate_row_count(source_config, schema_name, table_name)
            self._log_task("estimate", f"Estimated {estimated_rows:,} rows")
        except Exception as e:
            self._log_task("estimate", f"Row count estimation unavailable: {e}", status="warning")

        # ─── Open cursor ──────────────────────────────────────────────────
        cursor_handle = self._open_cursor_with_retry(
            connector=connector,
            config=source_config,
            schema_name=schema_name,
            table_name=table_name,
            batch_size=batch_size,
            cursor_column=cursor_column,
            cursor_state=cursor_state,
            max_retries=max_retries,
            custom_query=query,
        )
        self._log_task("cursor_open", "Batch cursor opened", flush=True)

        # ─── Extraction loop with overlapped staging ──────────────────────
        batch_num = resume_batch
        total_rows_extracted = 0
        batches_failed = 0
        total_bytes_staged = 0
        pending_stage_future = None  # For overlapping stage with next fetch
        pending_stage_info = None    # (batch_num, file_path, file_info)

        loop = asyncio.get_event_loop()

        try:
            while True:
                # Fetch batch
                raw_rows, col_names, new_cursor_state = self._fetch_with_retry(
                    connector=connector,
                    cursor_handle=cursor_handle,
                    batch_size=batch_size,
                    batch_num=batch_num,
                    max_retries=max_retries,
                    config=source_config,
                    schema_name=schema_name,
                    table_name=table_name,
                    cursor_column=cursor_column,
                )

                # Wait for previous stage to complete before processing new batch
                if pending_stage_future is not None:
                    staged_ok = await loop.run_in_executor(None, pending_stage_future.result)
                    p_batch, p_path, p_info = pending_stage_info
                    self.file_writer.cleanup_file(p_path)
                    if staged_ok:
                        self.tracker.mark_batch(p_batch, "staged",
                                                cursor_state=new_cursor_state,
                                                file_name=p_info["file_name"],
                                                size_bytes=p_info["size_bytes"])
                        total_bytes_staged += p_info["size_bytes"]
                    else:
                        self.tracker.mark_batch(p_batch, "failed", error="staging failed")
                        batches_failed += 1
                    pending_stage_future = None
                    pending_stage_info = None

                if not raw_rows:
                    self._log_task(
                        "extract_done",
                        f"Extraction complete: {batch_num} batches, {total_rows_extracted:,} rows",
                        flush=True,
                    )
                    break

                row_count = len(raw_rows)
                total_rows_extracted += row_count

                # Track batch
                self.tracker.add_batch(batch_num, status="extracted", row_count=row_count, cursor_state=new_cursor_state)

                # Write Parquet file (zero-copy columnar transpose)
                try:
                    file_info = self.file_writer.write(
                        raw_rows=raw_rows,
                        column_names=col_names,
                        batch_num=batch_num,
                        pipeline_id=str(self.transfer_run.runner_id)[:8],
                    )
                except Exception as e:
                    logger.error("Batch %d write failed: %s", batch_num, e)
                    self.tracker.mark_batch(batch_num, "failed", error=str(e))
                    batches_failed += 1
                    batch_num += 1
                    continue

                # Stage file asynchronously (overlaps with next fetch)
                pending_stage_future = self._stage_pool.submit(
                    self._stage_with_retry,
                    file_path=file_info["path"],
                    stage_name=stage_name,
                    batch_num=batch_num,
                    max_retries=max_retries,
                )
                pending_stage_info = (batch_num, file_info["path"], file_info)

                # Periodic logging and DB flush (every DB_FLUSH_INTERVAL batches)
                if batch_num % DB_FLUSH_INTERVAL == 0:
                    self._log_task(
                        "progress",
                        f"Batch {batch_num}: {total_rows_extracted:,} rows extracted, "
                        f"{total_bytes_staged:,} bytes staged",
                        batch_num=batch_num,
                    )
                    self._flush_logs()
                    self._update_progress_metrics(estimated_rows, total_rows_extracted)

                batch_num += 1

        finally:
            # Wait for any pending stage operation
            if pending_stage_future is not None:
                try:
                    staged_ok = pending_stage_future.result(timeout=60)
                    p_batch, p_path, p_info = pending_stage_info
                    self.file_writer.cleanup_file(p_path)
                    if staged_ok:
                        self.tracker.mark_batch(p_batch, "staged",
                                                file_name=p_info["file_name"],
                                                size_bytes=p_info["size_bytes"])
                        total_bytes_staged += p_info["size_bytes"]
                    else:
                        self.tracker.mark_batch(p_batch, "failed", error="staging failed")
                        batches_failed += 1
                except Exception:
                    batches_failed += 1

            # Close cursor
            try:
                connector.close_batch_cursor(cursor_handle)
            except Exception as e:
                logger.warning("Error closing cursor: %s", e)

        # ─── COPY INTO ────────────────────────────────────────────────────
        if total_rows_extracted > 0:
            self._log_task(
                "load_start",
                f"Loading {total_rows_extracted:,} rows into {target_table}...",
                flush=True,
            )
            try:
                load_result = self.runtime.load_from_stage(
                    stage_name=stage_name,
                    target_table=target_table,
                    file_format={"type": file_format.upper() if isinstance(file_format, str) else file_format.get("type", "PARQUET")},
                    options={"on_error": "CONTINUE"},
                )
                self.tracker.mark_all_staged_as_loaded()
                self._log_task("load_complete", f"COPY INTO complete: {load_result}", status="success")
            except Exception as e:
                self._log_task("load_failed", f"COPY INTO FAILED: {e}", status="error", flush=True)
                raise

            # Cleanup stage
            try:
                self.runtime.cleanup_stage(stage_name)
            except Exception as e:
                logger.warning("Stage cleanup failed: %s", e)

        # ─── Final result ─────────────────────────────────────────────────
        self._flush_logs()
        self._update_progress_metrics(estimated_rows, total_rows_extracted)

        progress = self.tracker.get_progress()
        return {
            "status": "success" if batches_failed == 0 else "partial",
            "rows_extracted": total_rows_extracted,
            "estimated_total_rows": estimated_rows,
            "batches_completed": progress["completed"],
            "batches_failed": batches_failed,
            "target_table": target_table,
            "stage_name": stage_name,
            "bytes_staged": total_bytes_staged,
            "fast_path": False,
        }

    # ─── Private Helpers ──────────────────────────────────────────────────────

    def _ensure_stage(self, stage_name: str) -> None:
        """Create the internal stage if it doesn't exist."""
        try:
            self.runtime.ensure_staging_area(stage_name)
        except Exception as e:
            logger.warning("Could not ensure stage %s: %s", stage_name, e)

    def _open_cursor_with_retry(
        self,
        connector: BaseConnector,
        config: dict,
        schema_name: str,
        table_name: str,
        batch_size: int,
        cursor_column: Optional[str],
        cursor_state: Optional[dict],
        max_retries: int,
        custom_query: Optional[str] = None,
    ) -> Any:
        """Open batch cursor with retry on transient failures."""
        last_error: Optional[Exception] = None

        for attempt in range(max_retries):
            try:
                return connector.open_batch_cursor(
                    config=config,
                    schema_name=schema_name,
                    table_name=table_name,
                    batch_size=batch_size,
                    cursor_column=cursor_column,
                    cursor_state=cursor_state,
                    custom_query=custom_query,
                )
            except Exception as e:
                last_error = e
                delay = DEFAULT_RETRY_BASE_DELAY * (2 ** attempt)
                logger.warning(
                    "open_batch_cursor attempt %d/%d failed: %s. Retrying in %.1fs",
                    attempt + 1, max_retries, e, delay,
                )
                time.sleep(delay)

        raise RuntimeError(
            f"Failed to open batch cursor after {max_retries} attempts: {last_error}"
        )

    def _fetch_with_retry(
        self,
        connector: BaseConnector,
        cursor_handle: Any,
        batch_size: int,
        batch_num: int,
        max_retries: int,
        config: dict,
        schema_name: str,
        table_name: str,
        cursor_column: Optional[str],
    ) -> tuple[list[tuple], list[str], Optional[dict]]:
        """
        Fetch a batch with retry. Returns (raw_rows, column_names, cursor_state).
        On connection failure, reconnects from last known cursor_state.
        """
        last_error: Optional[Exception] = None

        for attempt in range(max_retries):
            try:
                raw_rows, col_names, cursor_state = connector.fetch_batch(cursor_handle, batch_size)
                return raw_rows, col_names, cursor_state
            except Exception as e:
                last_error = e
                delay = DEFAULT_RETRY_BASE_DELAY * (2 ** attempt)
                logger.warning(
                    "fetch_batch %d attempt %d/%d failed: %s. Retrying in %.1fs",
                    batch_num, attempt + 1, max_retries, e, delay,
                )
                time.sleep(delay)

                # Try to reconnect cursor
                if attempt < max_retries - 1:
                    try:
                        connector.close_batch_cursor(cursor_handle)
                    except Exception:
                        pass
                    _, resume_cursor = self.tracker.get_resume_point()
                    try:
                        cursor_handle = connector.open_batch_cursor(
                            config=config,
                            schema_name=schema_name,
                            table_name=table_name,
                            batch_size=batch_size,
                            cursor_column=cursor_column,
                            cursor_state=resume_cursor,
                        )
                    except Exception as reconnect_err:
                        logger.error("Reconnection failed: %s", reconnect_err)

        logger.error("fetch_batch %d failed after %d retries: %s", batch_num, max_retries, last_error)
        return [], [], None

    def _stage_with_retry(
        self,
        file_path: str,
        stage_name: str,
        batch_num: int,
        max_retries: int,
    ) -> bool:
        """Stage a file with retry. Returns True on success. Thread-safe."""
        for attempt in range(max_retries):
            try:
                self.runtime.stage_file(
                    local_path=file_path,
                    stage_name=stage_name,
                    overwrite=True,
                )
                return True
            except Exception as e:
                delay = DEFAULT_RETRY_BASE_DELAY * (2 ** attempt)
                logger.warning(
                    "stage_file batch %d attempt %d/%d failed: %s. Retrying in %.1fs",
                    batch_num, attempt + 1, max_retries, e, delay,
                )
                time.sleep(delay)
        return False

    def _update_progress_metrics(self, estimated_rows: int, rows_extracted: int) -> None:
        """Update TransferRun.metrics with current progress."""
        progress = self.tracker.get_progress()
        metrics = dict(self.transfer_run.metrics or {})
        metrics["extraction_progress"] = {
            **progress,
            "estimated_total_rows": estimated_rows,
            "rows_extracted": rows_extracted,
        }
        self.transfer_run.metrics = metrics
        flag_modified(self.transfer_run, "metrics")
        self.db.flush()

    def _resolve_source(self, connection_id: UUID) -> tuple[dict, str]:
        """Resolve source auth_config and connector_type from connection/data_source."""
        try:
            from app.models.data import Connection
            record = (
                self.db.query(Connection)
                .filter(
                    Connection.id == connection_id,
                    Connection.workspace_id == self.workspace_id,
                    Connection.deleted_at.is_(None),
                )
                .first()
            )
            if record:
                return record.auth_config, record.connector_type
        except (ImportError, AttributeError):
            pass

        try:
            from app.models.data import DataSource
            record = (
                self.db.query(DataSource)
                .filter(
                    DataSource.id == connection_id,
                    DataSource.workspace_id == self.workspace_id,
                    DataSource.deleted_at.is_(None),
                )
                .first()
            )
            if record:
                connector_type = record.connector_slug or "postgres"
                return record.auth_config, connector_type
        except (ImportError, AttributeError):
            pass

        raise ValueError(
            f"Connection/DataSource {connection_id} not found in workspace {self.workspace_id}"
        )
