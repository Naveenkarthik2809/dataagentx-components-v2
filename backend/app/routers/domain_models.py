"""
Domain Models router — CRUD + sub-resource PUT endpoints for entities, events, rules.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.semantic import DomainModel
from app.schemas.semantic import DomainModelCreate, DomainModelResponse, DomainModelUpdate
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(DomainModel)


@router.get("", response_model=list[DomainModelResponse])
async def list_domain_models(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return items


@router.get("/{id}", response_model=DomainModelResponse)
async def get_domain_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=DomainModelResponse, status_code=201)
async def create_domain_model(
    body: DomainModelCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=DomainModelResponse)
async def update_domain_model(
    id: str,
    body: DomainModelUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/{id}", status_code=204)
async def delete_domain_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Sub-resource PUT endpoints ───────────────────────────────────────────────


@router.put("/{id}/entities", response_model=DomainModelResponse)
async def update_entities(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"entities": body})


@router.put("/{id}/events", response_model=DomainModelResponse)
async def update_events(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"events": body})


@router.put("/{id}/rules", response_model=DomainModelResponse)
async def update_rules(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"rules": body})
