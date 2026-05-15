"""
PipelineExtractionWorkflow — Temporal workflow for full ELT pipeline execution.

Handles the complete pipeline lifecycle as a durable workflow:
1. For each source node: extract → stage → load (batch activities)
2. For each SQL node: execute SQL on runtime
3. Update TransferRun status on completion

The workflow receives all config upfront (resolved by the API layer)
and orchestrates activities dynamically based on the pipeline structure.

Key features:
- Fire-and-forget from the API (returns immediately)
- Real-time log streaming via workflow queries
- Per-activity retry with exponential backoff
- Cancellation via workflow signals
- Full visibility in Temporal UI
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    pass  # No dataclass imports needed - activity results are dicts


@workflow.defn(name="PipelineExtractionWorkflow")
class PipelineExtractionWorkflow:
    """Durable workflow for full ELT pipeline execution."""

    def __init__(self) -> None:
        self._logs: list[dict[str, Any]] = []
        self._progress: dict[str, Any] = {}
        self._cancelled: bool = False

    # ─── Queries (frontend polls these for real-time state) ───────────────

    @workflow.query
    def get_logs(self) -> list[dict[str, Any]]:
        """Return all log entries accumulated during execution."""
        return self._logs

    @workflow.query
    def get_progress(self) -> dict[str, Any]:
        """Return current progress metrics."""
        return self._progress

    # ─── Signals ──────────────────────────────────────────────────────────

    @workflow.signal
    def cancel_extraction(self) -> None:
        """Signal the workflow to stop after the current activity."""
        self._cancelled = True
        self._log("cancel", "Cancellation requested")

    # ─── Main Workflow Logic ──────────────────────────────────────────────

    @workflow.run
    async def run(self, params: dict[str, Any]) -> dict[str, Any]:
        """
        Execute the full ELT pipeline.

        params contains:
            pipeline_id, workspace_id, transfer_run_id,
            runtime_type, runtime_config,
            source_nodes: [{node_id, connection_id, connector_type, source_config,
                           schema_name, table_name, target_table, batch_size, ...}],
            sql_nodes: [{node_id, code}],
            sorted_node_ids: [node_id, ...]
        """
        pipeline_id = params["pipeline_id"]
        transfer_run_id = params["transfer_run_id"]
        runtime_type = params["runtime_type"]
        runtime_config = params["runtime_config"]
        source_nodes = params.get("source_nodes", [])
        sql_nodes = params.get("sql_nodes", [])

        self._log(
            "start",
            f"Pipeline {pipeline_id[:8]} execution started: "
            f"{len(source_nodes)} source nodes, {len(sql_nodes)} SQL nodes",
        )

        node_results: dict[str, Any] = {}
        has_failure = False

        # ─── Execute source nodes (extract → stage → load) ───────────────
        for source_cfg in source_nodes:
            if self._cancelled:
                break

            node_id = source_cfg["node_id"]
            table_name = source_cfg["table_name"]
            target_table = source_cfg["target_table"]
            stage_name = source_cfg["stage_name"]

            self._log(
                "source_start",
                f"[{node_id[:8]}] Starting extraction: "
                f"{source_cfg['schema_name']}.{table_name} → {target_table}",
            )

            try:
                result = await self._execute_source_node(
                    source_cfg, runtime_type, runtime_config, pipeline_id
                )
                node_results[node_id] = result
                self._log(
                    "source_complete",
                    f"[{node_id[:8]}] Extraction complete: "
                    f"{result.get('rows_extracted', 0):,} rows",
                )
            except Exception as e:
                has_failure = True
                node_results[node_id] = {"status": "failed", "error": str(e)}
                self._log("source_failed", f"[{node_id[:8]}] Failed: {e}", level="error")
                break  # Stop pipeline on source failure

        # ─── Execute SQL nodes ────────────────────────────────────────────
        if not has_failure and not self._cancelled:
            for sql_cfg in sql_nodes:
                if self._cancelled:
                    break

                node_id = sql_cfg["node_id"]
                self._log("sql_start", f"[{node_id[:8]}] Executing SQL node...")

                try:
                    result = await workflow.execute_activity(
                        "execute_sql_node",
                        {
                            "node_id": node_id,
                            "code": sql_cfg["code"],
                            "runtime_type": runtime_type,
                            "runtime_config": runtime_config,
                        },
                        start_to_close_timeout=timedelta(minutes=30),
                        retry_policy=RetryPolicy(maximum_attempts=2),
                    )
                    node_results[node_id] = result
                    self._log("sql_complete", f"[{node_id[:8]}] SQL execution complete")
                except Exception as e:
                    has_failure = True
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    self._log("sql_failed", f"[{node_id[:8]}] SQL failed: {e}", level="error")
                    break

        # ─── Update TransferRun status ────────────────────────────────────
        final_status = "cancelled" if self._cancelled else ("failed" if has_failure else "success")

        await workflow.execute_activity(
            "update_transfer_run",
            {
                "transfer_run_id": transfer_run_id,
                "status": final_status,
                "node_results": node_results,
                "logs": self._logs,
            },
            start_to_close_timeout=timedelta(seconds=30),
            retry_policy=RetryPolicy(maximum_attempts=3),
        )

        self._log("complete", f"Pipeline execution {final_status}")

        return {
            "status": final_status,
            "node_results": node_results,
            "transfer_run_id": transfer_run_id,
        }

    # ─── Source Node Execution (multi-batch) ──────────────────────────────

    async def _execute_source_node(
        self,
        source_cfg: dict[str, Any],
        runtime_type: str,
        runtime_config: dict[str, Any],
        pipeline_id: str,
    ) -> dict[str, Any]:
        """Execute a single source node: ensure stage → extract batches → load → cleanup."""

        stage_name = source_cfg["stage_name"]
        target_table = source_cfg["target_table"]

        # 1. Ensure stage
        await workflow.execute_activity(
            "ensure_stage",
            {
                "stage_name": stage_name,
                "runtime_type": runtime_type,
                "runtime_config": runtime_config,
            },
            start_to_close_timeout=timedelta(seconds=60),
            retry_policy=RetryPolicy(maximum_attempts=3),
        )
        self._log("stage_setup", f"Stage @{stage_name} ready")

        # 2. Estimate row count
        estimate_result = await workflow.execute_activity(
            "estimate_row_count",
            {
                "source_config": source_cfg["source_config"],
                "connector_type": source_cfg["connector_type"],
                "schema_name": source_cfg["schema_name"],
                "table_name": source_cfg["table_name"],
            },
            start_to_close_timeout=timedelta(seconds=30),
            retry_policy=RetryPolicy(maximum_attempts=2),
        )
        estimated_rows = estimate_result.get("estimated_rows", 0)
        self._log("estimate", f"Estimated {estimated_rows:,} rows in source table")
        if estimated_rows > 0:
            estimated_batches = (estimated_rows // source_cfg["batch_size"]) + 1
            self._log("estimate", f"Expected ~{estimated_batches} batches (batch_size={source_cfg['batch_size']:,})")
        self._progress["estimated_rows"] = estimated_rows

        # 3. Extract in batches
        batch_num = 0
        total_rows = 0
        total_bytes = 0
        cursor_state = None

        while not self._cancelled:
            batch_result: BatchResult = await workflow.execute_activity(
                "extract_and_stage_batch",
                {
                    "source_config": source_cfg["source_config"],
                    "connector_type": source_cfg["connector_type"],
                    "schema_name": source_cfg["schema_name"],
                    "table_name": source_cfg["table_name"],
                    "batch_size": source_cfg["batch_size"],
                    "cursor_column": source_cfg.get("cursor_column"),
                    "cursor_state": cursor_state,
                    "batch_num": batch_num,
                    "pipeline_id": pipeline_id[:8],
                    "stage_name": stage_name,
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                },
                start_to_close_timeout=timedelta(minutes=10),
                heartbeat_timeout=timedelta(seconds=120),
                retry_policy=RetryPolicy(
                    maximum_attempts=source_cfg.get("max_retries", 3),
                    initial_interval=timedelta(seconds=2),
                    backoff_coefficient=2.0,
                    maximum_interval=timedelta(seconds=30),
                ),
            )

            if batch_result.get("is_empty"):
                self._log(
                    "extract_done",
                    f"Extraction complete: {batch_num} batches, {total_rows:,} rows",
                )
                break

            total_rows += batch_result.get("row_count", 0)
            total_bytes += batch_result.get("size_bytes", 0)
            cursor_state = batch_result.get("cursor_state")

            self._log(
                "batch_staged",
                f"Batch {batch_num}: {batch_result.get('row_count', 0):,} rows → "
                f"@{stage_name}/{batch_result.get('file_name', '')} ({batch_result.get('size_bytes', 0):,} bytes)",
            )

            self._progress.update({
                "batch_num": batch_num,
                "total_rows": total_rows,
                "total_bytes": total_bytes,
            })

            batch_num += 1

        # 4. Load from stage to target
        if total_rows > 0 and not self._cancelled:
            self._log("load_start", f"COPY INTO {target_table} ({total_rows:,} rows)...")

            load_result = await workflow.execute_activity(
                "load_to_target",
                {
                    "stage_name": stage_name,
                    "target_table": target_table,
                    "file_format": source_cfg.get("file_format", "parquet"),
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                    "total_rows": total_rows,
                    "column_mappings": source_cfg.get("column_mappings", []),
                },
                start_to_close_timeout=timedelta(minutes=30),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )

            load_status = load_result.get("status", "unknown")
            rows_loaded = load_result.get("rows_loaded", 0)

            if load_status == "failed":
                error_msg = load_result.get("error", "Unknown load error")
                self._log(
                    "load_failed",
                    f"COPY INTO {target_table} FAILED: {error_msg}",
                    level="error",
                )
                raise RuntimeError(f"COPY INTO failed: {error_msg}")
            elif load_status == "partial":
                error_msg = load_result.get("error", "")
                self._log(
                    "load_partial",
                    f"COPY INTO {target_table} partially loaded: "
                    f"{rows_loaded:,} of {total_rows:,} rows. {error_msg}",
                    level="warning",
                )
                raise RuntimeError(
                    f"COPY INTO partial failure: only {rows_loaded} of {total_rows} rows loaded. {error_msg}"
                )
            else:
                self._log(
                    "load_complete",
                    f"COPY INTO {target_table} complete: {rows_loaded:,} rows loaded",
                )

            # 5. Cleanup stage
            await workflow.execute_activity(
                "cleanup_stage",
                {
                    "stage_name": stage_name,
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                },
                start_to_close_timeout=timedelta(seconds=60),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )
            self._log("stage_cleanup", f"Stage @{stage_name} cleaned up")

        return {
            "status": "success",
            "rows_extracted": total_rows,
            "batches_completed": batch_num,
            "bytes_staged": total_bytes,
            "target_table": target_table,
        }

    # ─── Internal Helpers ─────────────────────────────────────────────────

    def _log(self, stage: str, message: str, level: str = "info") -> None:
        """Append a log entry (queryable by the frontend via workflow query)."""
        self._logs.append({
            "stage": stage,
            "message": message,
            "level": level,
            "tag": level.upper(),
            "state": stage,
            "timestamp": workflow.now().isoformat(),
        })
        workflow.logger.info("[%s] %s", stage, message)
