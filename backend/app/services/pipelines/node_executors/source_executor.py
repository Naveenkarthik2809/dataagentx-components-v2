"""
SourceNodeExecutor — executes source-table pipeline nodes via batch extraction.

Orchestrates the full extraction flow:
1. Connect to source via connector (Postgres, MySQL, etc.)
2. Extract data in batches using server-side cursors
3. Write each batch to a local Parquet file
4. Upload (stage) each file to the runtime (Snowflake internal stage)
5. Delete local file immediately after staging
6. After all batches: execute COPY INTO to load staged data into target table
7. Cleanup stage

Supports:
- Resume from failure (via BatchTracker reading TransferRun.tasks)
- Per-batch retry with exponential backoff
- Memory-efficient streaming (only one batch in memory/disk at a time)
- Any source connector that implements batch extraction methods
"""

from __future__ import annotations

import logging
import time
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
DEFAULT_BATCH_SIZE = 1_000_000
DEFAULT_MAX_RETRIES = 3
DEFAULT_RETRY_BASE_DELAY = 2.0  # seconds
DEFAULT_STAGE_NAME_TEMPLATE = "pipeline_{pipeline_id}_extract"


class SourceNodeExecutor:
    """Executes a source-table pipeline node via batch extraction."""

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

    def _log_task(self, stage: str, message: str, status: str = "info", **extra) -> None:
        """Persist a log entry to transfer_run.metrics['logs'] for streaming to the frontend."""
        entry = {
            "stage": stage,
            "message": message,
            "status": status,
            "tag": status.upper(),
            "state": stage,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        # Store extra data but avoid polluting with large objects
        for k, v in extra.items():
            entry[k] = v

        metrics = dict(self.transfer_run.metrics or {})
        logs = list(metrics.get("logs", []))
        logs.append(entry)
        metrics["logs"] = logs
        self.transfer_run.metrics = metrics
        flag_modified(self.transfer_run, "metrics")
        self.db.flush()
        logger.info("[%s] %s", stage, message)

    async def execute(self, node_config: dict[str, Any]) -> dict[str, Any]:
        """
        Execute the source node extraction flow.

        Args:
            node_config: Configuration from PipelineComponent.config:
                {
                    "connection_id": "uuid",
                    "schema_name": "public",
                    "table_name": "customers",
                    "batch_size": 250000,
                    "pagination_strategy": "keyset",
                    "cursor_column": "id",
                    "stage_name": "pipeline_stage",
                    "target_table": "RAW_LANDING.customers",
                    "file_format": "parquet",
                    "max_retries": 3
                }

        Returns:
            dict with: status, rows_extracted, batches_completed, batches_failed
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

        self._log_task(
            "config",
            f"Starting extraction: {schema_name}.{table_name} → {target_table} "
            f"(batch_size={batch_size}, cursor_column={cursor_column})",
        )

        # ─── Resolve source connector ────────────────────────────────────
        source_config, connector_type = self._resolve_source(connection_id)
        connector = build_connector(connector_type)
        self._log_task(
            "connect",
            f"Resolved source connector: type={connector_type}, connection_id={connection_id}",
        )

        # ─── Ensure stage exists ──────────────────────────────────────────
        self._ensure_stage(stage_name)
        self._log_task("stage_setup", f"Ensured runtime stage exists: @{stage_name}")

        # ─── Get resume point ─────────────────────────────────────────────
        resume_batch, cursor_state = self.tracker.get_resume_point()
        if resume_batch > 0:
            self._log_task(
                "resume",
                f"Resuming extraction from batch {resume_batch} (cursor_state={cursor_state})",
            )

        # ─── Estimate total rows for progress ─────────────────────────────
        try:
            estimated_rows = connector.estimate_row_count(
                source_config, schema_name, table_name
            )
            self._log_task(
                "estimate",
                f"Estimated {estimated_rows:,} rows in {schema_name}.{table_name}",
                row_estimate=estimated_rows,
            )
        except (NotImplementedError, Exception) as e:
            estimated_rows = 0
            self._log_task("estimate", f"Could not estimate row count: {e}", status="warning")

        # ─── Open batch cursor ────────────────────────────────────────────
        self._log_task("cursor_open", f"Opening batch cursor on {schema_name}.{table_name}...")
        cursor_handle = self._open_cursor_with_retry(
            connector=connector,
            config=source_config,
            schema_name=schema_name,
            table_name=table_name,
            batch_size=batch_size,
            cursor_column=cursor_column,
            cursor_state=cursor_state,
            max_retries=max_retries,
        )
        self._log_task("cursor_open", "Batch cursor opened successfully")

        # ─── Extraction loop ─────────────────────────────────────────────
        batch_num = resume_batch
        total_rows_extracted = 0
        batches_failed = 0
        total_bytes_staged = 0

        try:
            while True:
                # Fetch batch with retry
                rows, new_cursor_state = self._fetch_with_retry(
                    connector=connector,
                    cursor_handle=cursor_handle,
                    batch_size=batch_size,
                    batch_num=batch_num,
                    max_retries=max_retries,
                    # For reconnection on failure:
                    config=source_config,
                    schema_name=schema_name,
                    table_name=table_name,
                    cursor_column=cursor_column,
                )

                if not rows:
                    self._log_task(
                        "extract_done",
                        f"Extraction complete. Total batches: {batch_num}, "
                        f"rows extracted: {total_rows_extracted:,}",
                        total_batches=batch_num,
                        total_rows=total_rows_extracted,
                    )
                    break

                row_count = len(rows)
                self._log_task(
                    "fetch",
                    f"Batch {batch_num}: fetched {row_count:,} rows from source",
                    batch_num=batch_num,
                    row_count=row_count,
                )

                # Track batch as started
                self.tracker.add_batch(
                    batch_num,
                    status="extracted",
                    row_count=row_count,
                    cursor_state=new_cursor_state,
                )

                # Write to local Parquet file
                try:
                    file_info = self.file_writer.write(
                        rows=rows,
                        batch_num=batch_num,
                        pipeline_id=str(self.transfer_run.runner_id)[:8],
                    )
                    self._log_task(
                        "write_file",
                        f"Batch {batch_num}: wrote {file_info['size_bytes']:,} bytes "
                        f"to {file_info['file_name']}",
                        batch_num=batch_num,
                        file_name=file_info["file_name"],
                        size_bytes=file_info["size_bytes"],
                    )
                except Exception as e:
                    self._log_task(
                        "write_file",
                        f"Batch {batch_num}: FAILED to write file — {e}",
                        status="error",
                        batch_num=batch_num,
                    )
                    self.tracker.mark_batch(batch_num, "failed", error=str(e))
                    batches_failed += 1
                    batch_num += 1
                    continue

                # Stage file to runtime with retry
                staged = self._stage_with_retry(
                    file_path=file_info["path"],
                    stage_name=stage_name,
                    batch_num=batch_num,
                    max_retries=max_retries,
                )

                # Cleanup local file immediately
                self.file_writer.cleanup_file(file_info["path"])

                if staged:
                    self.tracker.mark_batch(
                        batch_num,
                        "staged",
                        cursor_state=new_cursor_state,
                        file_name=file_info["file_name"],
                        size_bytes=file_info["size_bytes"],
                    )
                    total_rows_extracted += row_count
                    total_bytes_staged += file_info["size_bytes"]
                    self._log_task(
                        "stage_file",
                        f"Batch {batch_num}: staged to @{stage_name}/{file_info['file_name']} "
                        f"({file_info['size_bytes']:,} bytes)",
                        batch_num=batch_num,
                        stage_name=stage_name,
                    )
                else:
                    self.tracker.mark_batch(batch_num, "failed", error="staging failed after retries")
                    batches_failed += 1
                    self._log_task(
                        "stage_file",
                        f"Batch {batch_num}: FAILED to stage after {max_retries} retries",
                        status="error",
                        batch_num=batch_num,
                    )

                batch_num += 1

                # Update progress metrics on TransferRun periodically
                if batch_num % 5 == 0:
                    self._update_progress_metrics(estimated_rows, total_rows_extracted)

        finally:
            # Always close the cursor
            try:
                connector.close_batch_cursor(cursor_handle)
                self._log_task("cursor_close", "Batch cursor closed")
            except Exception as e:
                logger.warning("Error closing batch cursor: %s", e)

        # ─── Load from stage to target table ──────────────────────────────
        if total_rows_extracted > 0:
            self._log_task(
                "load_start",
                f"Loading {total_rows_extracted:,} rows ({total_bytes_staged:,} bytes) "
                f"from @{stage_name} into {target_table}...",
                rows=total_rows_extracted,
                bytes_staged=total_bytes_staged,
                target_table=target_table,
            )
            try:
                load_result = self.runtime.load_from_stage(
                    stage_name=stage_name,
                    target_table=target_table,
                    file_format={"type": file_format.upper() if isinstance(file_format, str) else file_format.get("type", "PARQUET")},
                    options={"on_error": "CONTINUE"},
                )
                self.tracker.mark_all_staged_as_loaded()
                self._log_task(
                    "load_complete",
                    f"COPY INTO {target_table} complete: {load_result}",
                    status="success",
                    load_result=str(load_result),
                )
            except Exception as e:
                self._log_task(
                    "load_failed",
                    f"COPY INTO {target_table} FAILED: {e}",
                    status="error",
                )
                raise

            # Cleanup stage
            try:
                self.runtime.cleanup_stage(stage_name)
                self._log_task("stage_cleanup", f"Stage @{stage_name} cleaned up")
            except Exception as e:
                self._log_task(
                    "stage_cleanup",
                    f"Stage cleanup failed (non-fatal): {e}",
                    status="warning",
                )
        else:
            self._log_task(
                "load_skip",
                "No rows extracted — skipping COPY INTO",
                status="warning",
            )

        # ─── Final result ─────────────────────────────────────────────────
        progress = self.tracker.get_progress()
        result = {
            "status": "success" if batches_failed == 0 else "partial",
            "rows_extracted": total_rows_extracted,
            "estimated_total_rows": estimated_rows,
            "batches_completed": progress["completed"],
            "batches_failed": batches_failed,
            "target_table": target_table,
            "stage_name": stage_name,
            "bytes_staged": total_bytes_staged,
        }

        self._log_task(
            "complete",
            f"Source extraction finished: {total_rows_extracted:,} rows, "
            f"{progress['completed']} batches OK, {batches_failed} failed",
            status="success" if batches_failed == 0 else "warning",
            rows_extracted=total_rows_extracted,
            batches_completed=progress["completed"],
            batches_failed=batches_failed,
            target_table=target_table,
            bytes_staged=total_bytes_staged,
        )

        self._update_progress_metrics(estimated_rows, total_rows_extracted)
        return result

    # ─── Private Helpers ──────────────────────────────────────────────────────

    def _ensure_stage(self, stage_name: str) -> None:
        """Create the internal stage if it doesn't exist."""
        try:
            clean_name = stage_name.lstrip("@")
            self.runtime.execute_query(
                f"CREATE STAGE IF NOT EXISTS {clean_name} "
                f"FILE_FORMAT = (TYPE = 'PARQUET')"
            )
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
        # For reconnection:
        config: dict,
        schema_name: str,
        table_name: str,
        cursor_column: Optional[str],
    ) -> tuple[list[dict], Optional[dict]]:
        """
        Fetch a batch with retry. On connection failure, reconnects
        the cursor from the last known cursor_state.
        """
        last_error: Optional[Exception] = None

        for attempt in range(max_retries):
            try:
                return connector.fetch_batch(cursor_handle, batch_size)
            except Exception as e:
                last_error = e
                delay = DEFAULT_RETRY_BASE_DELAY * (2 ** attempt)
                logger.warning(
                    "fetch_batch %d attempt %d/%d failed: %s. Retrying in %.1fs",
                    batch_num, attempt + 1, max_retries, e, delay,
                )
                time.sleep(delay)

                # Try to reconnect cursor from last known state
                if attempt < max_retries - 1:
                    try:
                        connector.close_batch_cursor(cursor_handle)
                    except Exception:
                        pass

                    # Get cursor state from tracker
                    _, cursor_state = self.tracker.get_resume_point()
                    try:
                        cursor_handle = connector.open_batch_cursor(
                            config=config,
                            schema_name=schema_name,
                            table_name=table_name,
                            batch_size=batch_size,
                            cursor_column=cursor_column,
                            cursor_state=cursor_state,
                        )
                    except Exception as reconnect_err:
                        logger.error("Reconnection failed: %s", reconnect_err)

        # All retries exhausted — return empty to skip this batch
        logger.error(
            "fetch_batch %d failed after %d retries: %s",
            batch_num, max_retries, last_error,
        )
        return [], None

    def _stage_with_retry(
        self,
        file_path: str,
        stage_name: str,
        batch_num: int,
        max_retries: int,
    ) -> bool:
        """Stage a file with retry. Returns True on success."""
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

    def _update_progress_metrics(
        self, estimated_rows: int, rows_extracted: int
    ) -> None:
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
        """
        Resolve source auth_config and connector_type from the connection/data_source.

        Handles both model naming conventions (Connection or DataSource)
        depending on the schema version.

        Args:
            connection_id: UUID of the connection/data_source record.

        Returns:
            (auth_config, connector_type) tuple.

        Raises:
            ValueError: If the connection cannot be found.
        """
        # Try importing Connection first (newer schema), fall back to DataSource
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

        # Fall back to DataSource model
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
                # DataSource may reference a ConnectorCatalog for type info
                # The connector_type might be in sync_config or derived from catalog
                connector_type = getattr(record, "connector_type", None)
                if not connector_type:
                    # Try to get from the associated connector catalog
                    catalog_id = getattr(record, "connection_id", None)
                    if catalog_id:
                        try:
                            from app.models.data import ConnectorCatalog
                            catalog = self.db.query(ConnectorCatalog).filter(
                                ConnectorCatalog.id == catalog_id
                            ).first()
                            if catalog:
                                connector_type = catalog.slug
                        except (ImportError, AttributeError):
                            pass
                    if not connector_type:
                        connector_type = "postgres"  # safe default
                return record.auth_config, connector_type
        except (ImportError, AttributeError):
            pass

        raise ValueError(
            f"Connection/DataSource {connection_id} not found in workspace {self.workspace_id}"
        )
