"""
PipelineExtractionWorkflow — Temporal workflow for full ELT pipeline execution.

Handles the complete pipeline lifecycle as a durable workflow:
1. For each source node: extract → stage → load (batch activities)
2. For each code node: execute via unified language-agnostic activity
3. Update TransferRun status on completion

The workflow receives all config upfront (resolved by the API layer)
and orchestrates activities dynamically based on the pipeline structure.

Key features:
- Fire-and-forget from the API (returns immediately)
- Real-time log streaming via workflow queries
- Per-activity retry with exponential backoff
- Cancellation via workflow signals
- Full visibility in Temporal UI
- Language-agnostic code execution via execute_node_code
"""

from __future__ import annotations

import asyncio
import re
from datetime import timedelta
from typing import Any

from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    pass  # No dataclass imports needed - activity results are dicts


_CANCEL_PHRASES = (
    "query execution cancelled",
    "query execution canceled",
    "sql execution cancelled",
    "sql execution canceled",
    "query was cancelled",
    "query was canceled",
    "canceling statement due to",
    "cancelling statement due to",
    "statement cancelled",
    "statement canceled",
    "query has been cancelled",
    "query has been canceled",
)


def _is_cancel_error_msg(error_msg: str) -> bool:
    """Return True if the error string looks like a database query cancellation."""
    msg = error_msg.lower()
    return any(phrase in msg for phrase in _CANCEL_PHRASES)


# ── Reroute SQL WHERE helpers (inline, no external imports for sandbox safety) ──

def _operand_to_sql(operand: dict[str, Any]) -> str:
    """Convert a condition operand to a SQL expression string."""
    op_type = operand.get("type", "value")
    value = operand.get("value", "")

    if op_type == "column":
        if not value:
            return ""
        return f'"{value}"'
    elif op_type == "value":
        if not value and value != 0:
            return ""
        try:
            float(value)
            return str(value)
        except (ValueError, TypeError):
            escaped = str(value).replace("'", "''")
            return f"'{escaped}'"
    elif op_type in ("function", "custom_code"):
        return value if value else ""
    elif op_type == "cast":
        cast_type = operand.get("cast_type", "")
        source = operand.get("source_operand", {})
        source_sql = _operand_to_sql(source)
        if source_sql and cast_type:
            return f"CAST({source_sql} AS {cast_type})"
        return source_sql
    return value if value else ""


def _build_sql_where(conditions: list[dict[str, Any]], combinator: str = "and") -> str:
    """Build a SQL WHERE clause from condition expressions (no external imports)."""
    if not conditions:
        return ""

    clause_parts = []
    for cond in conditions:
        if cond.get("type") == "group":
            children = cond.get("children", [])
            group_combinator = cond.get("combinator", "and")
            group_sql = _build_sql_where(children, group_combinator)
            if group_sql:
                clause_parts.append(f"({group_sql})")
            continue

        left = cond.get("left_operand", {})
        operator = cond.get("operator", "eq")
        right = cond.get("right_operand") or {}

        left_sql = _operand_to_sql(left)
        if not left_sql:
            continue

        if operator == "is_null":
            clause_parts.append(f"{left_sql} IS NULL")
            continue
        if operator == "is_not_null":
            clause_parts.append(f"{left_sql} IS NOT NULL")
            continue

        right_sql = _operand_to_sql(right)
        if not right_sql:
            continue

        op_map = {"eq": "=", "neq": "!=", "gt": ">", "lt": "<", "gte": ">=", "lte": "<=", "contains": "LIKE", "in": "IN"}

        if operator == "contains":
            clause_parts.append(f"{left_sql} LIKE '%' || {right_sql} || '%'")
        elif operator == "in":
            clause_parts.append(f"{left_sql} IN ({right_sql})")
        else:
            sql_op = op_map.get(operator, "=")
            clause_parts.append(f"{left_sql} {sql_op} {right_sql}")

    if not clause_parts:
        return ""

    joiner = " AND " if combinator == "and" else " OR "
    return joiner.join(clause_parts)


def _build_else_sql_where(negate_branches: list[dict[str, Any]]) -> str:
    """Build the Else branch WHERE clause by negating all other branch conditions."""
    negations = []
    for branch_cond in negate_branches:
        conditions = branch_cond.get("conditions", [])
        combinator = branch_cond.get("combinator", "and")
        branch_sql = _build_sql_where(conditions, combinator)
        if branch_sql:
            negations.append(f"NOT ({branch_sql})")
    if not negations:
        return "1=1"
    return " AND ".join(negations)


