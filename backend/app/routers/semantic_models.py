"""
Semantic Models router — CRUD + sub-resource PUT endpoints for tables, mappings,
relations, rules, metrics, and security.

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
from app.models.semantic import SemanticModel
from app.schemas.semantic import (
    SemanticModelCreate,
    SemanticModelResponse,
    SemanticModelUpdate,
)
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(SemanticModel)


def _serialize(item) -> dict:
    """Serialize a SemanticModel ORM instance to a JSON-safe dict."""
    return SemanticModelResponse.model_validate(item).model_dump(mode="json")


@router.get("")
async def list_semantic_models(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return success_response(data=[_serialize(item) for item in items], meta=meta.to_dict())


@router.get("/{id}")
async def get_semantic_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=_serialize(item))


@router.post("", status_code=201)
async def create_semantic_model(
    body: SemanticModelCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=_serialize(item), status_code=201)


@router.put("/{id}")
async def update_semantic_model(
    id: str,
    body: SemanticModelUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=_serialize(item))


@router.delete("/{id}", status_code=204)
async def delete_semantic_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Sub-resource PUT endpoints ───────────────────────────────────────────────


@router.put("/{id}/tables")
async def update_tables(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"tables": body})
    return success_response(data=_serialize(item))


@router.put("/{id}/mappings")
async def update_mappings(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"mappings": body})
    return success_response(data=_serialize(item))


@router.put("/{id}/relations")
async def update_relations(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"relations": body})
    return success_response(data=_serialize(item))


@router.put("/{id}/rules")
async def update_rules(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(
        db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"validation_rules": body}
    )
    return success_response(data=_serialize(item))


@router.put("/{id}/metrics")
async def update_metrics(
    id: str,
    body: list = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"metrics": body})
    return success_response(data=_serialize(item))


@router.put("/{id}/security")
async def update_security(
    id: str,
    body: dict = Body(...),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"security": body})
    return success_response(data=_serialize(item))
