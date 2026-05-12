"""
Pipelines router — CRUD + publish + execute + cancel + retry actions + component management + execution history + data preview.
"""

from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination, paginate_query
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.data import TransferRun
from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime
from app.schemas.data import TransferRunResponse
from app.schemas.execution import DataPreviewResponse, ExecutionOptions
from app.schemas.pipeline_components import (
    PipelineComponentResponse,
    PipelineComponentUpdate,
)
from app.schemas.pipelines import PipelineCreate, PipelineResponse, PipelineUpdate
from app.services.crud.base import GenericCRUDService
from app.services.pipelines import build_pipeline_service
from app.services.pipelines.code_merger import CodeMergerService
from app.services.pipelines.concurrency import ConcurrencyController
from app.services.pipelines.execution_orchestrator import (
    ExecutionOptions as OrchestratorExecutionOptions,
    ExecutionOrchestrator,
)
from app.services.runtimes.factory import get_runtime_provider
from app.services.runtimes.session_pool import SessionPoolManager

router = APIRouter()
service = GenericCRUDService(Pipeline)
pipeline_service = build_pipeline_service()


def _build_execution_orchestrator() -> ExecutionOrchestrator:
    """Build an ExecutionOrchestrator with its required dependencies."""
    code_merger = CodeMergerService()
    session_pool = SessionPoolManager()
    concurrency_controller = ConcurrencyController()
    return ExecutionOrchestrator(
        code_merger=code_merger,
        session_pool=session_pool,
        concurrency_controller=concurrency_controller,
    )


@router.get("", response_model=list[PipelineResponse])
async def list_pipelines(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return items


@router.get("/{id}", response_model=PipelineResponse)
async def get_pipeline(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=PipelineResponse, status_code=201)
async def create_pipeline(
    body: PipelineCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=PipelineResponse)
async def update_pipeline(
    id: str,
    body: PipelineUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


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
    return pipeline_service.publish(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


@router.post("/{id}/execute")
async def execute_pipeline(
    id: str,
    body: ExecutionOptions = ExecutionOptions(),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a pipeline with optional execution options."""
    orchestrator = _build_execution_orchestrator()
    options = OrchestratorExecutionOptions(
        dry_run=body.dry_run,
        retry_count=body.retry_count,
        pipeline_timeout_ms=body.pipeline_timeout_ms,
        force=body.force,
    )
    return await orchestrator.execute(
        db=db,
        pipeline_id=UUID(id),
        workspace_id=ctx.workspace_id,
        actor_id=ctx.user.user_id,
        options=options,
    )


@router.post("/{id}/runs/{run_id}/cancel")
async def cancel_pipeline_run(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Cancel a running pipeline execution."""
    orchestrator = _build_execution_orchestrator()
    return await orchestrator.cancel(
        db=db,
        run_id=UUID(run_id),
        workspace_id=ctx.workspace_id,
    )


@router.post("/{id}/runs/{run_id}/retry")
async def retry_pipeline_run(
    id: str,
    run_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Retry a failed pipeline execution."""
    orchestrator = _build_execution_orchestrator()
    return await orchestrator.retry(
        db=db,
        run_id=UUID(run_id),
        workspace_id=ctx.workspace_id,
        actor_id=ctx.user.user_id,
    )


# --- Execution History Endpoints ---


@router.get("/{id}/runs", response_model=list[TransferRunResponse])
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

    return items


# --- Data Preview Endpoints ---


def _truncate_string_values(rows: list[list[Any]], max_length: int = 1000) -> list[list[Any]]:
    """Truncate string values exceeding max_length with ellipsis."""
    truncated_rows: list[list[Any]] = []
    for row in rows:
        truncated_row: list[Any] = []
        for value in row:
            if isinstance(value, str) and len(value) > max_length:
                truncated_row.append(value[:max_length] + "\u2026")
            else:
                truncated_row.append(value)
        truncated_rows.append(truncated_row)
    return truncated_rows


def _resolve_runtime_for_run(
    db: Session, transfer_run: TransferRun, workspace_id: UUID
) -> SystemRuntime:
    """Resolve the SystemRuntime for a given transfer run's pipeline."""
    pipeline_id = transfer_run.runner_id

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
    system_runtime_id = None

    if drafts:
        active_draft = drafts[-1]
        draft_config = active_draft.get("config", {})
        system_runtime_id = draft_config.get("system_runtime_id")

    if system_runtime_id:
        runtime = (
            db.query(SystemRuntime)
            .filter(
                SystemRuntime.id == system_runtime_id,
                SystemRuntime.workspace_id == workspace_id,
                SystemRuntime.deleted_at.is_(None),
            )
            .first()
        )
        if runtime:
            return runtime

    runtime = (
        db.query(SystemRuntime)
        .filter(
            SystemRuntime.workspace_id == workspace_id,
            SystemRuntime.status == "active",
            SystemRuntime.deleted_at.is_(None),
        )
        .first()
    )

    if runtime is None:
        raise HTTPException(
            status_code=404,
            detail="No active system runtime found for this workspace.",
        )

    return runtime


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

    code_merger = CodeMergerService()
    sorted_node_ids = code_merger._topological_sort(node_ids, [
        (conn.get("source") or conn.get("source_node"), conn.get("target") or conn.get("target_node"))
        for conn in connections
        if (conn.get("source") or conn.get("source_node")) and (conn.get("target") or conn.get("target_node"))
    ])

    return sorted_node_ids[-1]


@router.get("/{id}/runs/{run_id}/preview", response_model=DataPreviewResponse)
async def get_pipeline_run_preview(
    id: str,
    run_id: str,
    limit: int = Query(100, ge=1, le=10000, description="Maximum number of rows to return"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a preview of the final pipeline output (last node in topological order)."""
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
    last_node_id = _get_last_node_id(db, UUID(id), ctx.workspace_id)

    query_id = query_ids.get(last_node_id)
    if not query_id:
        raise HTTPException(
            status_code=404,
            detail=f"No execution data available for node '{last_node_id}'",
        )

    runtime = _resolve_runtime_for_run(db, transfer_run, ctx.workspace_id)
    provider = get_runtime_provider(runtime.runtime_type, runtime.config)
    result = provider.preview_results(query_id=query_id, node_id=last_node_id, limit=limit)

    rows = result.get("rows", [])
    truncated_rows = _truncate_string_values(rows)

    return DataPreviewResponse(
        columns=result.get("columns", []),
        column_types=result.get("column_types", []),
        rows=truncated_rows,
        row_count=len(truncated_rows),
        truncated=any(
            isinstance(v, str) and len(v) > 1000
            for row in rows
            for v in row
        ),
        node_id=last_node_id,
    )


@router.get("/{id}/runs/{run_id}/nodes/{node_id}/preview", response_model=DataPreviewResponse)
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

    return DataPreviewResponse(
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
    )


# --- Pipeline Component Endpoints ---


@router.get("/{id}/components", response_model=list[PipelineComponentResponse])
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
    return components


@router.get("/{id}/components/{node_id}", response_model=PipelineComponentResponse)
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
    return component


@router.patch("/{id}/components/{node_id}", response_model=PipelineComponentResponse)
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

    if existing:
        for key, value in update_data.items():
            setattr(existing, key, value)
        existing.updated_by = ctx.user.user_id
        existing.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(existing)
        return existing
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
        return component
