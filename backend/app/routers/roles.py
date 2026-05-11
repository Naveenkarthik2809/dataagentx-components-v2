"""
Roles router — CRUD for roles + user_roles assignment within a workspace.
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.workspaces import Role, UserRole
from app.schemas.workspaces import (
    RoleCreate,
    RoleResponse,
    RoleUpdate,
    UserRoleCreate,
    UserRoleResponse,
)
from app.services.base import GenericCRUDService

router = APIRouter()
service = GenericCRUDService(Role)
user_role_service = GenericCRUDService(UserRole)


@router.get("", response_model=list[RoleResponse])
async def list_roles(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return items


@router.get("/{id}", response_model=RoleResponse)
async def get_role(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=RoleResponse, status_code=201)
async def create_role(
    body: RoleCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=RoleResponse)
async def update_role(
    id: str,
    body: RoleUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/{id}", status_code=204)
async def delete_role(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── User-Role Assignment ────────────────────────────────────────────────────


@router.get("/user-roles", response_model=list[UserRoleResponse])
async def list_user_roles(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = user_role_service.list(
        db, ctx.workspace_id, pagination, include_deleted=include_deleted
    )
    return items


@router.post("/user-roles", response_model=UserRoleResponse, status_code=201)
async def assign_user_role(
    body: UserRoleCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return user_role_service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/user-roles/{id}", status_code=204)
async def remove_user_role(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    user_role_service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)