@workflow.defn(name="PipelineExtractionWorkflow")
class PipelineExtractionWorkflow:
    """Durable workflow for full ELT pipeline execution."""

    def __init__(self) -> None:
        self._logs: list[dict[str, Any]] = []
        self._progress: dict[str, Any] = {}
        self._cancelled: bool = False
        self._paused: bool = False
        self._node_metadata: dict[str, dict[str, Any]] = {}  # Per-node metadata (branch_artifacts, etc.)
        # Steps whose queries were cancelled mid-execution by a pause signal.
        # Populated during execution; re-dispatched after the resume signal.
        self._nodes_needing_rerun: list[dict[str, Any]] = []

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
    def pause_extraction(self) -> None:
        """Signal the workflow to pause before the next activity."""
        self._paused = True
        self._log("pause", "Paused")

    @workflow.signal
    def resume_extraction(self) -> None:
        """Signal the workflow to resume execution."""
        self._paused = False
        self._log("resume", "Resumed")

    @workflow.signal
    def cancel_extraction(self) -> None:
        """Signal the workflow to stop after the current activity."""
        self._cancelled = True
        self._paused = False  # Clear pause so cancellation proceeds
        self._log("cancel", "Cancellation requested")

    # ─── Main Workflow Logic ──────────────────────────────────────────────

    @workflow.run
    async def run(self, params: dict[str, Any]) -> dict[str, Any]:
        """
        Execute the full ELT pipeline.

        params contains:
            pipeline_id, workspace_id, transfer_run_id,
            runtime_type, runtime_config,
            execution_plan: [{step_type, node_id, language, code, ...}]
        """
        pipeline_id = params["pipeline_id"]
        transfer_run_id = params["transfer_run_id"]
        runtime_type = params["runtime_type"]
        runtime_config = params["runtime_config"]
        is_dry_run = params.get("is_dry_run", False)
        mode_label = "DRY RUN" if is_dry_run else "RUN"

        # ─── V4: Component Orchestrator mode ──────────────────────────────
        # When the pipeline service detects all nodes support execute(),
        # it passes execution_mode="component_orchestrator" and the workflow
        # dispatches each node via the execute_component activity.
        execution_mode = params.get("execution_mode", "")
        if execution_mode == "component_orchestrator":
            return await self._run_component_orchestration(params)

        # Use v2 unified execution when available
        use_v2 = workflow.patched("v2-unified-execution")

        # Build execution_plan from params
        execution_plan = self._build_execution_plan(params)

        # Log start
        _type_counts: dict[str, int] = {}
        _total_components = 0
        for _s in execution_plan:
            _type_counts[_s["step_type"]] = _type_counts.get(_s["step_type"], 0) + 1
            _total_components += 1
            # Count sub-pipeline components within merged CTE steps
            _sub_steps = _s.get("sub_node_steps", [])
            if _sub_steps:
                _total_components += len(_sub_steps)
        self._log(
            "start",
            f"Pipeline {mode_label} started — {_total_components} component{'s' if _total_components != 1 else ''} to execute",
        )

        node_results: dict[str, Any] = {}
        has_failure = False
        _stage_name: str = ""
        _source_node_ids: list[str] = [
            s["node_id"] for s in execution_plan if s.get("step_type") == "source"
        ]
        _counters: dict[str, int] = {}

        # ─── Check for execution_tree (parallel branch support) ───────────
        execution_tree = params.get("execution_tree")

        if execution_tree:
            # V3: Tree-based parallel execution
            # Build step lookup from execution_plan
            # Map both full IDs and base IDs (for synthetic IDs like "node-178::table-output")
            steps_by_node_id: dict[str, dict[str, Any]] = {
                s["node_id"]: s for s in execution_plan
            }
            # Also map base IDs → first matching step (for tree node lookup)
            # Group all steps by their base node ID for multi-step execution
            steps_by_base_id: dict[str, list[dict[str, Any]]] = {}
            for s in execution_plan:
                nid = s["node_id"]
                base = nid.split("::")[0] if "::" in nid else nid
                steps_by_base_id.setdefault(base, []).append(s)
                # Also add direct ID mapping for base IDs that exist as-is
                if base not in steps_by_node_id:
                    steps_by_node_id[base] = s

            tree_result = await self._execute_tree(
                tree_node=execution_tree,
                steps_by_node_id=steps_by_node_id,
                node_results=node_results,
                runtime_type=runtime_type,
                runtime_config=runtime_config,
                pipeline_id=pipeline_id,
                use_v2=use_v2,
                source_node_ids=_source_node_ids,
                stage_name_ref={"value": _stage_name},
                counters=_counters,
                steps_by_base_id=steps_by_base_id,
            )
            has_failure = tree_result.get("has_failure", False)
        else:
            # Legacy: flat sequential execution
            # ─── Execute all steps in topological order ───────────────────
            for step in execution_plan:
                # ── Pause check: block between activities until resumed ───
                if self._paused:
                    await workflow.wait_condition(
                        lambda: not self._paused or self._cancelled
                    )

                if self._cancelled or has_failure:
                    break

                step_type = step.get("step_type", "sql")
                node_id = step["node_id"]

                # ── SOURCE ────────────────────────────────────────────────
                if step_type == "source":
                    try:
                        result = await self._execute_source_node(
                            step, runtime_type, runtime_config, pipeline_id, use_v2
                        )
                        node_results[node_id] = result
                        if result.get("stage_name"):
                            _stage_name = result["stage_name"]
                        elif step.get("stage_name"):
                            _stage_name = _stage_name or step["stage_name"]
                        rows = result.get("rows_extracted", 0)
                        self._log(
                            "source_complete",
                            f"{self._node_label(step)} — Extraction complete "
                            f"({self._format_count(rows)} rows)",
                            node_name=step.get("node_name"),
                            node_id=node_id,
                        )
                    except Exception as e:
                        has_failure = True
                        error_desc, full_error = self._format_error(str(e), step)
                        node_results[node_id] = {"status": "failed", "error": str(e)}
                        self._log(
                            "source_failed",
                            f"{self._node_label(step)} — Failed: {error_desc}",
                            level="error",
                            node_name=step.get("node_name"),
                            node_id=node_id,
                            error=full_error,
                        )
                    continue

                # ── CODE EXECUTION (SQL, Python, Java, etc.) ──────────────
                if step_type in ("sql", "python_snowpark", "python", "java", "scala", "code"):
                    node_name = step.get("node_name") or node_id
                    language = step.get("language", "sql")
                    _counters[language] = _counters.get(language, -1) + 1
                    activity_name = f"{node_name} [{language}] #{_counters[language]}"

                    # Log bridge steps if present (per-component start events)
                    bridge_steps = step.get("bridge_steps", [])
                    for bridge_step in bridge_steps:
                        role = bridge_step.get("role", "")
                        name = bridge_step.get("name", "")
                        b_node_id = bridge_step.get("node_id", "")
                        ref = bridge_step.get("ref", "")
                        if role == "source":
                            self._log("bridge_read", f"{name} — Reading from {ref}", node_name=name, node_id=b_node_id)
                        elif role == "transform":
                            self._log("bridge_transform", f"{name} — Applying transform", node_name=name, node_id=b_node_id)
                        elif role == "sink":
                            self._log("bridge_write", f"{name} — Writing to {ref}", node_name=name, node_id=b_node_id)

                    # Log individual sub-pipeline component steps (merged CTE chain)
                    sub_node_steps = step.get("sub_node_steps", [])

                    self._log(
                        "sql_start",
                        f'"{node_name}" — Running...',
                        node_name=node_name,
                        node_id=node_id,
                    )

                    if sub_node_steps:
                        for sub_step in sub_node_steps:
                            sub_name = sub_step.get("node_name", "")
                            sub_id = sub_step.get("node_id", "")
                            self._log(
                                "sql_start",
                                f'"{sub_name}" — Running...',
                                node_name=sub_name,
                                node_id=sub_id,
                            )

                    try:
                        if use_v2:
                            # V2: unified execution via execute_node_code
                            result = await workflow.execute_activity(
                                "execute_node_code",
                                {
                                    "node_id": node_id,
                                    "node_name": node_name,
                                    "code": step["code"],
                                    "language": language,
                                    "runtime_type": runtime_type,
                                    "runtime_config": runtime_config,
                                    "source_table": step.get("source_table", ""),
                                    "target_table": step.get("target_table", ""),
                                    "write_mode": step.get("write_mode", "overwrite"),
                                    "post_processing": step.get("post_processing", {}),
                                    "timeout_seconds": step.get("timeout_seconds", 60),
                                    "s3_credential_id": step.get("s3_credential_id", ""),
                                },
                                activity_id=activity_name,
                                start_to_close_timeout=timedelta(minutes=30),
                                retry_policy=RetryPolicy(maximum_attempts=2),
                            )
                        else:
                            # V1 legacy: dispatch to old per-language activities
                            result = await self._execute_code_legacy(
                                step, node_id, node_name, language,
                                runtime_type, runtime_config, activity_name,
                            )

                        node_results[node_id] = result

                        # Check if the activity returned a failure status (error caught internally)
                        if result.get("status") == "failed":
                            has_failure = True
                            error_msg = result.get("error", "Unknown error")
                            error_desc, full_error = self._format_error(error_msg, step)
                            self._log(
                                "sql_failed",
                                f'"{node_name}" — Failed: {error_desc}',
                                level="error",
                                node_name=node_name,
                                node_id=node_id,
                                error=full_error,
                            )
                            # Log failure for bridge component nodes
                            if bridge_steps:
                                for bridge_step in bridge_steps:
                                    b_name = bridge_step.get("name", "")
                                    b_node_id = bridge_step.get("node_id", "")
                                    self._log(
                                        "bridge_failed",
                                        f"{b_name} — Failed: {error_desc}",
                                        level="error",
                                        node_name=b_name,
                                        node_id=b_node_id,
                                        error=full_error,
                                    )
                            continue

                        # Log variable results if present
                        var_results = result.get("variable_results", {})
                        if var_results:
                            var_summary = ", ".join(
                                f"{k}=[{len(v)} rows]" if isinstance(v, list)
                                else f"{k}={v.get('value', '?') if isinstance(v, dict) else v}"
                                for k, v in var_results.items()
                            )
                            self._log(
                                "post_processing",
                                f'"{node_name}" — Variables: {var_summary}',
                                node_name=node_name,
                                node_id=node_id,
                            )
                        # Log rows written for DataFrame nodes
                        rows_written = result.get("rows_written", 0)
                        if rows_written:
                            self._log(
                                "post_processing",
                                f'"{node_name}" — {rows_written:,} rows written',
                                node_name=node_name,
                                node_id=node_id,
                            )
                        self._log(
                            "sql_complete",
                            f'"{node_name}" — Completed successfully',
                            node_name=node_name,
                            node_id=node_id,
                        )
                        # Log completion for individual sub-pipeline components
                        if sub_node_steps:
                            for sub_step in sub_node_steps:
                                sub_name = sub_step.get("node_name", "")
                                sub_id = sub_step.get("node_id", "")
                                self._log(
                                    "sql_complete",
                                    f'"{sub_name}" — Completed successfully',
                                    node_name=sub_name,
                                    node_id=sub_id,
                                )
                        # Log completion for bridge component nodes (input/output/transform)
                        if bridge_steps:
                            for bridge_step in bridge_steps:
                                role = bridge_step.get("role", "")
                                b_name = bridge_step.get("name", "")
                                b_node_id = bridge_step.get("node_id", "")
                                b_ref = bridge_step.get("ref", "")
                                if role == "source":
                                    self._log(
                                        "bridge_read_complete",
                                        f"{b_name} — Read from {b_ref} completed",
                                        node_name=b_name,
                                        node_id=b_node_id,
                                    )
                                elif role == "transform":
                                    self._log(
                                        "bridge_transform_complete",
                                        f"{b_name} — Transform completed",
                                        node_name=b_name,
                                        node_id=b_node_id,
                                    )
                                elif role == "sink":
                                    self._log(
                                        "bridge_write_complete",
                                        f"{b_name} — Write to {b_ref} completed",
                                        node_name=b_name,
                                        node_id=b_node_id,
                                    )
                    except Exception as e:
                        has_failure = True
                        error_desc, full_error = self._format_error(str(e), step)
                        node_results[node_id] = {"status": "failed", "error": str(e)}
                        self._log(
                            "sql_failed",
                            f'"{node_name}" — Failed: {error_desc}',
                            level="error",
                            node_name=node_name,
                            node_id=node_id,
                            error=full_error,
                        )
                        # Log failure for bridge component nodes
                        if bridge_steps:
                            for bridge_step in bridge_steps:
                                b_name = bridge_step.get("name", "")
                                b_node_id = bridge_step.get("node_id", "")
                                self._log(
                                    "bridge_failed",
                                    f"{b_name} — Failed: {error_desc}",
                                    level="error",
                                    node_name=b_name,
                                    node_id=b_node_id,
                                    error=full_error,
                                )
                    continue

                # ── MAPPING ───────────────────────────────────────────────
                if step_type == "mapping":
                    node_name = step.get("node_name", node_id)
                    target_table = step.get("target_table", "")
                    column_mappings = step.get("column_mappings", [])

                    if not target_table:
                        self._log(
                            "mapping_skipped",
                            f"{self._node_label(step)} — No target_table configured",
                            level="warning",
                            node_name=node_name,
                            node_id=node_id,
                        )
                        continue

                    self._log(
                        "mapping_start",
                        f'"{node_name}" — Loading data into {target_table}...',
                        node_name=node_name,
                        node_id=node_id,
                    )

                    try:
                        result = await self._execute_mapping_node(
                            step, node_id, node_name, target_table, column_mappings,
                            runtime_type, runtime_config, _stage_name,
                            _source_node_ids, node_results, execution_plan,
                        )
                        node_results[node_id] = result
                        rows_loaded = result.get("rows_loaded", 0)
                        self._log(
                            "mapping_complete",
                            f'"{node_name}" — Completed successfully '
                            f"({self._format_count(rows_loaded)} rows loaded)",
                            node_name=node_name,
                            node_id=node_id,
                        )
                    except Exception as e:
                        has_failure = True
                        error_msg = str(
                            getattr(e, "cause", None)
                            or getattr(e, "message", None)
                            or e
                        )
                        error_desc, full_error = self._format_error(error_msg, step)
                        node_results[node_id] = {"status": "failed", "error": error_msg}
                        self._log(
                            "mapping_failed",
                            f'"{node_name}" — Failed: {error_desc}',
                            level="error",
                            node_name=node_name,
                            node_id=node_id,
                            error=full_error,
                        )
                    continue

        # ─── Update TransferRun status ────────────────────────────────────
        if self._cancelled:
            final_status = "cancelled"
        elif has_failure:
            # Check if some branches succeeded (partial failure)
            if execution_tree and any(
                r.get("status") == "success" for r in node_results.values()
            ):
                final_status = "partial_failure"
            else:
                final_status = "failed"
        elif is_dry_run:
            final_status = "success"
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

        if final_status in ("success",):
            self._log("complete", f"Pipeline completed successfully")
        else:
            self._log("complete", f"Pipeline {final_status}")

        return {
            "status": final_status,
            "node_results": node_results,
            "transfer_run_id": transfer_run_id,
        }

    # ─── V4: Component Orchestrator Execution ─────────────────────────────

    async def _run_component_orchestration(self, params: dict[str, Any]) -> dict[str, Any]:
        """
        V4: Execute pipeline using component-driven orchestration.

        Dispatches each node as an individual execute_component activity
        so the workflow can emit real-time logs between each node execution.
        """
        pipeline_id = params["pipeline_id"]
        transfer_run_id = params["transfer_run_id"]
        workspace_id = params.get("workspace_id", "")
        runtime_type = params["runtime_type"]
        runtime_config = params["runtime_config"]
        is_dry_run = params.get("is_dry_run", False)
        dry_run_row_limit = params.get("dry_run_row_limit", 1)
        stage_name = params.get("stage_name", "")

        mode_label = "DRY RUN" if is_dry_run else "RUN"
        self._log(
            "start",
            f"Pipeline {mode_label} started",
        )

        # ── Resolve execution plan (node order + configs) ─────────────────
        try:
            plan_result = await workflow.execute_activity(
                "resolve_component_execution_plan",
                {
                    "pipeline_id": pipeline_id,
                    "workspace_id": workspace_id,
                    "run_id": transfer_run_id,
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                    "is_dry_run": is_dry_run,
                    "dry_run_row_limit": dry_run_row_limit,
                    "stage_name": stage_name,
                },
                start_to_close_timeout=timedelta(seconds=60),
            )
        except Exception as e:
            self._log("error", f"Failed to resolve execution plan: {e}", level="error")
            return {
                "status": "failed",
                "error": str(e),
                "pipeline_id": pipeline_id,
                "transfer_run_id": transfer_run_id,
            }

        steps = plan_result.get("steps", [])

        # Single-node execution: filter to only the target node
        target_node_id = params.get("target_node_id")
        if target_node_id:
            steps = [s for s in steps if s["node_id"] == target_node_id]

        if not steps:
            self._log("complete", "Pipeline has no executable components")
            return {
                "status": "success",
                "pipeline_id": pipeline_id,
                "transfer_run_id": transfer_run_id,
                "total_duration_ms": 0,
                "node_count": 0,
            }

        # Group steps into execution levels for parallel support
        execution_levels = plan_result.get("execution_levels", [])
        if not execution_levels:
            # Fallback: treat all steps as sequential
            execution_levels = [[s["node_id"]] for s in steps]

        # Build step lookup
        steps_by_id = {s["node_id"]: s for s in steps}

        # ── Execute with dependency-driven parallel scheduling ──────────────
        # Each node starts as soon as ALL its upstream deps complete.
        # Branches proceed independently — no level-based waiting.
        artifacts: dict[str, list[str]] = {}  # node_id → output artifact paths
        staging_tables: list[str] = []
        has_failure = False
        failed_error = ""
        failed_node_id = ""
        node_count = 0

        steps_by_id: dict[str, dict[str, Any]] = {s["node_id"]: s for s in steps}
        all_node_ids = [s["node_id"] for s in steps]

        # Completion signals: each node signals when done
        completion_events: dict[str, asyncio.Event] = {
            nid: asyncio.Event() for nid in all_node_ids
        }
        node_success: dict[str, bool] = {}

        async def _run_node(step: dict[str, Any]) -> None:
            nonlocal has_failure, failed_error, failed_node_id, node_count

            nid = step["node_id"]
            upstream_ids = step.get("upstream_ids", [])

            # Wait for upstream nodes to finish
            for uid in upstream_ids:
                if uid in completion_events:
                    await completion_events[uid].wait()
                    if not node_success.get(uid, True):
                        # Upstream failed — skip this node
                        node_success[nid] = False
                        completion_events[nid].set()
                        return

            # Skip if cancelled or already failed
            if has_failure or self._cancelled:
                node_success[nid] = False
                completion_events[nid].set()
                return

            # ── Pause check: block before dispatching activity ────────────
            if self._paused:
                await workflow.wait_condition(
                    lambda: not self._paused or self._cancelled
                )

            # Re-check after resuming in case cancellation was requested
            if has_failure or self._cancelled:
                node_success[nid] = False
                completion_events[nid].set()
                return

            # Execute
            dispatch_result = await self._dispatch_component_step(
                step, artifacts, staging_tables,
                pipeline_id, transfer_run_id, workspace_id,
                runtime_type, runtime_config, is_dry_run, dry_run_row_limit, stage_name,
            )

            if dispatch_result == "needs_rerun":
                # Query was cancelled by a pause signal. Queue this node AND all
                # its downstream nodes for re-execution after resume.
                #
                # Downstream nodes run concurrently in asyncio.gather. When they
                # see node_success[nid]=False they skip themselves and are "done"
                # from the gather's perspective — they won't run again unless we
                # explicitly re-queue them here.
                self._nodes_needing_rerun.append(step)
                downstream = self._collect_downstream_steps_helper(
                    step, steps, steps_by_id
                )
                self._nodes_needing_rerun.extend(downstream)
                node_success[nid] = False
                completion_events[nid].set()
                return

            node_success[nid] = (dispatch_result == "success")
            if dispatch_result == "success":
                node_count += 1
            else:
                has_failure = True
                failed_node_id = nid
                failed_error = "Component execution failed"

            completion_events[nid].set()

        # Launch ALL nodes concurrently — each self-schedules based on deps.
        # Query cancellation on pause is handled directly by the HTTP pause
        # endpoint (FastAPI process), which runs in a separate OS process and
        # is never blocked by the Temporal worker's asyncio event loop.
        await asyncio.gather(*[_run_node(steps_by_id[nid]) for nid in all_node_ids])

        # ── Re-execute nodes cancelled by pause ───────────────────────────
        # If any node returned "needs_rerun" (query was cancelled mid-execution),
        # wait for the resume signal then re-dispatch from the cancelled node forward.
        while self._nodes_needing_rerun and not has_failure and not self._cancelled:
            # Block until the user clicks Resume (sets self._paused = False)
            await workflow.wait_condition(
                lambda: not self._paused or self._cancelled
            )
            if self._cancelled:
                break

            steps_to_rerun = list(self._nodes_needing_rerun)
            self._nodes_needing_rerun.clear()

            for step in steps_to_rerun:
                if self._cancelled:
                    break

                # Honour a re-pause that might arrive mid re-execution
                if self._paused:
                    await workflow.wait_condition(
                        lambda: not self._paused or self._cancelled
                    )
                    if self._cancelled:
                        break

                nid = step["node_id"]
                node_name = step.get("node_name", nid[:8])

                dispatch_result = await self._dispatch_component_step(
                    step, artifacts, staging_tables,
                    pipeline_id, transfer_run_id, workspace_id,
                    runtime_type, runtime_config, is_dry_run, dry_run_row_limit, stage_name,
                )

                if dispatch_result == "needs_rerun":
                    # Paused again during re-execution — re-queue this step
                    # plus all downstream steps that depend on it.
                    self._nodes_needing_rerun.append(step)
                    downstream = self._collect_downstream_steps_helper(step, steps, steps_by_id)
                    self._nodes_needing_rerun.extend(downstream)
                    break

                node_success[nid] = (dispatch_result == "success")
                if dispatch_result == "success":
                    node_count += 1
                    # Make fresh artifacts available to downstream nodes
                    # (they were already dispatched but skipped; they will
                    # be re-queued via downstream collection above on next pause)
                else:
                    has_failure = True
                    failed_node_id = nid
                    failed_error = "Component execution failed after resume"
                    break

        # ── Final status ──────────────────────────────────────────────────
        if has_failure:
            self._log(
                "error",
                f"Pipeline failed at node {failed_node_id[:8]}: {failed_error}",
                level="error",
            )
            # Update TransferRun
            try:
                await workflow.execute_activity(
                    "update_transfer_run",
                    {
                        "transfer_run_id": transfer_run_id,
                        "status": "failed",
                        "error": failed_error[:500],
                    },
                    start_to_close_timeout=timedelta(seconds=30),
                )
            except Exception:
                pass

            return {
                "status": "failed",
                "error": failed_error,
                "pipeline_id": pipeline_id,
                "transfer_run_id": transfer_run_id,
            }

        self._log(
            "complete",
            f"Pipeline completed — {node_count} components executed",
        )

        # Update TransferRun to success
        try:
            await workflow.execute_activity(
                "update_transfer_run",
                {
                    "transfer_run_id": transfer_run_id,
                    "status": "success",
                },
                start_to_close_timeout=timedelta(seconds=30),
            )
        except Exception:
            pass

        # Cleanup
        try:
            await workflow.execute_activity(
                "cleanup_intermediate_artifacts",
                {
                    "run_id": transfer_run_id,
                    "intermediate_dir": "/tmp/dataagentx_intermediate",
                },
                start_to_close_timeout=timedelta(seconds=60),
            )
        except Exception:
            pass

        # Cleanup staging tables on the runtime
        if staging_tables:
            try:
                await workflow.execute_activity(
                    "cleanup_staging_tables",
                    {
                        "runtime_type": runtime_type,
                        "runtime_config": runtime_config,
                        "staging_tables": staging_tables,
                    },
                    start_to_close_timeout=timedelta(seconds=60),
                )
            except Exception:
                pass

        return {
            "status": "success",
            "pipeline_id": pipeline_id,
            "transfer_run_id": transfer_run_id,
            "node_count": node_count,
        }

    # ─── Component Step Dispatcher ───────────────────────────────────────────

    async def _dispatch_component_step(
        self,
        step: dict[str, Any],
        artifacts: dict[str, list[str]],
        staging_tables: list[str],
        pipeline_id: str,
        transfer_run_id: str,
        workspace_id: str,
        runtime_type: str,
        runtime_config: dict[str, Any],
        is_dry_run: bool,
        dry_run_row_limit: int,
        stage_name: str,
    ) -> str:
        """
        Dispatch a single component step as a Temporal activity.

        Returns:
            "success"      — component completed successfully.
            "failure"      — component failed with a real error.
            "needs_rerun"  — component query was cancelled by a pause signal;
                             the step must be re-dispatched after resume.

        Logs start/complete/failed events for real-time SSE streaming.
        Updates artifacts and staging_tables dicts in-place.
        """
        node_id = step["node_id"]
        node_name = step.get("node_name", node_id[:8])
        node_type = step["node_type"]
        config = step["config"]
        upstream_ids = step.get("upstream_ids", [])

        # Gather input artifacts from upstream (branch-aware for reroute nodes)
        input_artifacts: list[str] = []
        incoming_connections = step.get("incoming_connections", [])

        if incoming_connections:
            # Use connection-level routing (supports reroute branch handles)
            for conn in incoming_connections:
                src_id = (
                    conn.get("source")
                    or conn.get("source_node")
                    or conn.get("sourceNodeId", "")
                )
                if not src_id:
                    continue

                source_handle = (
                    conn.get("sourceHandle")
                    or conn.get("source_handle")
                    or "right"
                )

                # Check if upstream has routing metadata (reroute node)
                upstream_meta = self._node_metadata.get(src_id)
                is_reroute_passthrough = upstream_meta.get("is_reroute_passthrough") if upstream_meta else False
                branch_artifacts = upstream_meta.get("branch_artifacts") if upstream_meta else None

                if is_reroute_passthrough:
                    # New pass-through reroute: pass same artifact + apply pre_filter
                    base_artifacts = artifacts.get(src_id, [])
                    # Resolve pre_filter for this specific downstream node
                    branch_conditions = upstream_meta.get("branch_conditions", {}) if upstream_meta else {}
                    branch_config = branch_conditions.get(node_id)

                    if branch_config and base_artifacts:
                        # Build SQL WHERE clause inline (can't import component in workflow sandbox)
                        conditions = branch_config.get("conditions", [])
                        combinator = branch_config.get("combinator", "and")
                        is_else = branch_config.get("is_else", False)
                        negate_branches = branch_config.get("negate_branches", [])

                        if is_else and negate_branches:
                            sql_where = _build_else_sql_where(negate_branches)
                        elif conditions:
                            sql_where = _build_sql_where(conditions, combinator)
                        else:
                            sql_where = ""

                        if sql_where:
                            # Wrap table_ref artifacts with WHERE clause
                            for art in base_artifacts:
                                if art.startswith("table_ref::"):
                                    source_ref = art.replace("table_ref::", "")
                                    filtered = f"table_ref::(SELECT * FROM {source_ref} WHERE {sql_where})"
                                    input_artifacts.append(filtered)
                                else:
                                    input_artifacts.append(art)
                        else:
                            input_artifacts.extend(base_artifacts)
                    else:
                        # No condition for this downstream — pass all data
                        input_artifacts.extend(base_artifacts)
                elif branch_artifacts and source_handle != "right":
                    # Legacy branch-specific routing (old per-file reroute)
                    branch_artifact = branch_artifacts.get(source_handle)
                    if branch_artifact:
                        input_artifacts.append(branch_artifact)
                else:
                    # Standard — pass all artifacts from upstream
                    input_artifacts.extend(artifacts.get(src_id, []))
        else:
            # Fallback for steps without connection info
            for uid in upstream_ids:
                input_artifacts.extend(artifacts.get(uid, []))

        # Log start
        self._log(
            "component_start",
            f'"{node_name}" — Running...',
            node_name=node_name,
            node_id=node_id,
        )

        # Execute
        try:
            result = await workflow.execute_activity(
                "execute_component",
                {
                    "node_id": node_id,
                    "node_type": node_type,
                    "config": config,
                    "context": {
                        "pipeline_id": pipeline_id,
                        "run_id": transfer_run_id,
                        "workspace_id": workspace_id,
                        "runtime_type": runtime_type,
                        "runtime_config": runtime_config,
                        "intermediate_dir": "/tmp/dataagentx_intermediate",
                        "input_artifacts": input_artifacts,
                        "is_dry_run": is_dry_run,
                        "dry_run_row_limit": dry_run_row_limit,
                        "stage_name": stage_name,
                        "node_name": node_name,
                    },
                },
                start_to_close_timeout=timedelta(hours=1),
                heartbeat_timeout=timedelta(minutes=5),
                retry_policy=RetryPolicy(
                    maximum_attempts=2,
                    initial_interval=timedelta(seconds=5),
                ),
            )
        except Exception as e:
            self._log(
                "component_failed",
                f'"{node_name}" — Failed: {str(e)[:200]}',
                level="error",
                node_name=node_name,
                node_id=node_id,
                error=str(e)[:500],
            )
            return "failure"

        # Process result
        status = result.get("status", "failed")
        output_artifacts = result.get("output_artifacts", [])
        metrics = result.get("metrics", {})
        error = result.get("error", "")
        metadata = result.get("metadata", {})

        if status == "cancelled_for_pause":
            self._log(
                "component_paused",
                f'"{node_name}" — Paused (query cancelled)',
                node_name=node_name,
                node_id=node_id,
            )
            return "needs_rerun"

        if status == "failed":
            # Safety net: some components catch exceptions internally and return
            # ComponentResult.failed(str(e)). If the workflow is currently paused
            # AND the error message looks like a query cancellation, treat it as
            # needs_rerun so the node re-executes after resume instead of aborting
            # the whole pipeline.
            if self._paused and error and _is_cancel_error_msg(error):
                self._log(
                    "component_paused",
                    f'"{node_name}" — Paused (query cancelled during execution)',
                    node_name=node_name,
                    node_id=node_id,
                )
                return "needs_rerun"

            self._log(
                "component_failed",
                f'"{node_name}" — Failed: {error[:200]}',
                level="error",
                node_name=node_name,
                node_id=node_id,
                error=error,
            )
            return "failure"

        # Replay sub-pipeline logs
        sub_logs = metadata.get("sub_logs", [])
        for sub_log in sub_logs:
            self._log(
                stage=sub_log.get("stage", "component"),
                message=sub_log.get("message", ""),
                level=sub_log.get("level", "info"),
                node_name=sub_log.get("node_name"),
                node_id=sub_log.get("node_id"),
            )

        # Store artifacts
        if output_artifacts:
            artifacts[node_id] = output_artifacts
            for art in output_artifacts:
                if art.startswith("table_ref::") and "__stage_" in art:
                    staging_tables.append(art.replace("table_ref::", ""))

        # Store node metadata (for branch-aware routing from reroute nodes)
        if metadata:
            self._node_metadata[node_id] = metadata

        # Log completion
        row_count = metrics.get("row_count", "")
        duration_ms = metrics.get("duration_ms", "")
        size_bytes = metrics.get("size_bytes", 0)

        details = []
        if row_count != "":
            details.append(f"{row_count:,} rows" if isinstance(row_count, int) else f"{row_count} rows")
        if duration_ms:
            details.append(f"{duration_ms}ms")
        if size_bytes:
            size_mb = size_bytes / (1024 * 1024)
            if size_mb >= 1:
                details.append(f"{size_mb:.1f} MB")
            else:
                details.append(f"{size_bytes / 1024:.0f} KB")

        detail_str = f" ({', '.join(details)})" if details else ""
        self._log(
            "component_complete",
            f'"{node_name}" — Completed{detail_str}',
            node_name=node_name,
            node_id=node_id,
        )
        return "success"

    # ─── Downstream Step Collection ──────────────────────────────────────

    @staticmethod
    def _collect_downstream_steps_helper(
        step: dict[str, Any],
        all_steps: list[dict[str, Any]],
        steps_by_id: dict[str, dict[str, Any]],
    ) -> list[dict[str, Any]]:
        """Return all steps that depend (directly or transitively) on step's output.

        Used in two places:
        1. When a node is first cancelled by pause — to collect the full downstream
           subgraph that must also re-run after resume (they skipped themselves in
           the main gather because their upstream was marked as failed).
        2. When a node is paused *again* during re-execution — to re-queue the
           downstream steps alongside it.

        Returns nodes in BFS order, which is a valid topological order ensuring
        each node's upstream runs before it does during sequential re-execution.
        """
        downstream: list[dict[str, Any]] = []
        root_id = step["node_id"]
        # Build a downstream-edge map: node_id → list[downstream node_ids]
        downstream_map: dict[str, list[str]] = {s["node_id"]: [] for s in all_steps}
        for s in all_steps:
            for upstream_id in s.get("upstream_ids", []):
                if upstream_id in downstream_map:
                    downstream_map[upstream_id].append(s["node_id"])

        visited: set[str] = set()
        queue = [root_id]
        while queue:
            current = queue.pop(0)
            for child_id in downstream_map.get(current, []):
                if child_id not in visited:
                    visited.add(child_id)
                    queue.append(child_id)
                    if child_id in steps_by_id:
                        downstream.append(steps_by_id[child_id])
        return downstream

    # ─── Build Execution Plan ─────────────────────────────────────────────

    def _build_execution_plan(self, params: dict[str, Any]) -> list[dict[str, Any]]:
        """Build execution_plan from params, supporting both new and legacy formats."""
        execution_plan: list[dict[str, Any]] = params.get("execution_plan", [])

        if execution_plan:
            return execution_plan

        # Legacy path: reconstruct from separate buckets
        source_nodes = params.get("source_nodes", [])
        sql_nodes = params.get("sql_nodes", [])
        mapping_nodes = params.get("mapping_nodes", [])
        post_mapping_sql_nodes = params.get("post_mapping_sql_nodes", [])

        return (
            [{"step_type": "source", **c} for c in source_nodes]
            + [{"step_type": "sql", "language": "sql", **c} for c in sql_nodes]
            + [{"step_type": "mapping", **c} for c in mapping_nodes]
            + [{"step_type": "sql", "language": "sql", **c} for c in post_mapping_sql_nodes]
        )

    # ─── Parallel Branch Execution (Tree-based) ──────────────────────────

    async def _execute_tree(
        self,
        tree_node: dict[str, Any],
        steps_by_node_id: dict[str, dict[str, Any]],
        node_results: dict[str, Any],
        runtime_type: str,
        runtime_config: dict[str, Any],
        pipeline_id: str,
        use_v2: bool,
        source_node_ids: list[str],
        stage_name_ref: dict[str, str],
        counters: dict[str, int],
        branch_id: str = "root",
        steps_by_base_id: dict[str, list[dict[str, Any]]] | None = None,
    ) -> dict[str, Any]:
        """
        Recursively execute the pipeline tree with parallel branch support.

        Tree node types:
          - "step": Execute a single pipeline node
          - "sequential": Execute children one after another (stop on failure)
          - "parallel": Execute all branches concurrently (failures are isolated)

        Args:
            tree_node: The tree structure dict with "type" key.
            steps_by_node_id: Lookup from node_id → step config dict.
            node_results: Shared dict accumulating results per node.
            runtime_type: Runtime type string (e.g. "snowflake").
            runtime_config: Runtime connection config dict.
            pipeline_id: Pipeline UUID string.
            use_v2: Whether to use V2 unified execution.
            source_node_ids: List of source node IDs for stage resolution.
            stage_name_ref: Mutable ref dict {"value": "..."} for stage_name sharing.
            counters: Mutable language counters for activity naming.
            branch_id: Identifier for this branch (for logging).

        Returns:
            {"has_failure": bool, "status": "success"|"failed"|"partial_failure"}
        """
        node_type = tree_node.get("type", "")

        if node_type == "step":
            return await self._execute_tree_step(
                tree_node=tree_node,
                steps_by_node_id=steps_by_node_id,
                node_results=node_results,
                runtime_type=runtime_type,
                runtime_config=runtime_config,
                pipeline_id=pipeline_id,
                use_v2=use_v2,
                source_node_ids=source_node_ids,
                stage_name_ref=stage_name_ref,
                counters=counters,
                branch_id=branch_id,
                steps_by_base_id=steps_by_base_id,
            )

        elif node_type == "sequential":
            return await self._execute_tree_sequential(
                tree_node=tree_node,
                steps_by_node_id=steps_by_node_id,
                node_results=node_results,
                runtime_type=runtime_type,
                runtime_config=runtime_config,
                pipeline_id=pipeline_id,
                use_v2=use_v2,
                source_node_ids=source_node_ids,
                stage_name_ref=stage_name_ref,
                counters=counters,
                branch_id=branch_id,
                steps_by_base_id=steps_by_base_id,
            )

        elif node_type == "parallel":
            return await self._execute_tree_parallel(
                tree_node=tree_node,
                steps_by_node_id=steps_by_node_id,
                node_results=node_results,
                runtime_type=runtime_type,
                runtime_config=runtime_config,
                pipeline_id=pipeline_id,
                use_v2=use_v2,
                source_node_ids=source_node_ids,
                stage_name_ref=stage_name_ref,
                counters=counters,
                branch_id=branch_id,
                steps_by_base_id=steps_by_base_id,
            )

        else:
            self._log(
                "tree_warning",
                f"Unknown tree node type: {node_type}",
                level="warning",
            )
            return {"has_failure": False, "status": "success"}

    async def _execute_tree_sequential(
        self,
        tree_node: dict[str, Any],
        steps_by_node_id: dict[str, dict[str, Any]],
        node_results: dict[str, Any],
        runtime_type: str,
        runtime_config: dict[str, Any],
        pipeline_id: str,
        use_v2: bool,
        source_node_ids: list[str],
        stage_name_ref: dict[str, str],
        counters: dict[str, int],
        branch_id: str,
        steps_by_base_id: dict[str, list[dict[str, Any]]] | None = None,
    ) -> dict[str, Any]:
        """Execute children sequentially. Stop this branch on failure."""
        steps = tree_node.get("steps", [])

        for i, child in enumerate(steps):
            # ── Pause check: block between activities until resumed ───
            if self._paused:
                await workflow.wait_condition(
                    lambda: not self._paused or self._cancelled
                )

            if self._cancelled:
                return {"has_failure": True, "status": "cancelled"}

            result = await self._execute_tree(
                tree_node=child,
                steps_by_node_id=steps_by_node_id,
                node_results=node_results,
                runtime_type=runtime_type,
                runtime_config=runtime_config,
                pipeline_id=pipeline_id,
                use_v2=use_v2,
                source_node_ids=source_node_ids,
                stage_name_ref=stage_name_ref,
                counters=counters,
                branch_id=f"{branch_id}.{i}",
                steps_by_base_id=steps_by_base_id,
            )

            if result.get("has_failure"):
                # Stop this branch — but don't affect sibling branches
                return result

        return {"has_failure": False, "status": "success"}

    async def _execute_tree_parallel(
        self,
        tree_node: dict[str, Any],
        steps_by_node_id: dict[str, dict[str, Any]],
        node_results: dict[str, Any],
        runtime_type: str,
        runtime_config: dict[str, Any],
        pipeline_id: str,
        use_v2: bool,
        source_node_ids: list[str],
        stage_name_ref: dict[str, str],
        counters: dict[str, int],
        branch_id: str,
        steps_by_base_id: dict[str, list[dict[str, Any]]] | None = None,
    ) -> dict[str, Any]:
        """
        Execute all branches concurrently.

        Each branch is independent — a failure in one does NOT stop others.
        Uses asyncio.gather to run branches in parallel within the workflow.
        """
        branches = tree_node.get("branches", [])

        if not branches:
            return {"has_failure": False, "status": "success"}

        num_branches = len(branches)

        # Resolve user-friendly names for each branch from the step lookup
        def _branch_label(branch: dict[str, Any]) -> str:
            """Get the first node's name in a branch for display."""
            steps = branch.get("steps", [])
            if not steps:
                return "Unknown"
            first = steps[0]
            if first.get("type") == "step":
                nid = first.get("node_id", "")
                step = steps_by_node_id.get(nid)
                if not step and steps_by_base_id:
                    multi = steps_by_base_id.get(nid, [])
                    step = multi[0] if multi else None
                if step:
                    return step.get("node_name") or nid[:12]
                return nid[:12]
            return "Group"

        branch_labels = [_branch_label(b) for b in branches]

        self._log(
            "parallel_start",
            f"Running {num_branches} steps in parallel: {', '.join(branch_labels)}",
        )

        # Create a coroutine for each branch
        async def _run_branch(idx: int, branch: dict[str, Any]) -> dict[str, Any]:
            b_id = f"{branch_id}/branch-{idx}"
            label = branch_labels[idx]
            try:
                result = await self._execute_tree(
                    tree_node=branch,
                    steps_by_node_id=steps_by_node_id,
                    node_results=node_results,
                    runtime_type=runtime_type,
                    runtime_config=runtime_config,
                    pipeline_id=pipeline_id,
                    use_v2=use_v2,
                    source_node_ids=source_node_ids,
                    stage_name_ref=stage_name_ref,
                    counters=counters,
                    branch_id=b_id,
                    steps_by_base_id=steps_by_base_id,
                )
                if result.get("has_failure"):
                    self._log(
                        "parallel_branch_failed",
                        f'"{label}" — Failed',
                        level="error",
                        node_id=b_id,
                    )
                return result
            except Exception as e:
                self._log(
                    "parallel_branch_failed",
                    f'"{label}" — Failed: {str(e)[:200]}',
                    level="error",
                    node_id=b_id,
                )
                return {"has_failure": True, "status": "failed", "error": str(e)}

        # Execute all branches concurrently
        # return_exceptions=True ensures a failed branch doesn't cancel siblings
        raw_results = await asyncio.gather(
            *[_run_branch(i, b) for i, b in enumerate(branches)],
            return_exceptions=True,
        )

        # Convert exceptions to failure results
        branch_results: list[dict[str, Any]] = []
        for i, r in enumerate(raw_results):
            if isinstance(r, Exception):
                self._log(
                    "parallel_branch_failed",
                    f'"{branch_labels[i]}" — Failed: {str(r)[:200]}',
                    level="error",
                )
                branch_results.append({"has_failure": True, "status": "failed", "error": str(r)})
            else:
                branch_results.append(r)

        # Aggregate results
        failed_count = sum(1 for r in branch_results if r.get("has_failure"))
        success_count = num_branches - failed_count

        if failed_count == 0:
            self._log(
                "parallel_complete",
                f"All {num_branches} parallel steps completed successfully",
            )
            return {"has_failure": False, "status": "success"}
        elif success_count > 0:
            failed_labels = [
                branch_labels[i]
                for i, r in enumerate(branch_results)
                if r.get("has_failure")
            ]
            self._log(
                "parallel_complete",
                f"Parallel execution done — {failed_count} of {num_branches} "
                f"step{'s' if failed_count > 1 else ''} failed: {', '.join(failed_labels)}",
                level="warning",
            )
            return {"has_failure": True, "status": "partial_failure"}
        else:
            self._log(
                "parallel_complete",
                f"All {num_branches} parallel steps failed",
                level="error",
            )
            return {"has_failure": True, "status": "failed"}

    async def _execute_tree_step(
        self,
        tree_node: dict[str, Any],
        steps_by_node_id: dict[str, dict[str, Any]],
        node_results: dict[str, Any],
        runtime_type: str,
        runtime_config: dict[str, Any],
        pipeline_id: str,
        use_v2: bool,
        source_node_ids: list[str],
        stage_name_ref: dict[str, str],
        counters: dict[str, int],
        branch_id: str,
        steps_by_base_id: dict[str, list[dict[str, Any]]] | None = None,
    ) -> dict[str, Any]:
        """Execute a single node step within the tree.

        If the node has multiple steps (e.g. a run-transformation with sub-pipeline
        SQL merged into synthetic IDs like node-178::table-output), all steps for
        that base node are executed sequentially.
        """
        node_id = tree_node.get("node_id", "")

        # Look up steps: try direct ID first, then base-ID multi-step lookup
        step = steps_by_node_id.get(node_id)
        multi_steps: list[dict[str, Any]] | None = None

        if not step and steps_by_base_id:
            multi_steps = steps_by_base_id.get(node_id)
            if multi_steps:
                step = multi_steps[0]  # Use first for single-step path

        if not step:
            # Node not in execution plan (e.g. logic node, skipped)
            self._log(
                "step_skipped",
                f"Node {node_id[:8]} skipped (not in execution plan)",
                node_id=node_id,
            )
            return {"has_failure": False, "status": "skipped"}

        # If multiple steps exist for this base node, execute them all sequentially
        if multi_steps and len(multi_steps) > 1:
            for sub_step in multi_steps:
                result = await self._execute_single_step(
                    step=sub_step,
                    node_results=node_results,
                    runtime_type=runtime_type,
                    runtime_config=runtime_config,
                    pipeline_id=pipeline_id,
                    use_v2=use_v2,
                    source_node_ids=source_node_ids,
                    stage_name_ref=stage_name_ref,
                    counters=counters,
                    steps_by_node_id=steps_by_node_id,
                )
                if result.get("has_failure"):
                    return result
            return {"has_failure": False, "status": "success"}

        # Single step execution
        return await self._execute_single_step(
            step=step,
            node_results=node_results,
            runtime_type=runtime_type,
            runtime_config=runtime_config,
            pipeline_id=pipeline_id,
            use_v2=use_v2,
            source_node_ids=source_node_ids,
            stage_name_ref=stage_name_ref,
            counters=counters,
            steps_by_node_id=steps_by_node_id,
        )

    async def _execute_single_step(
        self,
        step: dict[str, Any],
        node_results: dict[str, Any],
        runtime_type: str,
        runtime_config: dict[str, Any],
        pipeline_id: str,
        use_v2: bool,
        source_node_ids: list[str],
        stage_name_ref: dict[str, str],
        counters: dict[str, int],
        steps_by_node_id: dict[str, dict[str, Any]],
    ) -> dict[str, Any]:
        """Execute a single execution plan step."""
        node_id = step["node_id"]

        # ── Pause check: block before dispatching activity ────────────────
        if self._paused:
            await workflow.wait_condition(
                lambda: not self._paused or self._cancelled
            )

        if self._cancelled:
            return {"has_failure": True, "status": "cancelled"}

        step_type = step.get("step_type", "sql")

        # ── SOURCE ────────────────────────────────────────────────────────
        if step_type == "source":
            try:
                result = await self._execute_source_node(
                    step, runtime_type, runtime_config, pipeline_id, use_v2
                )
                node_results[node_id] = result
                if result.get("stage_name"):
                    stage_name_ref["value"] = result["stage_name"]
                elif step.get("stage_name"):
                    stage_name_ref["value"] = stage_name_ref["value"] or step["stage_name"]
                rows = result.get("rows_extracted", 0)
                self._log(
                    "source_complete",
                    f"{self._node_label(step)} — Extraction complete "
                    f"({self._format_count(rows)} rows)",
                    node_name=step.get("node_name"),
                    node_id=node_id,
                )
                return {"has_failure": False, "status": "success"}
            except Exception as e:
                error_desc, full_error = self._format_error(str(e), step)
                node_results[node_id] = {"status": "failed", "error": str(e)}
                self._log(
                    "source_failed",
                    f"{self._node_label(step)} — Failed: {error_desc}",
                    level="error",
                    node_name=step.get("node_name"),
                    node_id=node_id,
                    error=full_error,
                )
                return {"has_failure": True, "status": "failed"}

        # ── CODE EXECUTION (SQL, Python, Java, etc.) ──────────────────────
        if step_type in ("sql", "python_snowpark", "python", "java", "scala", "code"):
            node_name = step.get("node_name") or node_id
            language = step.get("language", "sql")
            counters[language] = counters.get(language, -1) + 1
            activity_name = f"{node_name} [{language}] #{counters[language]}"

            # Log bridge steps if present
            for bridge_step in step.get("bridge_steps", []):
                role = bridge_step.get("role", "")
                name = bridge_step.get("name", "")
                ref = bridge_step.get("ref", "")
                if role == "source":
                    self._log("bridge_read", f"{name} — Reading from {ref}", node_name=name)
                elif role == "transform":
                    self._log("bridge_transform", f"{name} — Applying transform", node_name=name)
                elif role == "sink":
                    self._log("bridge_write", f"{name} — Writing to {ref}", node_name=name)

            sub_node_steps = step.get("sub_node_steps", [])

            self._log(
                "sql_start",
                f'"{node_name}" — Running...',
                node_name=node_name,
                node_id=node_id,
            )

            if sub_node_steps:
                for sub_step in sub_node_steps:
                    sub_name = sub_step.get("node_name", "")
                    sub_id = sub_step.get("node_id", "")
                    self._log(
                        "sql_start",
                        f'"{sub_name}" — Running...',
                        node_name=sub_name,
                        node_id=sub_id,
                    )

            try:
                if use_v2:
                    result = await workflow.execute_activity(
                        "execute_node_code",
                        {
                            "node_id": node_id,
                            "node_name": node_name,
                            "code": step["code"],
                            "language": language,
                            "runtime_type": runtime_type,
                            "runtime_config": runtime_config,
                            "source_table": step.get("source_table", ""),
                            "target_table": step.get("target_table", ""),
                            "write_mode": step.get("write_mode", "overwrite"),
                            "post_processing": step.get("post_processing", {}),
                            "timeout_seconds": step.get("timeout_seconds", 60),
                            "s3_credential_id": step.get("s3_credential_id", ""),
                        },
                        activity_id=activity_name,
                        start_to_close_timeout=timedelta(minutes=30),
                        retry_policy=RetryPolicy(maximum_attempts=2),
                    )
                else:
                    result = await self._execute_code_legacy(
                        step, node_id, node_name, language,
                        runtime_type, runtime_config, activity_name,
                    )

                node_results[node_id] = result

                if result.get("status") == "failed":
                    error_msg = result.get("error", "Unknown error")
                    error_desc, full_error = self._format_error(error_msg, step)
                    self._log(
                        "sql_failed",
                        f'"{node_name}" — Failed: {error_desc}',
                        level="error",
                        node_name=node_name,
                        node_id=node_id,
                        error=full_error,
                    )
                    return {"has_failure": True, "status": "failed"}

                # Log variable results if present
                var_results = result.get("variable_results", {})
                if var_results:
                    var_summary = ", ".join(
                        f"{k}=[{len(v)} rows]" if isinstance(v, list)
                        else f"{k}={v.get('value', '?') if isinstance(v, dict) else v}"
                        for k, v in var_results.items()
                    )
                    self._log(
                        "post_processing",
                        f'"{node_name}" — Variables: {var_summary}',
                        node_name=node_name,
                        node_id=node_id,
                    )
                rows_written = result.get("rows_written", 0)
                if rows_written:
                    self._log(
                        "post_processing",
                        f'"{node_name}" — {rows_written:,} rows written',
                        node_name=node_name,
                        node_id=node_id,
                    )
                self._log(
                    "sql_complete",
                    f'"{node_name}" — Completed successfully',
                    node_name=node_name,
                    node_id=node_id,
                )
                if sub_node_steps:
                    for sub_step in sub_node_steps:
                        sub_name = sub_step.get("node_name", "")
                        sub_id = sub_step.get("node_id", "")
                        self._log(
                            "sql_complete",
                            f'"{sub_name}" — Completed successfully',
                            node_name=sub_name,
                            node_id=sub_id,
                        )
                return {"has_failure": False, "status": "success"}

            except Exception as e:
                error_desc, full_error = self._format_error(str(e), step)
                node_results[node_id] = {"status": "failed", "error": str(e)}
                self._log(
                    "sql_failed",
                    f'"{node_name}" — Failed: {error_desc}',
                    level="error",
                    node_name=node_name,
                    node_id=node_id,
                    error=full_error,
                )
                return {"has_failure": True, "status": "failed"}

        # ── MAPPING ───────────────────────────────────────────────────────
        if step_type == "mapping":
            node_name = step.get("node_name", node_id)
            target_table = step.get("target_table", "")
            column_mappings = step.get("column_mappings", [])

            if not target_table:
                self._log(
                    "mapping_skipped",
                    f"{self._node_label(step)} — No target_table configured",
                    level="warning",
                    node_name=node_name,
                    node_id=node_id,
                )
                return {"has_failure": False, "status": "skipped"}

            self._log(
                "mapping_start",
                f'"{node_name}" — Loading data into {target_table}...',
                node_name=node_name,
                node_id=node_id,
            )

            try:
                # Build a mini execution_plan for the mapping helper
                execution_plan = list(steps_by_node_id.values())
                result = await self._execute_mapping_node(
                    step, node_id, node_name, target_table, column_mappings,
                    runtime_type, runtime_config, stage_name_ref["value"],
                    source_node_ids, node_results, execution_plan,
                )
                node_results[node_id] = result
                rows_loaded = result.get("rows_loaded", 0)
                self._log(
                    "mapping_complete",
                    f'"{node_name}" — Completed successfully '
                    f"({self._format_count(rows_loaded)} rows loaded)",
                    node_name=node_name,
                    node_id=node_id,
                )
                return {"has_failure": False, "status": "success"}
            except Exception as e:
                error_msg = str(
                    getattr(e, "cause", None)
                    or getattr(e, "message", None)
                    or e
                )
                error_desc, full_error = self._format_error(error_msg, step)
                node_results[node_id] = {"status": "failed", "error": error_msg}
                self._log(
                    "mapping_failed",
                    f'"{node_name}" — Failed: {error_desc}',
                    level="error",
                    node_name=node_name,
                    node_id=node_id,
                    error=full_error,
                )
                return {"has_failure": True, "status": "failed"}

        # Unknown step_type — skip
        self._log(
            "step_skipped",
            f"Node {node_id[:8]} has unknown step_type: {step_type}",
            level="warning",
            node_id=node_id,
        )
        return {"has_failure": False, "status": "skipped"}

    # ─── Source Node Execution (multi-batch) ──────────────────────────────

    async def _execute_source_node(
        self,
        source_cfg: dict[str, Any],
        runtime_type: str,
        runtime_config: dict[str, Any],
        pipeline_id: str,
        use_v2: bool = True,
    ) -> dict[str, Any]:
        """Execute a single source node: ensure stage → extract batches → load → cleanup."""
        _node_label = source_cfg.get("node_name") or source_cfg.get("table_name") or "Source"
        stage_name = source_cfg["stage_name"]
        target_table = source_cfg["target_table"]
        node_id = source_cfg["node_id"]

        self._log(
            "source_start",
            f'"{_node_label}" — Extracting data from '
            f"{source_cfg['schema_name']}.{source_cfg['table_name']}...",
            node_name=source_cfg.get("node_name"),
            node_id=node_id,
        )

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
        self._log("stage_setup", f"Preparing storage for data transfer")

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
        self._log("estimate", f"Source contains approximately {estimated_rows:,} rows")
        self._progress["estimated_rows"] = estimated_rows

        # 3. Extract with intelligent strategy selection
        #
        # Strategy based on estimated row count:
        # - Small (<= batch_size): Single extraction, no splitting needed
        # - Medium (batch_size to 10M): Single extraction with ConnectorX partitions
        # - Large (>10M): Range-based parallel activities
        #
        # State Management & Fault Tolerance:
        # - Each extraction activity is idempotent (deterministic file names)
        # - Temporal retries failed activities with exponential backoff
        # - Pipelined staging overlaps with extraction for throughput
        # - Progress is tracked in workflow state (survives worker crashes)
        # - Cancellation is checked between batches for graceful shutdown

        batch_size = source_cfg["batch_size"]
        cursor_column = source_cfg.get("cursor_column")
        custom_query = source_cfg.get("custom_query", "")

        # Determine extraction strategy
        partition_num = 1
        if estimated_rows > 5_000_000 and cursor_column:
            # Large table with indexed column — use ConnectorX parallel partitions
            partition_num = min(8, max(2, estimated_rows // 5_000_000))
            self._log(
                "strategy",
                f"Using parallel processing ({partition_num} streams) for faster extraction",
            )
        elif estimated_rows > 1_000_000:
            # Medium table — let ConnectorX use 2 partitions if possible
            if cursor_column:
                partition_num = 2

        # Pre-calculate estimated total batches for progress reporting
        estimated_batches = max(1, (estimated_rows + batch_size - 1) // batch_size) if estimated_rows > 0 and batch_size > 0 else None

        batch_num = 0
        total_rows = 0
        total_bytes = 0
        pending_stage_task = None  # Pipelined: stage previous while extracting next

        while not self._cancelled:
            # Emit progress log BEFORE the activity starts so the UI is never blank
            progress_msg = f"Extracting batch {batch_num + 1}"
            if estimated_batches and estimated_batches > 1:
                progress_msg += f"/{estimated_batches}"
            if total_rows > 0:
                progress_msg += f" ({self._format_count(total_rows)} rows so far)"
            self._log(
                "batch_extracting",
                progress_msg,
                node_name=source_cfg.get("node_name"),
                node_id=node_id,
            )

            if use_v2:
                # V2: Polars + ConnectorX extraction → Parquet → stage (pipelined)
                file_result = await workflow.execute_activity(
                    "extract_batch_to_file",
                    {
                        "source_config": source_cfg["source_config"],
                        "connector_type": source_cfg["connector_type"],
                        "schema_name": source_cfg["schema_name"],
                        "table_name": source_cfg["table_name"],
                        "batch_size": batch_size,
                        "cursor_column": cursor_column,
                        "batch_num": batch_num,
                        "pipeline_id": pipeline_id[:8],
                        "custom_query": custom_query,
                        "partition_num": partition_num,
                        "max_rows": None,
                    },
                    activity_id=f"{_node_label} — Extract Batch {batch_num}",
                    start_to_close_timeout=timedelta(hours=3),
                    heartbeat_timeout=timedelta(minutes=30),
                    retry_policy=RetryPolicy(
                        maximum_attempts=source_cfg.get("max_retries", 3),
                        initial_interval=timedelta(seconds=5),
                        backoff_coefficient=2.0,
                        maximum_interval=timedelta(seconds=60),
                    ),
                )

                if file_result.get("is_empty"):
                    # Wait for any pending stage to complete before declaring done
                    if pending_stage_task is not None:
                        await pending_stage_task
                    self._log(
                        "extract_done",
                        f"Data extracted: {total_rows:,} rows in {batch_num} batch{'es' if batch_num > 1 else ''}",
                    )
                    break

                # Wait for previous staging to finish before starting new one
                # (prevents unbounded file accumulation on disk)
                if pending_stage_task is not None:
                    await pending_stage_task

                # Start staging this batch (runs in parallel with next extraction)
                pending_stage_task = workflow.execute_activity(
                    "stage_batch_file",
                    {
                        "file_path": file_result["file_path"],
                        "file_name": file_result["file_name"],
                        "stage_name": stage_name,
                        "runtime_type": runtime_type,
                        "runtime_config": runtime_config,
                    },
                    activity_id=f"{_node_label} — Stage Batch {batch_num}",
                    start_to_close_timeout=timedelta(minutes=30),
                    retry_policy=RetryPolicy(
                        maximum_attempts=3,
                        initial_interval=timedelta(seconds=5),
                        backoff_coefficient=2.0,
                        maximum_interval=timedelta(seconds=30),
                    ),
                )

                total_rows += file_result.get("row_count", 0)
                total_bytes += file_result.get("size_bytes", 0)

                # For single-batch extraction (ConnectorX reads entire query at once),
                # we're done after the first batch — no cursor-based iteration needed.
                # The activity returns all rows from the query in one shot.
                # Break after first successful extraction for non-paginated queries.
                if not source_cfg.get("paginated", False):
                    # Wait for staging to complete
                    if pending_stage_task is not None:
                        await pending_stage_task
                    self._log(
                        "extract_done",
                        f"Data extracted: {total_rows:,} rows",
                    )
                    batch_num += 1
                    break

            else:
                # V1 legacy: single combined activity
                batch_result = await workflow.execute_activity(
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
                        f"Data extracted: {total_rows:,} rows in {batch_num} batch{'es' if batch_num > 1 else ''}",
                    )
                    break

                total_rows += batch_result.get("row_count", 0)
                total_bytes += batch_result.get("size_bytes", 0)
                cursor_state = batch_result.get("cursor_state")

            self._log(
                "batch_staged",
                f"{self._node_label(source_cfg)} — {self._format_count(total_rows)} rows processed so far",
                node_name=source_cfg.get("node_name"),
                node_id=node_id,
            )
            self._progress.update({
                "batch_num": batch_num,
                "estimated_batches": estimated_batches,
                "total_rows": total_rows,
                "total_bytes": total_bytes,
            })
            batch_num += 1

        # 4. Load from stage to target
        if total_rows > 0 and not self._cancelled and target_table:
            self._log("load_start", f"Loading {total_rows:,} rows into {target_table}...")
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
                    f"Failed to load data into {target_table}: {error_desc}",
                    level="error",
                    node_name=source_cfg.get("node_name"),
                    node_id=node_id,
                    error=full_error,
                )
                raise RuntimeError(f"Load failed: {error_msg}")
            elif load_status == "partial":
                error_msg = load_result.get("error", "")
                self._log(
                    "load_partial",
                    f"Partially loaded into {target_table}: "
                    f"{rows_loaded:,} of {total_rows:,} rows. Some rows had errors.",
                    level="warning",
                )
                raise RuntimeError(
                    f"Partial load: only {rows_loaded} of "
                    f"{total_rows} rows loaded. {error_msg}"
                )
            else:
                self._log(
                    "load_complete",
                    f"Loaded {rows_loaded:,} rows into {target_table}",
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
            self._log("stage_cleanup", f"Temporary storage cleaned up")
        elif total_rows > 0 and not self._cancelled and not target_table:
            self._log(
                "load_skipped",
                f"Data staged for downstream processing (no direct target configured).",
            )

        return {
            "status": "success",
            "rows_extracted": total_rows,
            "batches_completed": batch_num,
            "bytes_staged": total_bytes,
            "target_table": target_table,
            "stage_name": stage_name,
        }

    # ─── Mapping Node Execution ───────────────────────────────────────────

    async def _execute_mapping_node(
        self,
        mapping_cfg: dict[str, Any],
        node_id: str,
        node_name: str,
        target_table: str,
        column_mappings: list,
        runtime_type: str,
        runtime_config: dict[str, Any],
        stage_name: str,
        source_node_ids: list[str],
        node_results: dict[str, Any],
        execution_plan: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """Execute a mapping node — either via COPY INTO or INSERT INTO SELECT."""

        # Check for S3 Load upstream
        s3_stage_name = mapping_cfg.get("s3_stage_name", "")
        if s3_stage_name:
            s3_stage_db = mapping_cfg.get("s3_stage_database", "")
            s3_stage_sch = mapping_cfg.get("s3_stage_schema", "PUBLIC")
            s3_file_format = mapping_cfg.get("s3_file_format", "parquet")
            s3_prefix = mapping_cfg.get("s3_prefix", "")

            if s3_stage_db and s3_stage_sch:
                fq_stage = f'"{s3_stage_db}"."{s3_stage_sch}"."{s3_stage_name}"'
            elif s3_stage_sch:
                fq_stage = f'"{s3_stage_sch}"."{s3_stage_name}"'
            else:
                fq_stage = s3_stage_name

            if s3_prefix:
                fq_stage = f"{fq_stage}/{s3_prefix}"

            result = await workflow.execute_activity(
                "load_to_target",
                {
                    "stage_name": fq_stage,
                    "target_table": target_table,
                    "file_format": s3_file_format,
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                    "total_rows": 0,
                    "column_mappings": column_mappings,
                },
                activity_id=f"{node_name} — Load to Target",
                start_to_close_timeout=timedelta(minutes=30),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )
            if result.get("status") == "failed":
                raise RuntimeError(result.get("error", "Load failed"))
            return {"status": "success", "rows_loaded": result.get("rows_loaded", 0)}

        # Resolve stage_name from source results if not set
        _resolved_stage = stage_name
        if not _resolved_stage:
            for src_nid in source_node_ids:
                _r = node_results.get(src_nid, {})
                if _r.get("stage_name"):
                    _resolved_stage = _r["stage_name"]
                    break
            if not _resolved_stage:
                _resolved_stage = next(
                    (s["stage_name"] for s in execution_plan
                     if s.get("step_type") == "source" and s.get("stage_name")),
                    "",
                )

        if not _resolved_stage:
            # No stage: direct INSERT INTO ... SELECT
            source_table = mapping_cfg.get("source_table", "")
            if not source_table:
                raise ValueError(f"No source_table for mapping node {node_id}")

            # Create table if not exists
            await workflow.execute_activity(
                "execute_node_code",
                {
                    "node_id": f"{node_id}::create",
                    "node_name": f"{node_name} (create)",
                    "code": f"CREATE TABLE IF NOT EXISTS {target_table} AS "
                            f"SELECT * FROM {source_table} WHERE 1=0;",
                    "language": "sql",
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                },
                start_to_close_timeout=timedelta(minutes=5),
                retry_policy=RetryPolicy(maximum_attempts=1),
            )

            # Build INSERT SQL
            if column_mappings:
                sel = ", ".join(
                    m.get("sourceColumn", m.get("source_column", "*"))
                    for m in column_mappings
                )
                tgt = ", ".join(
                    m.get("targetColumn", m.get("target_column", ""))
                    for m in column_mappings
                )
                ins_sql = f"INSERT INTO {target_table} ({tgt})\nSELECT {sel} FROM {source_table};"
            else:
                ins_sql = f"INSERT INTO {target_table}\nSELECT * FROM {source_table};"

            result = await workflow.execute_activity(
                "execute_node_code",
                {
                    "node_id": node_id,
                    "node_name": node_name,
                    "code": ins_sql,
                    "language": "sql",
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                },
                start_to_close_timeout=timedelta(minutes=30),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )
            return {"status": "success", "rows_loaded": result.get("rows_loaded", 0)}
        else:
            # Stage available: COPY INTO via load_to_target
            src_rows = node_results.get(
                source_node_ids[0] if source_node_ids else "", {}
            ).get("rows_extracted", 0)

            result = await workflow.execute_activity(
                "load_to_target",
                {
                    "stage_name": _resolved_stage,
                    "target_table": target_table,
                    "file_format": "parquet",
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                    "total_rows": src_rows,
                    "column_mappings": column_mappings,
                },
                activity_id=f"{node_name} — Load to Target",
                start_to_close_timeout=timedelta(minutes=30),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )
            if result.get("status") == "failed":
                raise RuntimeError(result.get("error", "Load failed"))
            return {"status": "success", "rows_loaded": result.get("rows_loaded", 0)}

    # ─── Legacy Code Execution (V1 fallback) ──────────────────────────────

    async def _execute_code_legacy(
        self,
        step: dict[str, Any],
        node_id: str,
        node_name: str,
        language: str,
        runtime_type: str,
        runtime_config: dict[str, Any],
        activity_name: str,
    ) -> dict[str, Any]:
        """Dispatch to old per-language activities (for in-flight workflow compat)."""
        if language in ("python_snowpark", "python_pyspark", "python_dataframe"):
            return await workflow.execute_activity(
                "execute_python_snowpark",
                {
                    "node_id": node_id,
                    "node_name": node_name,
                    "code": step["code"],
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                    "source_table": step.get("source_table", ""),
                    "target_table": step.get("target_table", ""),
                    "write_mode": step.get("write_mode", "overwrite"),
                },
                activity_id=activity_name,
                start_to_close_timeout=timedelta(minutes=30),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )
        elif language in ("python", "python_restricted"):
            return await workflow.execute_activity(
                "execute_python_node",
                step,
                activity_id=activity_name,
                start_to_close_timeout=timedelta(minutes=10),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )
        else:
            # Default: SQL execution via legacy activity
            return await workflow.execute_activity(
                "execute_sql_node",
                {
                    "node_id": node_id,
                    "code": step["code"],
                    "runtime_type": runtime_type,
                    "runtime_config": runtime_config,
                    "target_table": step.get("target_table", ""),
                    "post_processing": step.get("post_processing", {}),
                    "s3_credential_id": step.get("s3_credential_id", ""),
                },
                activity_id=activity_name,
                start_to_close_timeout=timedelta(minutes=30),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )

    # ─── Internal Helpers ─────────────────────────────────────────────────

    def _format_error(
        self, error: str | None, node_cfg: dict[str, Any]
    ) -> tuple[str, str]:
        """Format an error for log messages. Returns (short_desc, full_error)."""
        if not error or not error.strip():
            error_desc = "Unknown error"
        else:
            error_desc = error.strip()

        # Enrich missing column errors with source table context
        source_table = node_cfg.get("source_table", "")
        if source_table:
            missing_col_patterns = [
                r"column\s+['\"]?(\w+)['\"]?\s+not\s+found",
                r"invalid\s+identifier\s+['\"]?(\w+)['\"]?",
                r"unknown\s+column\s+['\"]?(\w+)['\"]?",
            ]
            for pattern in missing_col_patterns:
                match = re.search(pattern, error_desc, re.IGNORECASE)
                if match:
                    col_name = match.group(1)
                    if source_table not in error_desc:
                        error_desc = (
                            f"{error_desc} (column: {col_name}, "
                            f"source table: {source_table})"
                        )
                    break

        return error_desc[:1024], error_desc[:2048]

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
            "node_id": node_id,
        }
        if error is not None and level == "error":
            entry["error"] = error
        self._logs.append(entry)
        workflow.logger.info("[%s] %s", stage, message)

    def _node_label(self, node_cfg: dict[str, Any]) -> str:
        """Return a formatted label for log messages."""
        if node_cfg.get("node_name"):
            return f'"{node_cfg["node_name"]}"'
        return f'[{node_cfg["node_id"][:8]}]'

    def _format_count(self, value: int) -> str:
        """Format an integer with comma separators for values >= 1000."""
        if value >= 1000:
            return f"{value:,}"
        return str(value)
