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

import re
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
        pipeline_id      = params["pipeline_id"]
        transfer_run_id  = params["transfer_run_id"]
        runtime_type     = params["runtime_type"]
        runtime_config   = params["runtime_config"]
        is_dry_run       = params.get("is_dry_run", False)
        mode_label       = "DRY RUN" if is_dry_run else "RUN"

        # Prefer the topology-ordered execution_plan when available.
        # Fall back to legacy buckets so older in-flight workflows still complete.
        execution_plan: list[dict[str, Any]] = params.get("execution_plan", [])

        if execution_plan:
            # Count by type for the start log
            _type_counts: dict[str, int] = {}
            for _s in execution_plan:
                _type_counts[_s["step_type"]] = _type_counts.get(_s["step_type"], 0) + 1
            self._log(
                "start",
                f"Pipeline {mode_label} started: "
                + ", ".join(f"{v} {k}" for k, v in _type_counts.items()),
            )
        else:
            # Legacy path: reconstruct from separate buckets
            source_nodes          = params.get("source_nodes", [])
            sql_nodes             = params.get("sql_nodes", [])
            mapping_nodes         = params.get("mapping_nodes", [])
            post_mapping_sql_nodes = params.get("post_mapping_sql_nodes", [])
            execution_plan = (
                [{"step_type": "source", **c} for c in source_nodes]
                + [{"step_type": "sql",    **c} for c in sql_nodes]
                + [{"step_type": "mapping", **c} for c in mapping_nodes]
                + [{"step_type": "sql",    **c} for c in post_mapping_sql_nodes]
            )
            self._log(
                "start",
                f"Pipeline {mode_label} started: "
                f"{len(source_nodes)} source nodes, {len(sql_nodes)} SQL nodes, "
                f"{len(mapping_nodes)} mapping nodes"
                + (f", {len(post_mapping_sql_nodes)} post-mapping SQL" if post_mapping_sql_nodes else ""),
            )

        node_results: dict[str, Any] = {}
        has_failure = False

        # ─── Execute all steps in topological order ───────────────────────
        # execution_plan is fully ordered by the pipeline graph topology.
        # Each step has step_type: "source" | "sql" | "mapping"
        # Source steps are dispatched to _execute_source_node() which
        # internally runs ensure_stage → batch-loop → load_to_target.
        # SQL and mapping steps run as single Temporal activities.

        # Resolve stage_name lazily from source results for mapping nodes
        _stage_name: str = ""
        _source_node_ids: list[str] = [
            s["node_id"] for s in execution_plan if s.get("step_type") == "source"
        ]
        _sql_counters: dict[str, int] = {}  # per-type counter for unique activity_ids

        for step in execution_plan:
            if self._cancelled or has_failure:
                break

            step_type = step.get("step_type", "sql")
            node_id   = step["node_id"]

            # ── SOURCE ────────────────────────────────────────────────────
            if step_type == "source":
                source_cfg  = step
                table_name  = source_cfg["table_name"]
                target_table = source_cfg["target_table"]
                label        = self._node_label(source_cfg)
                self._log(
                    "source_start",
                    f"{label} — Extracting data from "
                    f"{source_cfg['schema_name']}.{table_name}...",
                    node_name=source_cfg.get("node_name"),
                    node_id=node_id,
                )
                try:
                    result = await self._execute_source_node(
                        source_cfg, runtime_type, runtime_config, pipeline_id
                    )
                    node_results[node_id] = result
                    if result.get("stage_name"):
                        _stage_name = result["stage_name"]
                    elif source_cfg.get("stage_name"):
                        _stage_name = _stage_name or source_cfg["stage_name"]
                    rows = result.get("rows_extracted", 0)
                    self._log(
                        "source_complete",
                        f"{label} — Extraction complete ({self._format_count(rows)} rows)",
                        node_name=source_cfg.get("node_name"),
                        node_id=node_id,
                    )
                except Exception as e:
                    has_failure = True
                    error_desc, full_error = self._format_error(str(e), source_cfg)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    self._log("source_failed", f"{label} — Failed: {error_desc}",
                              level="error", node_name=source_cfg.get("node_name"),
                              node_id=node_id, error=full_error)
                continue

            # ── PYTHON / SNOWPARK ─────────────────────────────────────────
            if step_type == "python_snowpark":
                py_cfg    = step
                node_name = py_cfg.get("node_name") or node_id
                _sql_counters["py"] = _sql_counters.get("py", -1) + 1
                activity_name = f"{node_name} [python] #{_sql_counters['py']}"

                self._log("sql_start", f'"{node_name}" — Executing Python/Snowpark...',
                          node_name=node_name, node_id=node_id)
                try:
                    result = await workflow.execute_activity(
                        "execute_python_snowpark",
                        {
                            "node_id":        node_id,
                            "node_name":      node_name,
                            "code":           py_cfg["code"],
                            "runtime_type":   runtime_type,
                            "runtime_config": runtime_config,
                            "source_table":   py_cfg.get("source_table", ""),
                            "target_table":   py_cfg.get("target_table", ""),
                            "write_mode":     py_cfg.get("write_mode", "overwrite"),
                        },
                        activity_id=activity_name,
                        start_to_close_timeout=timedelta(minutes=30),
                        retry_policy=RetryPolicy(maximum_attempts=2),
                    )
                    node_results[node_id] = result
                    rows = result.get("rows_written", 0)
                    if rows:
                        self._log("post_processing",
                                  f'"{node_name}" — {rows:,} rows written',
                                  node_name=node_name, node_id=node_id)
                    self._log("sql_complete", f'"{node_name}" — Completed successfully',
                              node_name=node_name, node_id=node_id)
                except Exception as e:
                    has_failure = True
                    error_desc, full_error = self._format_error(str(e), py_cfg)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    self._log("sql_failed", f'"{node_name}" — Failed: {error_desc}',
                              level="error", node_name=node_name, node_id=node_id, error=full_error)
                continue

            # ── SQL ───────────────────────────────────────────────────────
            if step_type == "sql":
                sql_cfg   = step
                node_name = sql_cfg.get("node_name") or node_id
                _sql_counters["sql"] = _sql_counters.get("sql", -1) + 1
                activity_name = f"{node_name} [sql] #{_sql_counters['sql']}"

                for bridge_step in sql_cfg.get("bridge_steps", []):
                    role = bridge_step.get("role", "")
                    name = bridge_step.get("name", "")
                    ref  = bridge_step.get("ref", "")
                    if role == "source":
                        self._log("bridge_read",      f"{name} — Reading from {ref}", node_name=name)
                    elif role == "transform":
                        self._log("bridge_transform",  f"{name} — Applying transform",  node_name=name)
                    elif role == "sink":
                        self._log("bridge_write",      f"{name} — Writing to {ref}",    node_name=name)

                self._log("sql_start", f'"{node_name}" — Executing SQL...',
                          node_name=node_name, node_id=node_id)
                try:
                    result = await workflow.execute_activity(
                        "execute_sql_node",
                        {
                            "node_id":         node_id,
                            "code":            sql_cfg["code"],
                            "runtime_type":    runtime_type,
                            "runtime_config":  runtime_config,
                            "target_table":    sql_cfg.get("target_table", ""),
                            "post_processing": sql_cfg.get("post_processing", {}),
                        },
                        activity_id=activity_name,   # node name shown in Temporal event history
                        start_to_close_timeout=timedelta(minutes=30),
                        retry_policy=RetryPolicy(maximum_attempts=2),
                    )
                    node_results[node_id] = result
                    var_results = result.get("variable_results", {})
                    if var_results:
                        var_summary = ", ".join(
                            f"{k}=[{len(v)} rows]" if isinstance(v, list)
                            else f"{k}={v.get('value', '?') if isinstance(v, dict) else v}"
                            for k, v in var_results.items()
                        )
                        self._log("post_processing",
                                  f'"{node_name}" — Variables: {var_summary}',
                                  node_name=node_name, node_id=node_id)
                    self._log("sql_complete", f'"{node_name}" — Completed successfully',
                              node_name=node_name, node_id=node_id)
                except Exception as e:
                    has_failure = True
                    error_desc, full_error = self._format_error(str(e), sql_cfg)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    self._log("sql_failed", f'"{node_name}" — Failed: {error_desc}',
                              level="error", node_name=node_name, node_id=node_id, error=full_error)
                continue

            # ── MAPPING ───────────────────────────────────────────────────
            if step_type == "mapping":
                mapping_cfg  = step
                target_table = mapping_cfg.get("target_table", "")
                column_mappings = mapping_cfg.get("column_mappings", [])
                label        = self._node_label(mapping_cfg)
                node_name    = mapping_cfg.get("node_name", node_id)

                if not target_table:
                    self._log("mapping_skipped", f"{label} — No target_table configured",
                              level="warning", node_name=node_name, node_id=node_id)
                    continue

                self._log("mapping_start", f'"{node_name}" — Loading data into {target_table}...',
                          node_name=node_name, node_id=node_id)

                # Check if this mapping has S3 Load upstream (stage info passed from pipeline_service)
                s3_stage_name = mapping_cfg.get("s3_stage_name", "")

                if s3_stage_name:
                    # ── S3 Load → Mapping: use load_to_target (same as Postgres flow) ──
                    # The S3 external stage is still a Snowflake stage, so we use the
                    # same load_to_target activity that handles column mappings via
                    # provider.load_from_stage(). The only difference is the stage path
                    # includes database.schema qualification.
                    s3_stage_db = mapping_cfg.get("s3_stage_database", "")
                    s3_stage_sch = mapping_cfg.get("s3_stage_schema", "PUBLIC")
                    s3_file_format = mapping_cfg.get("s3_file_format", "parquet")
                    s3_prefix = mapping_cfg.get("s3_prefix", "")

                    # Build fully qualified stage name (same format load_from_stage expects)
                    if s3_stage_db and s3_stage_sch:
                        fq_stage = f'"{s3_stage_db}"."{s3_stage_sch}"."{s3_stage_name}"'
                    elif s3_stage_sch:
                        fq_stage = f'"{s3_stage_sch}"."{s3_stage_name}"'
                    else:
                        fq_stage = s3_stage_name

                    if s3_prefix:
                        fq_stage = f"{fq_stage}/{s3_prefix}"

                    try:
                        result = await workflow.execute_activity(
                            "load_to_target",
                            {"stage_name": fq_stage, "target_table": target_table,
                             "file_format": s3_file_format, "runtime_type": runtime_type,
                             "runtime_config": runtime_config, "total_rows": 0,
                             "column_mappings": column_mappings},
                            activity_id=f"{node_name} — Load to Target",
                            start_to_close_timeout=timedelta(minutes=30),
                            retry_policy=RetryPolicy(maximum_attempts=2),
                        )
                        load_status = result.get("status", "unknown")
                        rows_loaded = result.get("rows_loaded", 0)
                        if load_status == "failed":
                            raise RuntimeError(result.get("error", "Load failed"))

                        node_results[node_id] = {"status": "success", "rows_loaded": rows_loaded}
                        self._log("mapping_complete",
                                  f'"{node_name}" — Completed successfully ({self._format_count(rows_loaded)} rows loaded)',
                                  node_name=node_name, node_id=node_id)
                    except Exception as e:
                        has_failure = True
                        error_msg = str(getattr(e, "cause", None) or getattr(e, "message", None) or e)
                        error_desc, full_error = self._format_error(error_msg, mapping_cfg)
                        node_results[node_id] = {"status": "failed", "error": error_msg}
                        self._log("mapping_failed", f'"{node_name}" — Failed: {error_desc}',
                                  level="error", node_name=node_name, node_id=node_id, error=full_error)
                    continue

                # Lazily resolve stage_name from source results
                if not _stage_name:
                    for src_nid in _source_node_ids:
                        _r = node_results.get(src_nid, {})
                        if _r.get("stage_name"):
                            _stage_name = _r["stage_name"]
                            break
                    if not _stage_name:
                        _stage_name = next(
                            (s["stage_name"] for s in execution_plan
                             if s.get("step_type") == "source" and s.get("stage_name")), ""
                        )

                try:
                    if not _stage_name:
                        # No stage: direct INSERT INTO ... SELECT
                        source_table = mapping_cfg.get("source_table", "")
                        if not source_table:
                            raise ValueError(f"No source_table for mapping node {node_id}")
                        await workflow.execute_activity(
                            "execute_sql_node",
                            {"node_id": f"{node_id}::create",
                             "code": f"CREATE TABLE IF NOT EXISTS {target_table} AS SELECT * FROM {source_table} WHERE 1=0;",
                             "runtime_type": runtime_type, "runtime_config": runtime_config},
                            start_to_close_timeout=timedelta(minutes=5),
                            retry_policy=RetryPolicy(maximum_attempts=1),
                        )
                        if column_mappings:
                            sel = ", ".join(m.get("sourceColumn", m.get("source_column", "*")) for m in column_mappings)
                            tgt = ", ".join(m.get("targetColumn", m.get("target_column", "")) for m in column_mappings)
                            ins_sql = f"INSERT INTO {target_table} ({tgt})\nSELECT {sel} FROM {source_table};"
                        else:
                            ins_sql = f"INSERT INTO {target_table}\nSELECT * FROM {source_table};"
                        result = await workflow.execute_activity(
                            "execute_sql_node",
                            {"node_id": node_id, "code": ins_sql,
                             "runtime_type": runtime_type, "runtime_config": runtime_config},
                            start_to_close_timeout=timedelta(minutes=30),
                            retry_policy=RetryPolicy(maximum_attempts=2),
                        )
                        rows_loaded = result.get("rows_loaded", 0) if isinstance(result, dict) else 0
                    else:
                        # Stage available: COPY INTO via load_to_target activity
                        src_rows = node_results.get(_source_node_ids[0] if _source_node_ids else "", {}).get("rows_extracted", 0)
                        result = await workflow.execute_activity(
                            "load_to_target",
                            {"stage_name": _stage_name, "target_table": target_table,
                             "file_format": "parquet", "runtime_type": runtime_type,
                             "runtime_config": runtime_config, "total_rows": src_rows,
                             "column_mappings": column_mappings},
                            activity_id=f"{node_name} — Load to Target",
                            start_to_close_timeout=timedelta(minutes=30),
                            retry_policy=RetryPolicy(maximum_attempts=2),
                        )
                        load_status = result.get("status", "unknown")
                        rows_loaded = result.get("rows_loaded", 0)
                        if load_status == "failed":
                            raise RuntimeError(result.get("error", "Load failed"))

                    node_results[node_id] = {"status": "success", "rows_loaded": rows_loaded}
                    self._log("mapping_complete",
                              f'"{node_name}" — Completed successfully ({self._format_count(rows_loaded)} rows loaded)',
                              node_name=node_name, node_id=node_id)
                except Exception as e:
                    has_failure = True
                    error_msg = str(getattr(e, "cause", None) or getattr(e, "message", None) or e)
                    error_desc, full_error = self._format_error(error_msg, mapping_cfg)
                    node_results[node_id] = {"status": "failed", "error": error_msg}
                    self._log("mapping_failed", f'"{node_name}" — Failed: {error_desc}',
                              level="error", node_name=node_name, node_id=node_id, error=full_error)
                continue

            # ── PYTHON ────────────────────────────────────────────────────
            if step_type == "python":
                py_cfg    = step
                node_name = py_cfg.get("node_name", node_id)
                _sql_counters["python"] = _sql_counters.get("python", -1) + 1
                activity_name = f"{node_name} [python-execution] #{_sql_counters['python']}"
                self._log("python_start", f'"{node_name}" — Executing Python...',
                          node_name=node_name, node_id=node_id)
                try:
                    result = await workflow.execute_activity(
                        "execute_python_node", py_cfg,
                        activity_id=activity_name,
                        start_to_close_timeout=timedelta(minutes=10),
                        retry_policy=RetryPolicy(maximum_attempts=2),
                    )
                    node_results[node_id] = result
                    self._log("python_complete", f'"{node_name}" — Completed successfully',
                              node_name=node_name, node_id=node_id)
                except Exception as e:
                    has_failure = True
                    error_desc, full_error = self._format_error(str(e), py_cfg)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    self._log("python_failed", f'"{node_name}" — Failed: {error_desc}',
                              level="error", node_name=node_name, node_id=node_id, error=full_error)
                continue

        # ─── All execution driven by the single topological loop above ──────────
        # The old separate source / sql / mapping / post_mapping_sql loops have been
        # removed. The execution_plan loop handles every step type in graph order.
        # execution_plan loop above handles all steps.

        pass  # execution_plan loop above is the sole executor
        # ─── Update TransferRun status ────────────────────────────────────
        if self._cancelled:
            final_status = "cancelled"
        elif has_failure:
            final_status = "failed"
        elif is_dry_run:
            final_status = "dry_run_completed"
        else:
            final_status = "success"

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

        if final_status in ("success", "dry_run_completed"):
            self._log("complete", f"Pipeline {mode_label} completed successfully")
        else:
            self._log("complete", f"Pipeline {mode_label} {final_status}")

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
        # Human-readable prefix used in every activity_id inside this node
        _node_label = source_cfg.get("node_name") or source_cfg.get("table_name") or "Source"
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
            activity_id=f"{_node_label} — Ensure Stage",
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
            activity_id=f"{_node_label} — Estimate Row Count",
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
                    "custom_query": source_cfg.get("custom_query", ""),
                    # Pass individual filter fields so the activity can rebuild the
                    # query if custom_query is unexpectedly empty
                    "data_selection": source_cfg.get("data_selection", ""),
                    "data_source_filter": source_cfg.get("data_source_filter", ""),
                    "row_limit": source_cfg.get("row_limit", ""),
                },
                activity_id=f"{_node_label} — Extract Batch {batch_num}",
                start_to_close_timeout=timedelta(hours=3),
                heartbeat_timeout=timedelta(hours=1, minutes=30),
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
                f"{self._node_label(source_cfg)} \u2014 Batch {batch_num}: "
                f"{self._format_count(batch_result.get('row_count', 0))} rows extracted",
                node_name=source_cfg.get("node_name"),
                node_id=source_cfg["node_id"],
            )

            self._progress.update({
                "batch_num": batch_num,
                "total_rows": total_rows,
                "total_bytes": total_bytes,
            })

            batch_num += 1

        # 4. Load from stage to target
        # Skip COPY INTO if target_table is empty — this means a downstream
        # Mapping node will handle the COPY INTO with column mappings and
        # its own target table configuration.
        if total_rows > 0 and not self._cancelled and target_table:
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
                activity_id=f"{_node_label} — Load to Target",
                start_to_close_timeout=timedelta(minutes=30),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )

            load_status = load_result.get("status", "unknown")
            rows_loaded = load_result.get("rows_loaded", 0)

            if load_status == "failed":
                error_msg = load_result.get("error", "Unknown load error")
                error_desc, full_error = self._format_error(error_msg, source_cfg)
                self._log(
                    "load_failed",
                    f"COPY INTO {target_table} FAILED: {error_desc}",
                    level="error",
                    node_name=source_cfg.get("node_name"),
                    node_id=source_cfg["node_id"],
                    error=full_error,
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
        elif total_rows > 0 and not self._cancelled and not target_table:
            # No target_table — data stays staged for downstream Mapping node
            self._log(
                "load_skipped",
                f"COPY INTO skipped (no target_table configured). "
                f"Data staged at @{stage_name} for downstream mapping node.",
            )

        return {
            "status": "success",
            "rows_extracted": total_rows,
            "batches_completed": batch_num,
            "bytes_staged": total_bytes,
            "target_table": target_table,
            "stage_name": stage_name,
        }

    # ─── Internal Helpers ─────────────────────────────────────────────────

    def _format_error(self, error: str | None, node_cfg: dict[str, Any]) -> tuple[str, str]:
        """Format an error for use in log messages and log entry error field.

        Returns a tuple of (message_error_desc, full_error_field):
        - message_error_desc: truncated to 1024 chars for the log message
        - full_error_field: truncated to 2048 chars for the log entry error field

        For mapping node missing column errors, includes column name and source table.
        If error is empty or None, uses "Unknown error".
        """
        if not error or not error.strip():
            error_desc = "Unknown error"
        else:
            error_desc = error.strip()

        # For mapping node missing column errors, enrich with column name and source table
        # Detect patterns like "column X not found", "Column 'X' not found",
        # "invalid identifier 'X'", etc.
        missing_col_patterns = [
            r"column\s+['\"]?(\w+)['\"]?\s+not\s+found",
            r"invalid\s+identifier\s+['\"]?(\w+)['\"]?",
            r"unknown\s+column\s+['\"]?(\w+)['\"]?",
        ]
        source_table = node_cfg.get("source_table", "")
        if source_table:
            for pattern in missing_col_patterns:
                match = re.search(pattern, error_desc, re.IGNORECASE)
                if match:
                    col_name = match.group(1)
                    # Only enrich if the info isn't already in the error message
                    if source_table not in error_desc:
                        error_desc = f"{error_desc} (column: {col_name}, source table: {source_table})"
                    break

        # Truncate for message (1024 chars) and full error field (2048 chars)
        message_error_desc = error_desc[:1024]
        full_error_field = error_desc[:2048]

        return message_error_desc, full_error_field

    def _log(
        self,
        stage: str,
        message: str,
        level: str = "info",
        node_name: str | None = None,
        node_id: str | None = None,
        error: str | None = None,
    ) -> None:
        """Append a log entry (queryable by the frontend via workflow query)."""
        entry: dict[str, Any] = {
            "stage": stage,
            "message": message,
            "level": level,
            "tag": level.upper(),
            "state": stage,
            "timestamp": workflow.now().isoformat(),
            "node_name": node_name,
            "node_id": node_id if level == "error" else None,
        }
        if error is not None and level == "error":
            entry["error"] = error
        self._logs.append(entry)
        workflow.logger.info("[%s] %s", stage, message)

    def _node_label(self, node_cfg: dict[str, Any]) -> str:
        """Return a formatted label for use in log messages.

        Uses the friendly node_name when available, otherwise falls back
        to the truncated node_id format for backward compatibility.
        """
        if node_cfg.get("node_name"):
            return f'"{node_cfg["node_name"]}"'
        return f'[{node_cfg["node_id"][:8]}]'

    def _format_count(self, value: int) -> str:
        """Format an integer for display in log messages.

        Uses comma thousand separators for values >= 1000,
        plain string otherwise.
        """
        if value >= 1000:
            return f"{value:,}"
        return str(value)
