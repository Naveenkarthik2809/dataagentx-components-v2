"""
Pipeline Projects router — CRUD for pipeline projects within a workspace.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.schemas.pipeline_projects import (
    PipelineProjectCreate,
    PipelineProjectResponse,
    PipelineProjectUpdate,
)
from app.services.pipeline_projects import PipelineProjectService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = PipelineProjectService()


@router.get("")
async def list_pipeline_projects(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
    search: Optional[str] = Query(None, description="Search by project name or description"),
    status: Optional[str] = Query(None, description="Filter by status (active, draft, archived)"),
    sort: Optional[str] = Query(None, description="Sort field (name, environment, created_at, updated_at)"),
    order: Optional[str] = Query("asc", description="Sort order (asc or desc)"),
):
    items, meta = service.list(
        db,
        ctx.workspace_id,
        pagination,
        include_deleted=include_deleted,
        search=search,
        status=status,
        sort=sort,
        order=order,
        user_id=UUID(ctx.user.user_id),
    )
    data = [PipelineProjectResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_pipeline_project(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get_with_permission(db, UUID(id), ctx.workspace_id, UUID(ctx.user.user_id))
    return success_response(data=PipelineProjectResponse.model_validate(item).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_pipeline_project(
    body: PipelineProjectCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    # Inject owner_id from authenticated user context
    data["owner_id"] = ctx.user.user_id
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)

    # Grant owner permission on the new pipeline project
    from app.services.resource_permission_service import ResourcePermissionService
    perm_service = ResourcePermissionService(db)
    perm_service.grant_owner(
        workspace_id=ctx.workspace_id,
        user_id=UUID(ctx.user.user_id),
        resource_type="pipeline_project",
        resource_id=item.id,
        granted_by=UUID(ctx.user.user_id),
    )
    db.commit()

    return success_response(
        data=PipelineProjectResponse.model_validate(item).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_pipeline_project(
    id: str,
    body: PipelineProjectUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=PipelineProjectResponse.model_validate(item).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_pipeline_project(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)
