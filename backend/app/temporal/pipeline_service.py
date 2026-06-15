"""
TemporalPipelineService — bridges the FastAPI API layer with Temporal workflows.

Like the ref-project's CDCService:
- start_pipeline_execution(): Creates TransferRun, resolves config, starts workflow, returns immediately
- get_workflow_logs(): Queries running workflow for real-time logs
- get_workflow_progress(): Queries running workflow for progress
- get_workflow_status(): Describes workflow execution state
- cancel_workflow(): Signals workflow to stop
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session
from temporalio.client import WorkflowExecutionStatus

from app.models.pipelines import Pipeline
from app.services.pipelines.run_lifecycle import RunLifecycle
from app.services.pipelines.credential_resolver import resolve_source
from app.temporal.client import get_temporal_client
from app.temporal.task_queues import PIPELINE_EXTRACTION_QUEUE
from app.temporal.workflows.pipeline_extraction import PipelineExtractionWorkflow

logger = logging.getLogger(__name__)

STAGE_NAME_TEMPLATE = "pipeline_{pipeline_id}_extract"

# ── Bridge node type constants ────────────────────────────────────────────────
BRIDGE_INPUT_TYPES = ("table-input", "multi-table-input")
BRIDGE_OUTPUT_TYPES = ("table-output", "rewrite-table", "table-update")
BRIDGE_TYPES = BRIDGE_INPUT_TYPES + BRIDGE_OUTPUT_TYPES

# ── SQL stub patterns that must never be executed ─────────────────────────────
_SQL_STUB_MARKERS = frozenset({
    "SELECT 1",
    "-- custom node",
    "-- ddl node",
    "-- sql node",
    "-- transform-pipeline node",
    "-- run-transformation node",
    "transform_pipeline",
})

# ── Snowpark Python call patterns ─────────────────────────────────────────────
_SNOWPARK_CALL_PATTERNS = (
    "df.with_column(", "df.filter(", "df.select(", "df.drop(",
    "df.sort(", "df.join(", "df.agg(", "df.write.",
    "session.table(", "session.sql(", "session.create_dataframe(",
    ".save_as_table(", ".to_pandas()", ".collect()",
    "result = df.", "result=df.",
)


def _is_sql_stub(code: str) -> bool:
    """Return True if `code` is an auto-generated placeholder that should not execute."""
    if not code or not code.strip():
        return True
    return any(marker in code for marker in _SQL_STUB_MARKERS)


def _resolve_node_language(node_cfg: dict, comp_cfg: dict) -> str:
    """
    Return the authoritative code language ('sql' | 'python') for a node.

    Priority: node draft config > component config > default 'sql'.
    Normalises common aliases (Python, py → python; SQL, sql → sql).
    Also checks scriptCode.language for custom:script nodes.
    """
    raw = (
        node_cfg.get("codeLanguage") or node_cfg.get("language")
        or comp_cfg.get("codeLanguage") or comp_cfg.get("language")
        or ""
    ).lower().strip()

    # Check scriptCode.language (custom:script nodes store language there)
    if not raw:
        for cfg in (node_cfg, comp_cfg):
            script_code = cfg.get("scriptCode") or cfg.get("script_code") or {}
            if isinstance(script_code, dict):
                script_lang = (script_code.get("language") or "").lower().strip()
                if script_lang:
                    raw = script_lang
                    break

    if not raw:
        raw = "sql"

    return "python" if raw in ("python", "py", "snowpark") else "sql"


def _resolve_node_code(
    node_def: dict,
    component: Any,
    expected_language: str = "sql",
) -> str:
    """
    Resolve the executable code for a node with full fallback chain.

    Priority (highest first):
      1. component.code when code_modified=True — user hand-edited code in Files view
      2. component.config["code"]  — user-typed code saved via the sidebar
      3. component.config["scriptCode"]["code"] — custom:script nodes
      4. node draft config["code"] / config["sql"]
      5. node draft config["scriptCode"]["code"] — custom:script nodes
      6. component.code            — auto-generated or file-editor code
                                     (rejected if it's a known SQL stub AND
                                      expected_language is 'python')

    Returns an empty string when no usable code is found.
    """
    node_cfg  = node_def.get("config", {}) if node_def else {}
    comp_cfg  = (component.config or {}) if component else {}

    # 1. User hand-edited code (code_modified flag is True) — highest priority
    if component and getattr(component, "code_modified", False):
        comp_code = (getattr(component, "code", None) or "").strip()
        if comp_code and not _is_sql_stub(comp_code):
            return comp_code

    # 2. User-typed code in component.config (highest fidelity after user edits)
    code = (comp_cfg.get("code") or "").strip()
    if code and not _is_sql_stub(code):
        return code

    # 3. scriptCode.code in component config (custom:script nodes)
    for cfg in (comp_cfg, node_cfg):
        script_code = cfg.get("scriptCode") or cfg.get("script_code") or {}
        if isinstance(script_code, dict):
            sc_code = (script_code.get("code") or "").strip()
            if sc_code and not _is_sql_stub(sc_code):
                return sc_code

    # 4. Draft node config inline code
    code = (node_cfg.get("code") or node_cfg.get("sql") or "").strip()
    if code and not _is_sql_stub(code):
        return code

    # 5. component.code (files view / auto-generated)
    comp_code = (getattr(component, "code", None) or "").strip()
    if comp_code:
        # Reject SQL stubs when the node is expected to contain Python
        if expected_language == "python" and _is_sql_stub(comp_code):
            return ""
        if not _is_sql_stub(comp_code):
            return comp_code

    return ""


def _is_python_node(node_def: dict, component: Any) -> bool:
    """
    Return True when a node should execute as Python/Snowpark rather than SQL.

    Detects Python by:
      1. Explicit codeLanguage / language / scriptCode.language set to 'python'
      2. Saved code contains Snowpark API patterns (df.with_column, etc.)
    """
    node_cfg = node_def.get("config", {}) if node_def else {}
    comp_cfg = (component.config or {}) if component else {}

    if _resolve_node_language(node_cfg, comp_cfg) == "python":
        return True

    # Collect all possible code sources (including scriptCode.code for Script nodes)
    code_sources = [
        comp_cfg.get("code", ""),
        node_cfg.get("code", ""),
        getattr(component, "code", "") or "",
    ]
    # Also check scriptCode.code for custom:script nodes
    for cfg in (node_cfg, comp_cfg):
        script_code = cfg.get("scriptCode") or cfg.get("script_code") or {}
        if isinstance(script_code, dict):
            code_sources.append(script_code.get("code", ""))

    # Heuristic: detect Snowpark patterns in any saved code
    for source in code_sources:
        if source and any(pat in source for pat in _SNOWPARK_CALL_PATTERNS):
            return True

    return False


def _quote(name: str) -> str:
    """Quote a SQL identifier to preserve case and handle reserved words."""
    if not name:
        return name
    if name.startswith('"') and name.endswith('"'):
        return name
    return f'"{name}"'


def _is_mapping_node(node_def: dict, component_map: dict) -> bool:
    """Return True if node_def represents a mapping node (by type or config)."""
    if node_def.get("type") == "mapping":
        return True
    comp = component_map.get(node_def.get("id", ""))
    return bool(comp and comp.config and comp.config.get("mappingConfig"))


def _build_write_sql(
    runtime_provider,
    output_type: str,
    write_mode: str,
    target: str,
    select_sql: str,
    order_by: str = "",
) -> list[dict]:
    """
    Generate write statement(s) for a bridge output node.

    Delegates to runtime_provider.build_table_write_sql() when available.
    Falls back to RuntimeProviderBase default logic otherwise.
    """
    if runtime_provider is not None:
        try:
            return runtime_provider.build_table_write_sql(
                output_type=output_type,
                write_mode=write_mode,
                target_table=target,
                select_sql=select_sql,
                order_by=order_by,
            )
        except NotImplementedError:
            pass

    from app.services.runtimes.base import RuntimeProviderBase
    _base = RuntimeProviderBase.__new__(RuntimeProviderBase)
    return _base.build_table_write_sql(
        output_type=output_type,
        write_mode=write_mode,
        target_table=target,
        select_sql=select_sql,
        order_by=order_by,
    )


class TemporalPipelineService:
    """Service for managing pipeline execution via Temporal workflows."""

    async def start_pipeline_execution(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        actor_id: UUID,
        mode: str = "run",
        force: bool = False,
        initial_metrics: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Full pipeline execution entry point.

        1. Concurrency check
        2. Create TransferRun (status=running)
        3. Resolve pipeline nodes, runtime, source connections
        4. Start Temporal workflow (fire-and-forget)
        5. Return immediately with run_id + workflow_id

        The workflow handles everything else asynchronously.
        """
        # ─── 1. Concurrency check + TransferRun creation ────────────────────
        transfer_run = await RunLifecycle().prepare(
            db, pipeline_id, workspace_id, self.get_workflow_status,
            mode=mode, force=force, initial_metrics=initial_metrics,
        )

        is_dry_run = (transfer_run.mode == "dry_run")
        dry_run_row_limit = (transfer_run.metrics or {}).get("row_limit", 1)

        # Extract retry-from-failed metadata (if retrying from a specific step)
        skip_completed_node_ids: list[str] = (initial_metrics or {}).get("skipped_node_ids", [])

        # ─── 3. Resolve pipeline config ──────────────────────────────────
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        # Resolve runtime
        from app.services.runtimes.resolver import resolve_runtime
        runtime = resolve_runtime(db, pipeline_id, workspace_id)

        # Get active draft and nodes
        active_draft = pipeline.drafts[-1] if pipeline.drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        # ─── Component Orchestrator (default execution path) ─────────────
        # All pipelines use the component-driven orchestration.
        logger.info(
            "[pipeline-service] Pipeline %s — using ComponentOrchestrator",
            str(pipeline_id)[:8],
        )
        return await self._start_component_orchestration(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            transfer_run=transfer_run,
            runtime=runtime,
            is_dry_run=is_dry_run,
            dry_run_row_limit=dry_run_row_limit,
            skip_completed_node_ids=skip_completed_node_ids,
        )


    # ─── Single-Node Execution ─────────────────────────────────────────────

    async def start_single_node_execution(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        actor_id: UUID,
        node_id: str,
    ) -> dict[str, Any]:
        """
        Execute a single pipeline node via Temporal workflow.

        Creates a TransferRun, starts a Temporal workflow with target_node_id
        to limit execution to the single node, and returns immediately.
        The SSE log stream polls the workflow for real-time logs.

        Used by the "Run Node" button in the frontend and DDL execution paths.
        """

        # 1. Create TransferRun for single-node execution
        transfer_run = await RunLifecycle().prepare(
            db, pipeline_id, workspace_id, self.get_workflow_status,
            mode="run", force=True,
            initial_metrics={"target_node_id": node_id, "execution_mode": "single_node"},
        )

        run_id = str(transfer_run.id)

        # 2. Resolve pipeline
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        # 3. Resolve runtime
        from app.services.runtimes.resolver import resolve_runtime
        runtime = resolve_runtime(db, pipeline_id, workspace_id)

        # 4. Start Temporal workflow for single-node execution
        # Uses the same PipelineExtractionWorkflow with execution_mode="component_orchestrator"
        # and target_node_id to limit execution to a single node.
        # This gives us real-time SSE log streaming via workflow queries for free.
        stage_name = f"pipeline_{str(pipeline_id)[:8]}_node_{node_id[:8]}"

        workflow_params = {
            "pipeline_id": str(pipeline_id),
            "workspace_id": str(workspace_id),
            "transfer_run_id": run_id,
            "runtime_type": runtime.runtime_type if runtime else "",
            "runtime_config": runtime.config if runtime else {},
            "is_dry_run": False,
            "dry_run_row_limit": 0,
            "stage_name": stage_name,
            "execution_mode": "component_orchestrator",
            "target_node_id": node_id,
        }

        workflow_id = f"single-node-{pipeline_id}-{node_id[:12]}-{run_id[:8]}"

        client = await get_temporal_client()
        await client.start_workflow(
            PipelineExtractionWorkflow.run,
            workflow_params,
            id=workflow_id,
            task_queue=PIPELINE_EXTRACTION_QUEUE,
            execution_timeout=timedelta(hours=1),
            run_timeout=timedelta(hours=1),
        )

        # Update TransferRun with workflow ID so SSE endpoint can poll it
        transfer_run.metrics = {
            **(transfer_run.metrics or {}),
            "workflow_id": workflow_id,
            "execution_mode": "component_orchestrator",
            "target_node_id": node_id,
        }
        db.flush()

        logger.info(
            "[single-node] Started workflow %s for node %s in pipeline %s",
            workflow_id, node_id[:8], str(pipeline_id)[:8],
        )

        return {
            "run_id": run_id,
            "transfer_run_id": run_id,
            "workflow_id": workflow_id,
            "status": "running",
            "execution_mode": "single_node",
            "node_id": node_id,
        }

    # ─── Component Orchestrator Integration ───────────────────────────────

    async def _start_component_orchestration(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        transfer_run: Any,
        runtime: Any,
        is_dry_run: bool = False,
        dry_run_row_limit: int = 1,
        skip_completed_node_ids: list[str] | None = None,
    ) -> dict[str, Any]:
        """
        Execute pipeline via ComponentOrchestrator (new component-driven path).

        Starts a Temporal workflow that uses the execute_component activity
        for each node, with parquet files as intermediate handoff.

        When skip_completed_node_ids is provided (retry-from-failed), the
        workflow will skip those nodes and resume from the failed step.
        """
        from app.services.pipelines.component_orchestrator import ComponentOrchestrator

        run_id = str(transfer_run.id)
        stage_name = f"pipeline_{str(pipeline_id)[:8]}_stage"

        # Build workflow params for the component orchestration workflow
        workflow_params = {
            "pipeline_id": str(pipeline_id),
            "workspace_id": str(workspace_id),
            "transfer_run_id": run_id,
            "runtime_type": runtime.runtime_type if runtime else "",
            "runtime_config": runtime.config if runtime else {},
            "is_dry_run": is_dry_run,
            "dry_run_row_limit": dry_run_row_limit,
            "stage_name": stage_name,
            "execution_mode": "component_orchestrator",
        }

        # Pass skip list for retry-from-failed
        if skip_completed_node_ids:
            workflow_params["skip_completed_node_ids"] = skip_completed_node_ids

        # Start Temporal workflow
        workflow_id = f"component-pipeline-{pipeline_id}-{run_id[:8]}"

        try:
            client = await get_temporal_client()
            handle = await client.start_workflow(
                PipelineExtractionWorkflow.run,
                workflow_params,
                id=workflow_id,
                task_queue=PIPELINE_EXTRACTION_QUEUE,
                execution_timeout=timedelta(hours=4),
                run_timeout=timedelta(hours=4),
            )

            # Update TransferRun with workflow ID.
            # Credentials are NOT stored here — the pause endpoint re-resolves
            # them via resolve_runtime(runner_id, workspace_id) at pause time.
            transfer_run.metrics = {
                **(transfer_run.metrics or {}),
                "workflow_id": workflow_id,
                "execution_mode": "component_orchestrator",
            }
            db.flush()

            logger.info(
                "[component-orchestration] Started workflow %s for pipeline %s",
                workflow_id, str(pipeline_id)[:8],
            )

            return {
                "run_id": run_id,
                "transfer_run_id": run_id,
                "workflow_id": workflow_id,
                "status": "running",
                "execution_mode": "component_orchestrator",
            }

        except Exception as e:
            logger.error(
                "[component-orchestration] Failed to start workflow: %s", e
            )
            # Fall back: execute directly (non-durable) for development/testing
            logger.info(
                "[component-orchestration] Falling back to direct execution"
            )
            comp_orchestrator = ComponentOrchestrator()
            result = await comp_orchestrator.execute_pipeline(
                db=db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                run_id=run_id,
                runtime_type=runtime.runtime_type if runtime else "",
                runtime_config=runtime.config if runtime else {},
                is_dry_run=is_dry_run,
                dry_run_row_limit=dry_run_row_limit,
                stage_name=stage_name,
            )

            # Update TransferRun status
            from datetime import datetime, timezone
            transfer_run.status = "success" if result.is_success else "failed"
            transfer_run.completed_at = datetime.now(timezone.utc)
            transfer_run.metrics = {
                **(transfer_run.metrics or {}),
                "execution_mode": "component_orchestrator_direct",
                "total_duration_ms": result.total_duration_ms,
                "node_count": len(result.node_results),
            }
            if result.error:
                transfer_run.error = result.error
            db.flush()

            return {
                "run_id": run_id,
                "transfer_run_id": run_id,
                "status": result.status,
                "execution_mode": "component_orchestrator_direct",
                "duration_ms": result.total_duration_ms,
            }

    # ─── Workflow Queries ────────────────────────────────────────────────

    async def get_workflow_logs(self, workflow_id: str) -> list[dict[str, Any]]:
        """
        Query a running Temporal workflow for its accumulated log entries.

        Returns a list of log dicts (stage, message, level, timestamp, etc.).
        Returns an empty list if the workflow is unreachable or has no logs.
        """
        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)
            logs = await handle.query(PipelineExtractionWorkflow.get_logs)
            return logs or []
        except Exception as e:
            logger.warning("get_workflow_logs(%s) failed: %s", workflow_id, e)
            return []

    async def get_workflow_status(self, workflow_id: str) -> dict[str, Any]:
        """
        Describe a Temporal workflow execution and return its status.

        Returns a dict with:
            - status: str (e.g. "RUNNING", "COMPLETED", "FAILED", "CANCELED", "TERMINATED")
            - is_running: bool
            - close_time: str | None (ISO timestamp if workflow is closed)
        """
        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)
            desc = await handle.describe()

            status = desc.status
            is_running = status == WorkflowExecutionStatus.RUNNING

            return {
                "status": status.name if status else "UNKNOWN",
                "is_running": is_running,
                "close_time": desc.close_time.isoformat() if desc.close_time else None,
            }
        except Exception as e:
            logger.warning("get_workflow_status(%s) failed: %s", workflow_id, e)
            return {
                "status": "NOT_FOUND",
                "is_running": False,
                "close_time": None,
            }

    # ─── Workflow Signals ────────────────────────────────────────────────

    async def cancel_workflow(self, workflow_id: str) -> dict[str, Any]:
        """Send cancel signal to a running workflow."""
        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)
            await handle.signal(PipelineExtractionWorkflow.cancel_extraction)
            return {"status": "cancelled", "workflow_id": workflow_id}
        except Exception as e:
            logger.warning("cancel_workflow(%s) failed: %s", workflow_id, e)
            return {"status": "cancel_failed", "error": str(e)}

    async def pause_workflow(self, workflow_id: str) -> dict[str, Any]:
        """Send pause signal to a running workflow."""
        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)
            await handle.signal(PipelineExtractionWorkflow.pause_extraction)
            return {"status": "paused", "workflow_id": workflow_id}
        except Exception as e:
            logger.warning("pause_workflow(%s) failed: %s", workflow_id, e)
            return {"status": "pause_failed", "error": str(e)}

    async def resume_workflow(self, workflow_id: str) -> dict[str, Any]:
        """Send resume signal to a paused workflow."""
        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)
            await handle.signal(PipelineExtractionWorkflow.resume_extraction)
            return {"status": "resumed", "workflow_id": workflow_id}
        except Exception as e:
            logger.warning("resume_workflow(%s) failed: %s", workflow_id, e)
            return {"status": "resume_failed", "error": str(e)}

    async def start_retry_from_failed(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        transfer_run: Any,
        skip_completed_node_ids: list[str],
    ) -> dict[str, Any]:
        """
        Start a new workflow for retry-from-failed.

        Unlike Temporal Reset (which replays old config from history), this
        creates a fresh workflow that:
        1. Re-resolves the execution plan (picks up code/config changes)
        2. Skips nodes that already completed successfully
        3. Executes from the failed node onward with fresh config

        Reuses the same TransferRun (already updated to 'running' by caller).
        """
        from app.services.runtimes.resolver import resolve_runtime

        run_id = str(transfer_run.id)

        # Resolve runtime (fresh — picks up any config changes)
        runtime = resolve_runtime(db, pipeline_id, workspace_id)

        stage_name = f"pipeline_{str(pipeline_id)[:8]}_stage"

        workflow_params = {
            "pipeline_id": str(pipeline_id),
            "workspace_id": str(workspace_id),
            "transfer_run_id": run_id,
            "runtime_type": runtime.runtime_type if runtime else "",
            "runtime_config": runtime.config if runtime else {},
            "is_dry_run": False,
            "dry_run_row_limit": 0,
            "stage_name": stage_name,
            "execution_mode": "component_orchestrator",
            "skip_completed_node_ids": skip_completed_node_ids,
            "previous_artifacts": (transfer_run.metrics or {}).get("artifacts", {}),
        }

        workflow_id = f"component-pipeline-{pipeline_id}-{run_id[:8]}-retry{transfer_run.metrics.get('retry_count', 1)}"

        try:
            client = await get_temporal_client()
            await client.start_workflow(
                PipelineExtractionWorkflow.run,
                workflow_params,
                id=workflow_id,
                task_queue=PIPELINE_EXTRACTION_QUEUE,
                execution_timeout=timedelta(hours=4),
                run_timeout=timedelta(hours=4),
            )

            # Update TransferRun metrics with new workflow ID
            from sqlalchemy.orm.attributes import flag_modified as _flag_modified
            transfer_run.metrics = {
                **(transfer_run.metrics or {}),
                "workflow_id": workflow_id,
                "execution_mode": "component_orchestrator",
            }
            _flag_modified(transfer_run, "metrics")
            db.flush()

            logger.info(
                "[retry-from-failed] Started workflow %s for pipeline %s (skipping %d nodes)",
                workflow_id, str(pipeline_id)[:8], len(skip_completed_node_ids),
            )

            return {
                "run_id": run_id,
                "workflow_id": workflow_id,
                "status": "running",
            }

        except Exception as e:
            logger.error("[retry-from-failed] Failed to start workflow: %s", e)
            raise

    async def reset_workflow_to_last_successful(
        self, workflow_id: str
    ) -> dict[str, Any]:
        """
        Reset a failed workflow to re-execute from the last successful point.

        Uses Temporal's ResetWorkflowExecution RPC which:
        - Terminates the original execution
        - Creates a new execution with the same Workflow ID (new Run ID)
        - Replays event history up to the reset point
        - Continues execution from there

        The reset point is the last WorkflowTaskCompleted event, which
        corresponds to the last successful decision point before the failure.
        """
        import uuid as uuid_mod

        try:
            client = await get_temporal_client()
            handle = client.get_workflow_handle(workflow_id)

            # Describe to ensure workflow is in a terminal state
            desc = await handle.describe()
            if desc.status == WorkflowExecutionStatus.RUNNING:
                return {
                    "status": "reset_failed",
                    "error": "Cannot reset a running workflow. Cancel it first.",
                }

            run_id = desc.run_id

            # Find the last WorkflowTaskCompleted event ID using history API
            from temporalio.api.enums.v1 import EventType
            from temporalio.api.workflowservice.v1 import (
                GetWorkflowExecutionHistoryRequest,
                ResetWorkflowExecutionRequest,
            )
            from temporalio.api.common.v1 import WorkflowExecution

            namespace = client.namespace

            # Get history to find the reset point
            history_req = GetWorkflowExecutionHistoryRequest(
                namespace=namespace,
                execution=WorkflowExecution(
                    workflow_id=workflow_id,
                    run_id=run_id or "",
                ),
                maximum_page_size=1000,
            )

            history_resp = await client.workflow_service.get_workflow_execution_history(
                history_req
            )

            # Find the last WorkflowTaskCompleted event (the reset point)
            last_task_completed_id = 0
            for event in history_resp.history.events:
                if event.event_type == EventType.EVENT_TYPE_WORKFLOW_TASK_COMPLETED:
                    last_task_completed_id = event.event_id

            if last_task_completed_id == 0:
                return {
                    "status": "reset_failed",
                    "error": "No suitable reset point found in workflow history.",
                }

            # Perform the reset with a unique request_id
            reset_req = ResetWorkflowExecutionRequest(
                namespace=namespace,
                workflow_execution=WorkflowExecution(
                    workflow_id=workflow_id,
                    run_id=run_id or "",
                ),
                reason="Retry from failed step (user-triggered)",
                workflow_task_finish_event_id=last_task_completed_id,
                request_id=str(uuid_mod.uuid4()),
            )

            reset_resp = await client.workflow_service.reset_workflow_execution(
                reset_req
            )

            new_run_id = reset_resp.run_id

            logger.info(
                "Reset workflow %s at event %d → new run: %s",
                workflow_id, last_task_completed_id, new_run_id,
            )

            return {
                "status": "reset_success",
                "workflow_id": workflow_id,
                "new_run_id": new_run_id or "",
                "reset_event_id": last_task_completed_id,
            }

        except Exception as e:
            logger.error("reset_workflow(%s) failed: %s", workflow_id, e)
            return {"status": "reset_failed", "error": str(e)}

    # ─── Private Helpers ──────────────────────────────────────────────────

    def _resolve_source(
        self, db: Session, connection_id: UUID, workspace_id: UUID
    ) -> tuple[dict, str]:
        """Resolve source auth_config and connector_type via ConnectorCatalog slug."""
        return resolve_source(db, connection_id, workspace_id)

    def _resolve_node_name(self, node: dict, node_type: str, component: Any = None) -> str:
        """Resolve a human-friendly name for a pipeline node.

        Priority:
        1. component.config["node_label"] — label explicitly saved with component
        2. node["data"]["label"]           — label from ReactFlow data field
        3. node["label"]                   — top-level CanvasNode label
        4. Default pattern based on node type

        Returns a string truncated to 128 characters.
        """
        _DEFAULT_NAMES: dict[str, str] = {
            "source": "Source Node",
            "source-table": "Source Node",
            "sql": "SQL Node",
            "transform": "SQL Node",
            "mapping": "Mapping Node",
            "run-transformation": "Transformation Node",
        }

        label = None

        def _clean(v: Any) -> str | None:
            return v.strip() if isinstance(v, str) and v.strip() else None

        # Priority 1: component config node_label (most up-to-date)
        if component and hasattr(component, "config") and isinstance(component.config, dict):
            label = _clean(component.config.get("node_label", ""))

        # Priority 2: node["data"]["label"] or node["data"]["name"]
        if not label:
            data = node.get("data") or {}
            label = _clean(data.get("label", "")) or _clean(data.get("name", ""))

        # Priority 3: node["label"] or node["name"]
        if not label:
            label = _clean(node.get("label", "")) or _clean(node.get("name", ""))

        # Priority 4: node["config"]["label"] or node["config"]["name"]
        if not label:
            cfg = node.get("config") or {}
            label = _clean(cfg.get("label", "")) or _clean(cfg.get("name", ""))

        # Priority 5: default by node_type — NEVER fall back to node.id
        if not label:
            label = _DEFAULT_NAMES.get(node_type, node_type or "Node")

        return str(label)[:128]

    def _step_type_to_language(self, step_type: str, step_cfg: dict) -> str:
        """
        Resolve the execution language for an execution_plan step.

        Uses explicit language field if present, otherwise maps step_type
        to the appropriate language identifier for execute_node_code.

        Args:
            step_type: The step_type string (sql, python_snowpark, python, etc.)
            step_cfg: The step configuration dict (may contain 'language' key).

        Returns:
            Language identifier string for the language executor registry.
        """
        # Explicit language field takes priority
        explicit = step_cfg.get("language", "").strip()
        if explicit:
            return explicit

        # Map step_type to language
        _STEP_TYPE_LANGUAGE_MAP = {
            "sql": "sql",
            "python_snowpark": "python_snowpark",
            "python": "python",
            "java": "java",
            "scala": "scala",
            "code": "sql",  # generic code defaults to SQL
        }
        return _STEP_TYPE_LANGUAGE_MAP.get(step_type, "sql")
