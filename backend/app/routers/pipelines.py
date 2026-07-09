"""
Pipelines router — CRUD + publish + execute + cancel + retry actions + component management + execution history + data preview + metrics + live logs.
"""

import logging
from datetime import datetime, timezone
from typing import Any, AsyncGenerator
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.core.pagination import PaginationParams, get_pagination, paginate_query
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.data import TransferRun
from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime
from app.schemas.data import TransferRunResponse
from app.schemas.execution import (
    AggregateMetrics,
    DataPreviewResponse,
    ExecutionMetricsResponse,
    ExecutionOptions,
    LogEntry,
    NodeMetrics,
    SingleNodeExecutionResponse,
)
from app.schemas.pipeline_components import (
    PipelineComponentBatchItem,
    PipelineComponentResponse,
    PipelineComponentUpdate,
)
from app.schemas.pipelines import PipelineCreate, PipelineResponse, PipelineUpdate
from app.services.base import GenericCRUDService
from app.services.pipelines import build_pipeline_service
from app.services.runtimes.factory import get_runtime_provider
from app.services.runtimes.resolver import resolve_runtime

try:
    from sse_starlette.sse import EventSourceResponse
except ImportError:  # pragma: no cover
    EventSourceResponse = None  # type: ignore[assignment, misc]

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Pipeline)
pipeline_service = build_pipeline_service()


