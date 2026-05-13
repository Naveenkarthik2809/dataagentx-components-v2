"""
Pipeline Projects router — CRUD for pipeline projects within a workspace.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.pipeline_projects import PipelineProject
from app.schemas.pipeline_projects import (
    PipelineProjectCreate,
    PipelineProjectResponse,
    PipelineProjectUpdate,
)
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(PipelineProject)


@router.get("", response_model=list[PipelineProjectResponse])
async def list_pipeline_projects(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return items


@router.get("/{id}", response_model=PipelineProjectResponse)
async def get_pipeline_project(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=PipelineProjectResponse, status_code=201)
async def create_pipeline_project(
    body: PipelineProjectCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    # Inject owner_id from authenticated user context
    data["owner_id"] = ctx.user.user_id
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=PipelineProjectResponse)
async def update_pipeline_project(
    id: str,
    body: PipelineProjectUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/{id}", status_code=204)
async def delete_pipeline_project(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)
