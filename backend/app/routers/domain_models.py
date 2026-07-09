"""
Domain Models router — CRUD + sub-resource PUT endpoints for entities, events, rules.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.semantic import DomainModel
from app.schemas.semantic import DomainModelCreate, DomainModelResponse, DomainModelUpdate
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(DomainModel)


@router.get("")
async def list_domain_models(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    data = [DomainModelResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_domain_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=DomainModelResponse.model_validate(item).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_domain_model(
    body: DomainModelCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=DomainModelResponse.model_validate(item).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_domain_model(
    id: str,
    body: DomainModelUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=DomainModelResponse.model_validate(item).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_domain_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Sub-resource PUT endpoints ───────────────────────────────────────────────


@router.put("/{id}/entities")
async def update_entities(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"entities": body})
    return success_response(data=DomainModelResponse.model_validate(item).model_dump(mode="json"))


@router.put("/{id}/events")
async def update_events(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"events": body})
    return success_response(data=DomainModelResponse.model_validate(item).model_dump(mode="json"))


@router.put("/{id}/rules")
async def update_rules(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"rules": body})
    return success_response(data=DomainModelResponse.model_validate(item).model_dump(mode="json"))