@router.get("")
async def list_pipelines(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
    search: str | None = Query(None, description="Text search on pipeline name or description"),
    status: str | None = Query(None, description="Filter by pipeline status (active, paused, failed, draft)"),
    pipeline_project_id: str | None = Query(None, description="Filter by pipeline project ID"),
    sort: str | None = Query(None, description="Sort field (name, status, environment, created_at, updated_at)"),
    order: str | None = Query(None, description="Sort order: asc or desc (default: desc)"),
):
    from app.models.resource_permissions import ResourcePermission
    from app.models.workspaces import Workspace

    user_id = UUID(ctx.user.user_id)

    query = db.query(Pipeline)

    if not include_deleted:
        query = query.filter(Pipeline.deleted_at.is_(None))

    # Permission-based filter: only show pipelines the user has access to.
    # Workspace owner bypass: owner sees ALL pipelines in the workspace.
    workspace = db.query(Workspace).filter(Workspace.id == ctx.workspace_id).first()
    is_owner = workspace and workspace.owner_id == user_id

    if is_owner:
        # Owner sees all pipelines in the workspace
        query = query.filter(Pipeline.workspace_id == ctx.workspace_id)
    else:
        # Non-owner: access is granted via:
        #   1. Direct 'pipeline' permission on the pipeline itself, OR
        #   2. A 'pipeline_project' permission on the parent project
        permitted_pipeline_ids = (
            db.query(ResourcePermission.resource_id)
            .filter(
                ResourcePermission.user_id == user_id,
                ResourcePermission.resource_type == "pipeline",
                ResourcePermission.deleted_at.is_(None),
            )
            .subquery()
        )
        permitted_project_ids = (
            db.query(ResourcePermission.resource_id)
            .filter(
                ResourcePermission.user_id == user_id,
                ResourcePermission.resource_type == "pipeline_project",
                ResourcePermission.deleted_at.is_(None),
            )
            .subquery()
        )
        query = query.filter(
            or_(
                Pipeline.id.in_(permitted_pipeline_ids),
                Pipeline.pipeline_project_id.in_(permitted_project_ids),
            )
        )

    # Filter by pipeline project
    if pipeline_project_id:
        query = query.filter(Pipeline.pipeline_project_id == pipeline_project_id)

    # Text search on name and description
    if search:
        search_term = f"%{search}%"
        query = query.filter(
            or_(
                Pipeline.name.ilike(search_term),
                Pipeline.description.ilike(search_term),
            )
        )

    # Status filter
    if status:
        query = query.filter(Pipeline.status == status)

    # Sorting
    allowed_sort_fields = {"name", "status", "environment", "created_at", "updated_at", "pipeline_type"}
    if sort and sort in allowed_sort_fields:
        sort_column = getattr(Pipeline, sort)
        if order == "asc":
            query = query.order_by(sort_column.asc())
        else:
            query = query.order_by(sort_column.desc())

    items, meta = paginate_query(query, pagination, id_column=Pipeline.id)
    data = [PipelineResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_pipeline(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    from app.models.resource_permissions import ResourcePermission

    pipeline_id = UUID(id)
    user_id = UUID(ctx.user.user_id)

    # Fetch pipeline without workspace filter — permission IS the access control
    item = (
        db.query(Pipeline)
        .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Resource not found")

    # Permission check: user needs either direct pipeline permission
    # or permission on the parent pipeline_project
    has_direct = (
        db.query(ResourcePermission)
        .filter(
            ResourcePermission.user_id == user_id,
            ResourcePermission.resource_type == "pipeline",
            ResourcePermission.resource_id == pipeline_id,
            ResourcePermission.deleted_at.is_(None),
        )
        .first()
    )
    if not has_direct and item.pipeline_project_id:
        has_project = (
            db.query(ResourcePermission)
            .filter(
                ResourcePermission.user_id == user_id,
                ResourcePermission.resource_type == "pipeline_project",
                ResourcePermission.resource_id == item.pipeline_project_id,
                ResourcePermission.deleted_at.is_(None),
            )
            .first()
        )
        if not has_project:
            raise HTTPException(status_code=404, detail="Resource not found")
    elif not has_direct and not item.pipeline_project_id:
        raise HTTPException(status_code=404, detail="Resource not found")

    return success_response(data=PipelineResponse.model_validate(item).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_pipeline(
    body: PipelineCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    from app.models.resource_permissions import ResourcePermission

    data = body.model_dump(exclude_unset=True)
    # owner_id is injected from the authenticated user context
    data["owner_id"] = ctx.user.user_id
    user_id = UUID(ctx.user.user_id)

    # Inherit system_runtime_id from the pipeline project if not explicitly set
    if data.get("pipeline_project_id") and not data.get("system_runtime_id"):
        from app.models.pipeline_projects import PipelineProject
        project = (
            db.query(PipelineProject)
            .filter(
                PipelineProject.id == data["pipeline_project_id"],
                PipelineProject.workspace_id == ctx.workspace_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )
        if project and project.default_runtime_id:
            data["system_runtime_id"] = str(project.default_runtime_id)

    # Prevent duplicate: check if a pipeline with same name exists in the same project
    if data.get("pipeline_project_id"):
        existing = (
            db.query(Pipeline)
            .filter(
                Pipeline.pipeline_project_id == data["pipeline_project_id"],
                Pipeline.workspace_id == ctx.workspace_id,
                Pipeline.name == data["name"],
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if existing:
            # Return the existing pipeline instead of creating a duplicate
            # Grant permission if user doesn't already have it
            from app.services.resource_permission_service import ResourcePermissionService
            perm_service = ResourcePermissionService(db)
            perm_service.grant_editor(
                workspace_id=ctx.workspace_id,
                user_id=user_id,
                resource_type="pipeline",
                resource_id=existing.id,
                granted_by=user_id,
            )
            db.commit()
            return success_response(
                data=PipelineResponse.model_validate(existing).model_dump(mode="json"),
                status_code=201,
            )

    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)

    # Grant editor permission on the new pipeline
    from app.services.resource_permission_service import ResourcePermissionService
    perm_service = ResourcePermissionService(db)
    perm_service.grant_editor(
        workspace_id=ctx.workspace_id,
        user_id=user_id,
        resource_type="pipeline",
        resource_id=item.id,
        granted_by=user_id,
    )
    db.commit()

    return success_response(
        data=PipelineResponse.model_validate(item).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_pipeline(
    id: str,
    body: PipelineUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=PipelineResponse.model_validate(item).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_pipeline(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# --- Custom Actions ---


@router.post("/{id}/publish")
async def publish_pipeline(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    result = pipeline_service.publish(db, UUID(id), ctx.workspace_id, ctx.user.user_id)
    return success_response(data=result)


@router.post("/{id}/execute")
async def execute_pipeline(
    id: str,
    body: ExecutionOptions = ExecutionOptions(),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a pipeline — starts a Temporal workflow and returns immediately."""
    from app.temporal.pipeline_service import TemporalPipelineService

    pipeline_id = UUID(id)

    # For dry_run, use ComponentOrchestrator with is_dry_run=True
    if body.dry_run:
        from app.services.pipelines.component_orchestrator import ComponentOrchestrator

        comp_orchestrator = ComponentOrchestrator()
        result = await comp_orchestrator.execute_pipeline(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=ctx.workspace_id,
            run_id=str(pipeline_id)[:8] + "_dryrun",
            runtime_type="",
            runtime_config={},
            is_dry_run=True,
            dry_run_row_limit=1,
        )
        db.commit()
        return success_response(data={
            "run_id": "",
            "status": result.status,
            "pipeline_id": str(pipeline_id),
            "is_dry_run": True,
        })

    # ─── Normal execution: start Temporal workflow, return immediately ─────
    temporal_service = TemporalPipelineService()

    try:
        result = await temporal_service.start_pipeline_execution(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=ctx.workspace_id,
            actor_id=ctx.user.user_id,
        )
        db.commit()
    except Exception:
        db.commit()
        raise

    return success_response(data=result)


@router.post("/{id}/nodes/{node_id}/execute")
async def execute_single_node(
    id: str,
    node_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a single node via Temporal workflow for durability and scalability.

    Handles ALL node types dynamically (source, mapping, transform, SQL, etc.)
    using the same resolution logic as full pipeline execution.

    Creates a TransferRun (mode='node_run'), resolves the node's execution plan,
    starts a Temporal workflow, and returns the run_id immediately.
    Frontend uses SSE log streaming to follow progress.
    """
    from app.temporal.pipeline_service import TemporalPipelineService

    pipeline_id = UUID(id)

    # 1. Fetch pipeline and verify it belongs to the workspace
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == ctx.workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )
    if pipeline is None:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    # 2. Verify node_id exists in pipeline drafts
    drafts = pipeline.drafts or []
    if not drafts:
        raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found in pipeline drafts")

    active_draft = drafts[-1]
    nodes = active_draft.get("nodes", [])
    node_def = next((n for n in nodes if n.get("id") == node_id), None)

    if node_def is None:
        raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found in pipeline drafts")

    # 3. Start single-node execution via Temporal (handles all node types)
    service = TemporalPipelineService()

    try:
        result = await service.start_single_node_execution(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=ctx.workspace_id,
            actor_id=ctx.user.user_id,
            node_id=node_id,
        )
        db.commit()
    except HTTPException:
        db.commit()
        raise
    except Exception:
        db.commit()
        raise

    return success_response(data=result)


@router.post("/{id}/runs/{run_id}/cancel")
async def cancel_pipeline_run(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Cancel a running pipeline execution.

    For Temporal-based runs, signals the workflow to stop after the current activity.
    Updates the TransferRun status to 'cancelled'.
    """
    from app.temporal.pipeline_service import TemporalPipelineService

    # Look up the TransferRun
    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    if transfer_run.status != "running":
        raise HTTPException(status_code=422, detail=f"Cannot cancel run with status '{transfer_run.status}'")

    # Check if this is a Temporal-based execution
    workflow_id = (transfer_run.metrics or {}).get("workflow_id")

    if workflow_id:
        # Signal the Temporal workflow to cancel
        temporal_service = TemporalPipelineService()
        cancel_result = await temporal_service.cancel_workflow(workflow_id)

        if cancel_result.get("status") == "cancel_failed":
            # Workflow may have already completed — update DB status anyway
            pass

    # Update TransferRun status
    transfer_run.status = "cancelled"
    transfer_run.completed_at = datetime.now(timezone.utc)
    if transfer_run.started_at:
        duration = (transfer_run.completed_at - transfer_run.started_at).total_seconds()
        transfer_run.duration_ms = int(duration * 1000)

    # Update PipelineProject.execution_status → cancelled
    from app.services.pipelines.execution_status import set_execution_idle
    set_execution_idle(db, pipeline_id=UUID(id), workspace_id=ctx.workspace_id, terminal_status="cancelled")

    db.commit()

    return success_response(data={
        "status": "cancelled",
        "run_id": run_id,
        "workflow_id": workflow_id,
    })


# ── Helper: cancel in-flight queries on the active runtime ──────────────────

async def _cancel_active_run_queries(
    db: Session,
    run_id: str,
    workspace_id: UUID,
) -> None:
    """Cancel all in-flight database queries for the given pipeline run.

    Runs in the FastAPI process — separate from the Temporal worker — so it is
    never blocked by the worker's event loop or a blocking .collect() call.

    Uses resolve_runtime() to get credentials, the same way pipeline execution
    does. This correctly handles both RUNTIME_RESOLVE_MODE=system (env vars)
    and RUNTIME_RESOLVE_MODE=user (WorkspaceServiceConfig) without needing to
    store runtime credentials in TransferRun.metrics.

    Non-fatal: logs a warning on failure so the pause still succeeds via the
    Temporal signal, which blocks the next node from dispatching.
    """
    from app.services.runtimes.factory import get_runtime_provider
    from app.services.runtimes.resolver import resolve_runtime

    try:
        # Re-read from DB to get the latest metrics including snowflake_session_id
        # written by the Temporal worker after component.execute() starts.
        fresh_run = (
            db.query(TransferRun)
            .filter(
                TransferRun.id == UUID(run_id),
                TransferRun.workspace_id == workspace_id,
            )
            .first()
        )
        if not fresh_run:
            pass
            return

        # Re-resolve runtime using the same function as the pipeline executor.
        # runner_id on TransferRun is the pipeline_id.
        try:
            runtime = resolve_runtime(db, fresh_run.runner_id, workspace_id)
        except Exception as resolve_err:
            pass
            return

        provider = get_runtime_provider(runtime.runtime_type, runtime.config)

        if not provider.supports_query_cancellation():
            pass
            return

        # Extract Snowflake session IDs written by _on_session_ready callback
        # when create_session() ran inside the Temporal activity.
        active_queries = (fresh_run.metrics or {}).get("active_queries", {})
        session_ids: list[str] = [
            entry["snowflake_session_id"]
            for entry in active_queries.values()
            if isinstance(entry, dict) and entry.get("snowflake_session_id")
        ]

        if not session_ids and active_queries:
            # Race condition: pause was triggered while the session was being
            # established (Snowflake connection takes ~1-2s). The session_id
            # hasn't been written yet. Set a flag so create_session()'s
            # _on_session_ready callback cancels the session the moment it's ready.
            try:
                fresh_run.metrics = {**(fresh_run.metrics or {}), "deferred_cancel": True}
                flag_modified(fresh_run, "metrics")
                db.commit()
            except Exception as flag_err:
                pass

        cancelled = provider.cancel_run_queries(
            run_id=run_id,
            config=runtime.config,
            session_ids=session_ids or None,
        )

    except Exception as e:
        pass


@router.post("/{id}/runs/{run_id}/pause")
async def pause_pipeline_run(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Pause a running pipeline execution."""
    from app.temporal.pipeline_service import TemporalPipelineService

    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    if transfer_run.status != "running":
        raise HTTPException(
            status_code=422,
            detail=f"Cannot pause run with status '{transfer_run.status}'. Only running pipelines can be paused.",
        )

    workflow_id = (transfer_run.metrics or {}).get("workflow_id")
    if workflow_id:
        temporal_service = TemporalPipelineService()
        await temporal_service.pause_workflow(workflow_id)

    # Cancel any in-flight database queries directly from this HTTP process.
    # This runs in the FastAPI server — a separate OS process from the Temporal
    # worker — so it is NEVER blocked by the worker's event loop or .collect().
    await _cancel_active_run_queries(db, run_id, ctx.workspace_id)

    # Update TransferRun status and record timestamp
    transfer_run.status = "paused"
    metrics = transfer_run.metrics or {}
    metrics["paused_at"] = datetime.now(timezone.utc).isoformat()
    transfer_run.metrics = metrics
    flag_modified(transfer_run, "metrics")

    # Update PipelineProject.execution_status → paused
    from app.services.pipelines.execution_status import set_execution_idle
    set_execution_idle(db, pipeline_id=UUID(id), workspace_id=ctx.workspace_id, terminal_status="paused")

    db.commit()

    # Push "Paused" log to SSE stream so the frontend sees it in real-time
    if workflow_id:
        try:
            from app.temporal.log_stream import push_log, SSE_LOG_STREAMING_MODE
            if SSE_LOG_STREAMING_MODE == "python":
                from app.temporal.log_stream_memory import push_log_to_queue
                push_log_to_queue(workflow_id, {
                    "stage": "pause",
                    "message": "Pipeline paused",
                    "level": "info",
                    "tag": "INFO",
                    "state": "pause",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "node_name": None,
                    "node_id": None,
                })
            else:
                push_log(workflow_id, {
                    "stage": "pause",
                    "message": "Pipeline paused",
                    "level": "info",
                    "tag": "INFO",
                    "state": "pause",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "node_name": None,
                    "node_id": None,
                })
        except Exception:
            pass

    return success_response(data={
        "status": "paused",
        "run_id": run_id,
        "workflow_id": workflow_id,
    })


@router.post("/{id}/runs/{run_id}/resume")
async def resume_pipeline_run(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Resume a paused pipeline execution."""
    from app.temporal.pipeline_service import TemporalPipelineService

    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    if transfer_run.status != "paused":
        raise HTTPException(
            status_code=422,
            detail=f"Cannot resume run with status '{transfer_run.status}'. Only paused pipelines can be resumed.",
        )

    workflow_id = (transfer_run.metrics or {}).get("workflow_id")
    if workflow_id:
        temporal_service = TemporalPipelineService()
        await temporal_service.resume_workflow(workflow_id)

    # Update TransferRun status, record timestamp, and clean up stale markers.
    transfer_run.status = "running"
    metrics = transfer_run.metrics or {}
    metrics["resumed_at"] = datetime.now(timezone.utc).isoformat()
    metrics.pop("active_queries", None)    # clear in-flight markers
    metrics.pop("deferred_cancel", None)   # clear race-condition cancel flag
    transfer_run.metrics = metrics
    flag_modified(transfer_run, "metrics")

    # Update PipelineProject.execution_status → running
    from app.services.pipelines.execution_status import set_execution_running
    set_execution_running(
        db,
        pipeline_id=UUID(id),
        workspace_id=ctx.workspace_id,
        run_id=transfer_run.id,
        mode=transfer_run.mode,
        triggered_by="manual",
    )

    db.commit()

    # Push "Resumed" log to SSE stream so the frontend sees it in real-time
    if workflow_id:
        try:
            from app.temporal.log_stream import push_log, SSE_LOG_STREAMING_MODE
            if SSE_LOG_STREAMING_MODE == "python":
                from app.temporal.log_stream_memory import push_log_to_queue
                push_log_to_queue(workflow_id, {
                    "stage": "resume",
                    "message": "Pipeline resumed",
                    "level": "info",
                    "tag": "INFO",
                    "state": "resume",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "node_name": None,
                    "node_id": None,
                })
            else:
                push_log(workflow_id, {
                    "stage": "resume",
                    "message": "Pipeline resumed",
                    "level": "info",
                    "tag": "INFO",
                    "state": "resume",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "node_name": None,
                    "node_id": None,
                })
        except Exception:
            pass

    return success_response(data={
        "status": "running",
        "run_id": run_id,
        "workflow_id": workflow_id,
    })


class RetryOptions(BaseModel):
    """Request body for retry."""

    from_failed: bool = Field(
        default=False,
        description=(
            "When True, starts a new workflow that skips already-completed nodes "
            "and re-executes from the failed node onward (with fresh config). "
            "When False, starts a completely fresh execution from scratch."
        ),
    )


@router.post("/{id}/runs/{run_id}/retry")
async def retry_pipeline_run(
    id: str,
    run_id: str,
    body: RetryOptions = RetryOptions(),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Retry a failed pipeline execution.

    When from_failed=True: Starts a new Temporal workflow that skips nodes
    which already completed successfully in the original run. The new workflow
    re-resolves the execution plan (picks up any code fixes) and executes
    from the failed node onward. Same TransferRun is reused.

    When from_failed=False (default): Creates a new TransferRun and starts
    a fresh Temporal workflow from scratch.
    """
    from app.temporal.pipeline_service import TemporalPipelineService

    pipeline_id = UUID(id)

    # Verify the original run exists and is in a retryable state
    original_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == pipeline_id,
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if original_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    if original_run.status not in ("failed", "cancelled"):
        raise HTTPException(
            status_code=422,
            detail=f"Cannot retry run with status '{original_run.status}'. Only failed or cancelled runs can be retried.",
        )

    temporal_service = TemporalPipelineService()

    if body.from_failed:
        # Determine which nodes completed successfully in the original run
        metrics = original_run.metrics or {}
        node_results = metrics.get("node_results", {})
        workflow_id = metrics.get("workflow_id", "")

        skip_completed_node_ids: list[str] = []
        for node_id, result in node_results.items():
            if isinstance(result, dict):
                status = result.get("status", "")
                if status == "success" or (status != "failed" and "error" not in result):
                    skip_completed_node_ids.append(node_id)

        # Update TransferRun: mark as running again
        original_run.status = "running"
        original_run.completed_at = None
        original_run.duration_ms = None
        original_run.error = None
        run_metrics = dict(original_run.metrics or {})
        run_metrics["retry_count"] = run_metrics.get("retry_count", 0) + 1
        run_metrics["skipped_node_ids"] = skip_completed_node_ids
        original_run.metrics = run_metrics
        flag_modified(original_run, "metrics")

        # Update PipelineProject.execution_status → running
        from app.services.pipelines.execution_status import set_execution_running
        set_execution_running(
            db,
            pipeline_id=pipeline_id,
            workspace_id=ctx.workspace_id,
            run_id=original_run.id,
            mode=original_run.mode,
            triggered_by="manual",
        )

        db.flush()

        # Start a new workflow with skip list — this re-resolves the execution
        # plan (picking up any code fixes) but skips completed nodes.
        result = await temporal_service.start_retry_from_failed(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=ctx.workspace_id,
            transfer_run=original_run,
            skip_completed_node_ids=skip_completed_node_ids,
        )

        db.commit()

        return success_response(data={
            "run_id": run_id,
            "workflow_id": result.get("workflow_id", workflow_id),
            "status": "running",
            "retry_from_failed": True,
        })

    # ── Default: fresh execution (new TransferRun + new workflow) ──────────
    result = await temporal_service.start_pipeline_execution(
        db=db,
        pipeline_id=pipeline_id,
        workspace_id=ctx.workspace_id,
        actor_id=ctx.user.user_id,
    )
    db.commit()

    return success_response(data=result)


# --- Execution History Endpoints ---


@router.get("/{id}/runs")
async def list_pipeline_runs(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    status: str | None = Query(None, description="Filter by status"),
    triggered_by: str | None = Query(None, description="Filter by triggered_by"),
    mode: str | None = Query(None, description="Filter by mode"),
    started_after: datetime | None = Query(None, description="Filter runs started after this datetime"),
    started_before: datetime | None = Query(None, description="Filter runs started before this datetime"),
    sort: str | None = Query(None, description="Sort order for started_at: asc or desc (default: desc)"),
):
    """List execution history (TransferRun records) for a pipeline."""
    pipeline_id = UUID(id)

    query = (
        db.query(TransferRun)
        .filter(
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == pipeline_id,
            TransferRun.deleted_at.is_(None),
        )
    )

    if status:
        query = query.filter(TransferRun.status == status)
    if triggered_by:
        query = query.filter(TransferRun.triggered_by == triggered_by)
    if mode:
        query = query.filter(TransferRun.mode == mode)
    if started_after:
        query = query.filter(TransferRun.started_at >= started_after)
    if started_before:
        query = query.filter(TransferRun.started_at <= started_before)

    if sort == "asc":
        query = query.order_by(TransferRun.started_at.asc())
    else:
        query = query.order_by(TransferRun.started_at.desc())

    items, meta = paginate_query(query, pagination, id_column=TransferRun.id)

    data = [TransferRunResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


# --- Data Preview Endpoints ---


def _truncate_string_values(rows: list[list[Any]], max_length: int = 1000) -> list[list[Any]]:
    """Truncate string values exceeding max_length and serialize non-JSON-safe types."""
    from datetime import date, datetime, time
    from decimal import Decimal
    from uuid import UUID as _UUID

    truncated_rows: list[list[Any]] = []
    for row in rows:
        truncated_row: list[Any] = []
        for value in row:
            if isinstance(value, str) and len(value) > max_length:
                truncated_row.append(value[:max_length] + "\u2026")
            elif isinstance(value, (datetime, date)):
                truncated_row.append(value.isoformat())
            elif isinstance(value, time):
                truncated_row.append(value.isoformat())
            elif isinstance(value, Decimal):
                truncated_row.append(float(value))
            elif isinstance(value, _UUID):
                truncated_row.append(str(value))
            elif isinstance(value, bytes):
                truncated_row.append(value.hex())
            else:
                truncated_row.append(value)
        truncated_rows.append(truncated_row)
    return truncated_rows


def _resolve_runtime_for_run(
    db: Session, transfer_run: TransferRun, workspace_id: UUID
) -> SystemRuntime:
    """Resolve the SystemRuntime for a given transfer run's pipeline."""
    pipeline_id = transfer_run.runner_id
    return resolve_runtime(db, pipeline_id, workspace_id)


def _get_last_node_id(db: Session, pipeline_id: UUID, workspace_id: UUID) -> str:
    """Get the last node_id in topological order from the pipeline's active draft."""
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )

    if pipeline is None:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    drafts = pipeline.drafts or []
    if not drafts:
        raise HTTPException(status_code=422, detail="Pipeline has no drafts")

    active_draft = drafts[-1]
    nodes = active_draft.get("nodes", [])
    connections = active_draft.get("connections", [])

    if not nodes:
        raise HTTPException(status_code=422, detail="Pipeline draft has no nodes")

    node_ids = [node["id"] for node in nodes]

    # Inline topological sort (Kahn's algorithm) to find the last node
    edges = [
        (conn.get("source") or conn.get("source_node"), conn.get("target") or conn.get("target_node"))
        for conn in connections
        if (conn.get("source") or conn.get("source_node")) and (conn.get("target") or conn.get("target_node"))
    ]
    from collections import deque, defaultdict

    in_degree: dict[str, int] = {nid: 0 for nid in node_ids}
    adjacency: dict[str, list[str]] = defaultdict(list)
    for src, tgt in edges:
        if src in in_degree and tgt in in_degree:
            adjacency[src].append(tgt)
            in_degree[tgt] += 1

    queue = deque(nid for nid in node_ids if in_degree[nid] == 0)
    sorted_node_ids: list[str] = []
    while queue:
        node = queue.popleft()
        sorted_node_ids.append(node)
        for neighbor in adjacency[node]:
            in_degree[neighbor] -= 1
            if in_degree[neighbor] == 0:
                queue.append(neighbor)

    if not sorted_node_ids:
        return node_ids[-1]

    return sorted_node_ids[-1]


@router.get("/{id}/runs/{run_id}/preview")
async def get_pipeline_run_preview(
    id: str,
    run_id: str,
    limit: int = Query(50, ge=1, le=10000, description="Maximum number of rows to return per page"),
    offset: int = Query(0, ge=0, description="Number of rows to skip for pagination"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a preview of the pipeline/node output data.

    Works for both full pipeline runs and single-node executions.
    Resolves data source dynamically from node results:
      - query_id → fetch results from the runtime's query history
      - target_table → query the table directly
      - neither → return empty preview (DDL, metadata-only nodes)
    """
    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    metrics = transfer_run.metrics or {}
    node_results = metrics.get("node_results", {})
    is_node_run = (transfer_run.mode == "node_run")

    # ── Resolve which node to preview ─────────────────────────────────────
    if is_node_run:
        # Single-node run: use the node that was executed
        preview_node_id = metrics.get("node_id", "")
    else:
        # Full pipeline run: use the last node in topological order
        preview_node_id = _get_last_node_id(db, UUID(id), ctx.workspace_id)

    # ── Find query_id or target_table from node results ───────────────────
    query_id = None
    target_table = None

    # 1. Check legacy query_ids map (old execution paths)
    query_ids = metrics.get("query_ids", {})
    if query_ids:
        query_id = query_ids.get(preview_node_id)

    # 2. Check node_results for the executed node(s)
    if not query_id and not target_table:
        # For single-node runs, also check synthetic IDs (node-xxx::table-output)
        for nid, nr in node_results.items():
            if not isinstance(nr, dict):
                continue
            base_id = nid.split("::")[0] if "::" in nid else nid
            is_match = (nid == preview_node_id or base_id == preview_node_id)
            if not is_match and not is_node_run:
                continue

            # Extract query_id from node result
            nr_query_ids = nr.get("query_ids", {})
            if nr_query_ids and isinstance(nr_query_ids, dict):
                # Get the last query_id (most relevant for preview)
                query_id = nr_query_ids.get("query_id") or next(iter(nr_query_ids.values()), None)
            elif nr.get("query_id"):
                query_id = nr["query_id"]

            # Extract target_table
            if not query_id and nr.get("target_table"):
                target_table = nr["target_table"]

            if query_id or target_table:
                break

    # 3. Fallback: resolve target_table from component/draft config
    if not query_id and not target_table:
        from app.services.pipelines import config_resolver

        # Check the node's component config
        node_component = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == UUID(id),
                PipelineComponent.node_id == preview_node_id,
                PipelineComponent.workspace_id == ctx.workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .first()
        )
        if node_component and node_component.config:
            target_table = (
                config_resolver.get(node_component.config, "target_table")
                or config_resolver.get(node_component.config, "table")
            )
            if target_table and "." not in target_table:
                tdb = config_resolver.get(node_component.config, "target_database") or config_resolver.get(node_component.config, "database")
                tsc = config_resolver.get(node_component.config, "target_schema") or config_resolver.get(node_component.config, "schema")
                if tdb and tsc:
                    target_table = f"{tdb}.{tsc}.{target_table}"
                elif tsc:
                    target_table = f"{tsc}.{target_table}"

        # Check pipeline draft node config
        if not target_table:
            pipeline = db.query(Pipeline).filter(Pipeline.id == UUID(id)).first()
            if pipeline and pipeline.drafts:
                draft_nodes = pipeline.drafts[-1].get("nodes", [])
                for dn in draft_nodes:
                    if dn.get("id") == preview_node_id:
                        dn_cfg = dn.get("config", {}) or {}
                        target_table = (
                            config_resolver.get(dn_cfg, "target_table")
                            or config_resolver.get(dn_cfg, "table")
                            or config_resolver.get(dn_cfg, "tableName")
                        )
                        if target_table and "." not in target_table:
                            tdb = config_resolver.get(dn_cfg, "target_database") or config_resolver.get(dn_cfg, "database")
                            tsc = config_resolver.get(dn_cfg, "target_schema") or config_resolver.get(dn_cfg, "schema")
                            if tdb and tsc:
                                target_table = f"{tdb}.{tsc}.{target_table}"
                            elif tsc:
                                target_table = f"{tsc}.{target_table}"
                        break

        # For full pipeline runs, also scan all node_results and components
        if not target_table and not is_node_run:
            for nid, nr in node_results.items():
                if isinstance(nr, dict) and nr.get("target_table"):
                    target_table = nr["target_table"]
                    break

            if not target_table:
                all_components = (
                    db.query(PipelineComponent)
                    .filter(
                        PipelineComponent.pipeline_id == UUID(id),
                        PipelineComponent.workspace_id == ctx.workspace_id,
                        PipelineComponent.deleted_at.is_(None),
                    )
                    .all()
                )
                for comp in all_components:
                    if comp.config:
                        t = (
                            config_resolver.get(comp.config, "target_table")
                            or config_resolver.get(comp.config, "table")
                        )
                        if t:
                            if "." not in t:
                                tdb = config_resolver.get(comp.config, "target_database") or config_resolver.get(comp.config, "database")
                                tsc = config_resolver.get(comp.config, "target_schema") or config_resolver.get(comp.config, "schema")
                                if tdb and tsc:
                                    t = f"{tdb}.{tsc}.{t}"
                                elif tsc:
                                    t = f"{tsc}.{t}"
                            target_table = t
                            break

    # ── No previewable data available ─────────────────────────────────────
    if not query_id and not target_table:
        return success_response(data={
            "columns": [],
            "column_types": [],
            "rows": [],
            "row_count": 0,
            "total_count": 0,
            "offset": offset,
            "limit": limit,
            "has_more": False,
            "truncated": False,
            "node_id": preview_node_id,
            "message": "This node does not produce previewable data.",
        })

    # ── Prefer target_table over query_id when both are available ─────────
    # DDL queries (CREATE, DROP, ALTER) have a query_id but it's not previewable.
    # If we have a target_table, always use it — it gives actual data rows.
    if target_table:
        query_id = None

    # ── Fetch preview data ────────────────────────────────────────────────
    runtime = _resolve_runtime_for_run(db, transfer_run, ctx.workspace_id)
    provider = get_runtime_provider(runtime.runtime_type, runtime.config)

    try:
        provider.create_session(runtime.config)

        if query_id:
            try:
                result = provider.preview_results(query_id=query_id, node_id=preview_node_id, limit=limit)
            except Exception:
                # query_id not previewable (DDL, metadata-only queries)
                # Return empty preview
                return success_response(data={
                    "columns": [],
                    "column_types": [],
                    "rows": [],
                    "row_count": 0,
                    "total_count": 0,
                    "offset": offset,
                    "limit": limit,
                    "has_more": False,
                    "truncated": False,
                    "node_id": preview_node_id,
                    "message": "This node does not produce previewable row data.",
                })
        else:
            # Query the target table directly
            quoted_parts = ".".join(f'"{p}"' if not p.startswith('"') else p for p in target_table.split("."))
            preview_sql = f"SELECT * FROM {quoted_parts} LIMIT {limit} OFFSET {offset}"
            count_sql = f"SELECT COUNT(*) AS cnt FROM {quoted_parts}"

            total_count = provider.execute_scalar_query(count_sql) or 0
            total_count = int(total_count)

            rows_raw = provider.execute_query_to_rows(preview_sql)

            if rows_raw:
                columns = list(rows_raw[0].keys())
                rows = [list(row.values()) for row in rows_raw]
                result = {"columns": columns, "column_types": [], "rows": rows, "total_count": total_count}
            else:
                result = {"columns": [], "column_types": [], "rows": [], "total_count": total_count}
    except Exception as e:
        raise HTTPException(
            status_code=422,
            detail=f"Failed to preview data: {str(e)}",
        )
    finally:
        try:
            provider.close_session()
        except Exception:
            pass

    rows = result.get("rows", [])
    truncated_rows = _truncate_string_values(rows)
    total_count = result.get("total_count", len(truncated_rows))

    return success_response(data={
        "columns": result.get("columns", []),
        "column_types": result.get("column_types", []),
        "rows": truncated_rows,
        "row_count": len(truncated_rows),
        "total_count": total_count,
        "offset": offset,
        "limit": limit,
        "has_more": (offset + len(truncated_rows)) < total_count,
        "truncated": any(
            isinstance(v, str) and len(v) > 1000
            for row in rows
            for v in row
        ),
        "node_id": preview_node_id,
    })


@router.get("/{id}/runs/{run_id}/nodes/{node_id}/preview")
async def get_node_preview(
    id: str,
    run_id: str,
    node_id: str,
    limit: int = Query(100, ge=1, le=10000, description="Maximum number of rows to return"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a preview of a specific node's output data."""
    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    query_ids = (transfer_run.metrics or {}).get("query_ids", {})

    query_id = query_ids.get(node_id)
    if not query_id:
        raise HTTPException(
            status_code=404,
            detail=f"No execution data available for node '{node_id}'",
        )

    runtime = _resolve_runtime_for_run(db, transfer_run, ctx.workspace_id)
    provider = get_runtime_provider(runtime.runtime_type, runtime.config)
    result = provider.preview_results(query_id=query_id, node_id=node_id, limit=limit)

    rows = result.get("rows", [])
    truncated_rows = _truncate_string_values(rows)

    return success_response(data=DataPreviewResponse(
        columns=result.get("columns", []),
        column_types=result.get("column_types", []),
        rows=truncated_rows,
        row_count=len(truncated_rows),
        truncated=any(
            isinstance(v, str) and len(v) > 1000
            for row in rows
            for v in row
        ),
        node_id=node_id,
    ).model_dump(mode="json"))




# --- Execution Metrics Endpoint ---

# --- Execution Metrics Endpoint ---


@router.get("/{id}/runs/{run_id}/metrics")
async def get_execution_metrics(
    id: str,
    run_id: str,
    refresh: bool = Query(False, description="If true, fetch fresh metrics from the runtime provider"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get execution metrics for a pipeline run.

    Returns cached metrics from the TransferRun record by default.
    If refresh=true, queries the runtime provider for fresh metrics using stored Query_IDs
    and updates the TransferRun record. If the runtime is unavailable during refresh,
    returns cached metrics with a stale_warning message.
    """
    pipeline_id = UUID(id)

    # Look up the TransferRun
    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == pipeline_id,
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    metrics_data = transfer_run.metrics or {}
    query_ids: dict = metrics_data.get("query_ids", {})
    stale_warning: str | None = None

    if refresh and query_ids:
        # Attempt to fetch fresh metrics from the runtime provider
        try:
            runtime = _resolve_runtime_for_run(db, transfer_run, ctx.workspace_id)
            provider = get_runtime_provider(runtime.runtime_type, runtime.config)

            # Fetch metrics for each node's query_id
            node_metrics_list: list[dict] = []
            for node_id, query_id in query_ids.items():
                try:
                    node_metric = provider.get_execution_metrics(query_id)
                    node_metric["node_id"] = node_id
                    node_metric["query_id"] = query_id
                    node_metrics_list.append(node_metric)
                except Exception as node_err:
                    pass
                    # Include partial data for this node
                    node_metrics_list.append({"node_id": node_id, "query_id": query_id})

            # Build execution_metrics structure
            execution_metrics = {
                "nodes": node_metrics_list,
                "aggregate": _compute_aggregate_metrics(node_metrics_list),
            }

            # Update the TransferRun record with fresh metrics
            updated_metrics = {**metrics_data, "execution_metrics": execution_metrics}
            transfer_run.metrics = updated_metrics
            db.commit()
            db.refresh(transfer_run)

            # Return fresh metrics
            return success_response(data=_build_metrics_response(
                run_id=transfer_run.id,
                pipeline_id=pipeline_id,
                execution_metrics=execution_metrics,
                cached=False,
                stale_warning=None,
            ).model_dump(mode="json"))

        except HTTPException:
            # Fall through to return cached metrics with warning
            stale_warning = "Runtime unavailable. Returning cached metrics which may be stale."
        except Exception as e:
            pass
            stale_warning = "Runtime unavailable. Returning cached metrics which may be stale."

    # Return cached metrics (default path or fallback after failed refresh)
    execution_metrics = metrics_data.get("execution_metrics", {})

    # For Temporal extraction pipelines, build metrics from node_results if
    # execution_metrics is empty (extraction pipelines don't use query_ids)
    if not execution_metrics.get("nodes") and metrics_data.get("node_results"):
        node_results = metrics_data["node_results"]
        node_metrics_list = []
        total_rows_extracted = 0
        total_rows_loaded = 0
        total_bytes = 0

        # Look up node names from pipeline draft
        pipeline_obj = (
            db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        node_name_map: dict[str, str] = {}
        if pipeline_obj and pipeline_obj.drafts:
            for dn in pipeline_obj.drafts[-1].get("nodes", []):
                nid = dn.get("id", "")
                nname = dn.get("label", "") or dn.get("data", {}).get("label", "") or dn.get("type", "")
                if nid:
                    node_name_map[nid] = nname

        for node_id, result in node_results.items():
            rows_extracted = result.get("rows_extracted", 0)
            rows_loaded = result.get("rows_extracted", 0)  # For source nodes, loaded = extracted on success
            bytes_staged = result.get("bytes_staged", 0)
            node_status = result.get("status", "unknown")

            total_rows_extracted += rows_extracted
            total_rows_loaded += rows_loaded if node_status == "success" else 0
            total_bytes += bytes_staged

            node_metrics_list.append({
                "node_id": node_id,
                "node_name": node_name_map.get(node_id, node_id),
                "rows_produced": rows_extracted,
                "bytes_scanned": bytes_staged,
                "duration_ms": transfer_run.duration_ms,
                "state": "SUCCESS" if node_status == "success" else "FAILED",
            })

        execution_metrics = {
            "nodes": node_metrics_list,
            "aggregate": {
                "total_rows_produced": total_rows_extracted or None,
                "total_bytes_scanned": total_bytes or None,
                "total_duration_ms": transfer_run.duration_ms,
                "total_credits_consumed": None,
                "node_count": len(node_metrics_list),
                "nodes_succeeded": sum(1 for n in node_metrics_list if n.get("state") == "SUCCESS"),
                "nodes_failed": sum(1 for n in node_metrics_list if n.get("state") == "FAILED"),
            },
        }

    # Enrich nodes with node_name from pipeline draft (if not already present)
    if execution_metrics.get("nodes"):
        _enrich_pipeline = (
            db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if _enrich_pipeline and _enrich_pipeline.drafts:
            _name_map: dict[str, str] = {}
            for _dn in _enrich_pipeline.drafts[-1].get("nodes", []):
                _nid = _dn.get("id", "")
                _nname = _dn.get("label", "") or _dn.get("data", {}).get("label", "") or _dn.get("type", "")
                if _nid:
                    _name_map[_nid] = _nname
            for _node in execution_metrics["nodes"]:
                if not _node.get("node_name"):
                    _node["node_name"] = _name_map.get(_node.get("node_id", ""), _node.get("node_id", ""))

    response = _build_metrics_response(
        run_id=transfer_run.id,
        pipeline_id=pipeline_id,
        execution_metrics=execution_metrics,
        cached=True,
        stale_warning=stale_warning,
    ).model_dump(mode="json")

    # Include variable_results from post-processing if present
    variable_results = metrics_data.get("variable_results")
    if variable_results:
        response["variable_results"] = variable_results

    return success_response(data=response)


def _compute_aggregate_metrics(node_metrics_list: list[dict]) -> dict:
    """Compute aggregate metrics from a list of per-node metrics."""
    total_rows = 0
    total_bytes = 0
    total_duration = 0
    total_credits = 0.0
    nodes_succeeded = 0
    nodes_failed = 0

    for nm in node_metrics_list:
        if nm.get("rows_produced") is not None:
            total_rows += nm["rows_produced"]
        if nm.get("bytes_scanned") is not None:
            total_bytes += nm["bytes_scanned"]
        if nm.get("duration_ms") is not None:
            total_duration += nm["duration_ms"]
        if nm.get("credits_consumed") is not None:
            total_credits += nm["credits_consumed"]
        state = nm.get("state")
        if state == "SUCCESS":
            nodes_succeeded += 1
        elif state == "FAILED":
            nodes_failed += 1

    return {
        "total_rows_produced": total_rows or None,
        "total_bytes_scanned": total_bytes or None,
        "total_duration_ms": total_duration or None,
        "total_credits_consumed": total_credits or None,
        "node_count": len(node_metrics_list),
        "nodes_succeeded": nodes_succeeded,
        "nodes_failed": nodes_failed,
    }


def _build_metrics_response(
    run_id: UUID,
    pipeline_id: UUID,
    execution_metrics: dict,
    cached: bool,
    stale_warning: str | None,
) -> ExecutionMetricsResponse:
    """Build an ExecutionMetricsResponse from raw metrics data."""
    nodes_data = execution_metrics.get("nodes", [])
    aggregate_data = execution_metrics.get("aggregate")

    node_metrics = [
        NodeMetrics(
            node_id=n.get("node_id", "unknown"),
            node_name=n.get("node_name"),
            query_id=n.get("query_id"),
            rows_produced=n.get("rows_produced"),
            bytes_scanned=n.get("bytes_scanned"),
            duration_ms=n.get("duration_ms"),
            credits_consumed=n.get("credits_consumed"),
            partitions_scanned=n.get("partitions_scanned"),
            partitions_total=n.get("partitions_total"),
            spill_to_local_storage_bytes=n.get("spill_to_local_storage_bytes"),
            spill_to_remote_storage_bytes=n.get("spill_to_remote_storage_bytes"),
            state=n.get("state"),
        )
        for n in nodes_data
    ]

    aggregate = None
    if aggregate_data:
        aggregate = AggregateMetrics(
            total_rows_produced=aggregate_data.get("total_rows_produced"),
            total_bytes_scanned=aggregate_data.get("total_bytes_scanned"),
            total_duration_ms=aggregate_data.get("total_duration_ms"),
            total_credits_consumed=aggregate_data.get("total_credits_consumed"),
            node_count=aggregate_data.get("node_count"),
            nodes_succeeded=aggregate_data.get("nodes_succeeded"),
            nodes_failed=aggregate_data.get("nodes_failed"),
        )

    return ExecutionMetricsResponse(
        run_id=run_id,
        pipeline_id=pipeline_id,
        nodes=node_metrics,
        aggregate=aggregate,
        cached=cached,
        stale_warning=stale_warning,
    )


# --- Live Logs Streaming Endpoints ---


async def _log_event_generator(
    request: Request,
    transfer_run: TransferRun,
    runtime: SystemRuntime,
    db: Session,
) -> AsyncGenerator[dict, None]:
    """Async generator that streams log events from the runtime provider.

    Yields SSE-formatted events for each log entry. Persists log entries to
    the TransferRun.tasks array. Emits a final 'complete' or 'error' event.
    Handles client disconnect gracefully by continuing to persist logs.
    """
    import json as _json

    query_ids: dict = (transfer_run.metrics or {}).get("query_ids", {})
    provider = get_runtime_provider(runtime.runtime_type, runtime.config)

    has_error = False
    error_message = ""

    try:
        async for log_entry in provider.stream_execution_logs(query_ids):
            entry_dict = {
                "query_id": log_entry.get("query_id"),
                "node_id": log_entry.get("node_id", "unknown"),
                "timestamp": log_entry.get("timestamp", datetime.now(timezone.utc).isoformat()),
                "state": log_entry.get("state", "UNKNOWN"),
                "message": log_entry.get("message"),
            }

            # Persist to database
            tasks = list(transfer_run.tasks or [])
            tasks.append(entry_dict)
            transfer_run.tasks = tasks
            try:
                db.commit()
                db.refresh(transfer_run)
            except Exception:
                db.rollback()

            # Check if client is still connected before yielding
            if await request.is_disconnected():
                continue

            yield {
                "event": "log",
                "data": _json.dumps(entry_dict),
            }

    except Exception as e:
        has_error = True
        error_message = str(e)
        pass

        error_entry = {
            "node_id": "system",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "state": "ERROR",
            "message": error_message,
        }
        tasks = list(transfer_run.tasks or [])
        tasks.append(error_entry)
        transfer_run.tasks = tasks
        try:
            db.commit()
        except Exception:
            db.rollback()

    # Emit final event
    import json as _json2

    if not await request.is_disconnected():
        if has_error:
            yield {
                "event": "error",
                "data": _json2.dumps({"message": error_message}),
            }
        else:
            yield {
                "event": "complete",
                "data": _json2.dumps({"message": "All queries completed"}),
            }


@router.get("/{id}/runs/{run_id}/logs/stream")
async def stream_pipeline_run_logs(
    id: str,
    run_id: str,
    request: Request,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Stream live execution logs via Server-Sent Events (SSE).

    Invokes the runtime provider's stream_execution_logs method and forwards
    log entries as SSE events. Each log entry is also persisted to the
    TransferRun.tasks array. Emits a final 'complete' or 'error' event.
    """
    if EventSourceResponse is None:
        raise HTTPException(
            status_code=501,
            detail="SSE streaming not available. Install sse-starlette package.",
        )

    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    query_ids = (transfer_run.metrics or {}).get("query_ids", {})
    if not query_ids:
        # Check if this is a Temporal-orchestrated execution
        execution_mode = (transfer_run.metrics or {}).get("execution_mode")
        workflow_id = (transfer_run.metrics or {}).get("workflow_id")

        if execution_mode in ("temporal", "component_orchestrator") and workflow_id:
            # Stream logs from the configured backend (Redis or Python/memory).
            # Both backends expose an async generator yielding log dicts.
            import os
            import asyncio
            import json as _json3
            streaming_mode = (os.getenv("SSE_LOG_STREAMING_MODE", "redis")).strip().lower()

            if streaming_mode == "python":
                from app.temporal.log_stream_memory import stream_logs_memory
                log_source = stream_logs_memory(workflow_id)
            else:
                from app.temporal.log_stream import stream_logs
                last_event_id = request.headers.get("Last-Event-ID", "0")
                log_source = stream_logs(workflow_id, last_id=last_event_id)

            async def _stream_sse():
                async for log_entry in log_source:
                    if await request.is_disconnected():
                        break

                    # Keep-alive heartbeat
                    if log_entry.get("_event") == "heartbeat":
                        yield {"event": "ping", "data": ""}
                        continue

                    # Terminal completion event
                    if log_entry.get("_event") == "complete":
                        db_status = log_entry.get("status", "")
                        if not db_status or db_status == "running":
                            for _ in range(5):
                                db.expire(transfer_run)
                                db.refresh(transfer_run)
                                db_status = transfer_run.status or ""
                                if db_status != "running":
                                    break
                                await asyncio.sleep(1)
                        if db_status == "running":
                            db_status = log_entry.get("status", "success")

                        yield {
                            "event": "complete",
                            "data": _json3.dumps({
                                "_event": "complete",
                                "message": log_entry.get("message", f"Pipeline extraction {db_status}"),
                                "status": db_status,
                                "workflow_id": workflow_id,
                            }),
                        }
                        break

                    # Regular log line
                    log_entry.pop("_stream_id", None)
                    yield {
                        "event": "log",
                        "data": _json3.dumps({**log_entry, "_event": "log"}),
                    }

            return EventSourceResponse(
                _stream_sse(),
                ping=20,
                ping_message_factory=lambda: {"comment": "keep-alive"},
            )

        elif execution_mode in ("per_node", "temporal", "single_node") or transfer_run.status in ("success", "failed"):
            # Fallback: stream persisted logs from metrics
            async def _stream_persisted_logs():
                import json as _json3
                logs = (transfer_run.metrics or {}).get("logs", [])
                for log_entry in logs:
                    payload = {**log_entry, "_event": "log"}
                    yield {
                        "event": "log",
                        "data": _json3.dumps(payload),
                    }
                # Final event
                status = transfer_run.status or "unknown"
                event_type = "complete" if status == "success" else "error"
                node_results = (transfer_run.metrics or {}).get("node_results", {})
                yield {
                    "event": event_type,
                    "data": _json3.dumps({
                        "_event": event_type,
                        "message": f"Pipeline execution {status}",
                        "status": status,
                        "node_results": node_results,
                    }),
                }
            return EventSourceResponse(_stream_persisted_logs())

        raise HTTPException(
            status_code=404,
            detail="No query IDs found for this run. The pipeline may not have been executed yet.",
        )

    runtime = _resolve_runtime_for_run(db, transfer_run, ctx.workspace_id)

    return EventSourceResponse(
        _log_event_generator(request, transfer_run, runtime, db)
    )


@router.get("/{id}/runs/{run_id}/logs")
async def get_pipeline_run_logs(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Return persisted log entries from the TransferRun tasks array.

    Returns the full execution log that was persisted during streaming
    or execution.
    """
    transfer_run = (
        db.query(TransferRun)
        .filter(
            TransferRun.id == UUID(run_id),
            TransferRun.workspace_id == ctx.workspace_id,
            TransferRun.runner_type == "pipeline",
            TransferRun.runner_id == UUID(id),
            TransferRun.deleted_at.is_(None),
        )
        .first()
    )

    if transfer_run is None:
        raise HTTPException(status_code=404, detail="Transfer run not found")

    # Collect logs from both tasks (batch tracker) and metrics["logs"] (execution logs)
    log_entries = []

    # Execution logs from metrics (source node detailed logs)
    execution_logs = (transfer_run.metrics or {}).get("logs", [])
    for entry in execution_logs:
        log_entries.append(
            LogEntry(
                query_id=None,
                node_id=entry.get("stage", "source"),
                timestamp=entry.get("timestamp", datetime.now(timezone.utc).isoformat()),
                state=entry.get("stage", "UNKNOWN"),
                message=entry.get("message"),
            )
        )

    # Legacy task-based logs (from SSE streaming of runtime queries)
    tasks = transfer_run.tasks or []
    for task in tasks:
        # Skip batch tracker entries (they have batch_num but no message)
        if "batch_num" in task and "message" not in task:
            continue
        log_entries.append(
            LogEntry(
                query_id=task.get("query_id"),
                node_id=task.get("node_id", "unknown"),
                timestamp=task.get("timestamp", datetime.now(timezone.utc).isoformat()),
                state=task.get("state", "UNKNOWN"),
                message=task.get("message"),
            )
        )

    data = [entry.model_dump(mode="json") for entry in log_entries]
    return success_response(data=data)


# --- Pipeline Component Endpoints ---


@router.get("/{id}/components")
async def list_pipeline_components(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List all components for a pipeline."""
    components = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.pipeline_id == UUID(id),
            PipelineComponent.workspace_id == ctx.workspace_id,
            PipelineComponent.deleted_at.is_(None),
        )
        .all()
    )
    data = [PipelineComponentResponse.model_validate(c).model_dump(mode="json") for c in components]
    return success_response(data=data)


@router.get("/{id}/components/{node_id}")
async def get_pipeline_component(
    id: str,
    node_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a single pipeline component by node_id."""
    component = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.pipeline_id == UUID(id),
            PipelineComponent.node_id == node_id,
            PipelineComponent.workspace_id == ctx.workspace_id,
            PipelineComponent.deleted_at.is_(None),
        )
        .first()
    )
    if not component:
        raise HTTPException(status_code=404, detail="PipelineComponent not found")
    return success_response(data=PipelineComponentResponse.model_validate(component).model_dump(mode="json"))


def _regenerate_code_for_component(
    pipeline_id: UUID,
    node_id: str,
    config: dict,
    db: Session,
    node_type: str | None = None,
) -> str | None:
    """Generate SQL from config using the component factory.

    Resolves the node_type from the provided parameter, or falls back to
    config-based detection (transformType for transform nodes).
    Returns the generated SQL string, or None if generation is not applicable
    or fails.
    """
    from app.services.pipelines.components import build_component

    # Resolve qualified node_type
    resolved_type: str | None = node_type
    if not resolved_type:
        transform_type = config.get("transformType")
        if transform_type:
            resolved_type = f"transform-pipeline:{transform_type}"

    if not resolved_type:
        return None

    try:
        # Strip frontend-cached generatedCode from config before generation
        clean_config = {k: v for k, v in config.items() if k != "generatedCode"}

        component = build_component(resolved_type)
        sql = component.config_to_code(clean_config, "sql").strip()
        return sql if sql and "No template" not in sql and "{{" not in sql else None
    except Exception:
        return None


@router.patch("/{id}/components/{node_id}")
async def upsert_pipeline_component(
    id: str,
    node_id: str,
    body: PipelineComponentUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Upsert a pipeline component."""
    existing = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.pipeline_id == UUID(id),
            PipelineComponent.node_id == node_id,
            PipelineComponent.workspace_id == ctx.workspace_id,
            PipelineComponent.deleted_at.is_(None),
        )
        .first()
    )

    update_data = body.model_dump(exclude_unset=True)

    # node_type is used only for code generation, not stored on the model
    incoming_node_type = update_data.pop("node_type", None)

    # Regenerate SQL whenever config is updated so the stored code stays in
    # sync with the user's current settings.
    # SKIP regeneration if code_modified is true — user manually edited code takes priority.
    if "config" in update_data and update_data["config"]:
        is_user_modified = update_data.get("code_modified", False)
        if not is_user_modified:
            new_sql = _regenerate_code_for_component(UUID(id), node_id, update_data["config"], db, incoming_node_type)
            if new_sql:
                update_data["code"] = new_sql

    if existing:
        for key, value in update_data.items():
            setattr(existing, key, value)
        existing.updated_by = ctx.user.user_id
        existing.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(existing)
        return success_response(data=PipelineComponentResponse.model_validate(existing).model_dump(mode="json"))
    else:
        component = PipelineComponent(
            pipeline_id=UUID(id),
            node_id=node_id,
            workspace_id=ctx.workspace_id,
            created_by=ctx.user.user_id,
            updated_by=ctx.user.user_id,
            **update_data,
        )
        db.add(component)
        db.commit()
        db.refresh(component)
        return success_response(data=PipelineComponentResponse.model_validate(component).model_dump(mode="json"))


@router.post("/{id}/components/batch", status_code=200)
async def batch_sync_pipeline_components(
    id: str,
    body: list[PipelineComponentBatchItem],
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Batch sync (replace-all upsert) pipeline components.

    Deletes all existing components for the pipeline and inserts the provided
    set as the new complete state. This is used when the user exits the
    workspace to persist all accumulated component changes in a single request.
    """
    pipeline_id = UUID(id)

    # Verify pipeline exists and belongs to workspacee
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == ctx.workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    # Delete all existing components for this pipeline
    db.query(PipelineComponent).filter(
        PipelineComponent.pipeline_id == pipeline_id,
        PipelineComponent.workspace_id == ctx.workspace_id,
    ).delete(synchronize_session="fetch")

    # Insert the new set of components
    new_components = []
    for item in body:
        code = item.code
        # Regenerate code from config if user hasn't manually modified it
        if not item.code_modified and item.config:
            new_sql = _regenerate_code_for_component(pipeline_id, item.node_id, item.config, db, item.node_type)
            if new_sql:
                code = new_sql
        component = PipelineComponent(
            pipeline_id=pipeline_id,
            node_id=item.node_id,
            code=code,
            language=item.language,
            config=item.config,
            node_timeout_ms=item.node_timeout_ms,
            code_modified=item.code_modified,
            workspace_id=ctx.workspace_id,
            created_by=ctx.user.user_id,
            updated_by=ctx.user.user_id,
        )
        db.add(component)
        new_components.append(component)

    db.commit()

    # Refresh all to get server-generated fields (id, created_at, etc.)
    for component in new_components:
        db.refresh(component)

    data = [PipelineComponentResponse.model_validate(c).model_dump(mode="json") for c in new_components]
    return success_response(data=data)
