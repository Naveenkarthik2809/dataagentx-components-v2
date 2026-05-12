"""
Semantic Models router — CRUD + sub-resource PUT endpoints for tables, mappings,
relations, rules, metrics, and security.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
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


@router.get("", response_model=list[SemanticModelResponse])
async def list_semantic_models(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return items


@router.get("/{id}", response_model=SemanticModelResponse)
async def get_semantic_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=SemanticModelResponse, status_code=201)
async def create_semantic_model(
    body: SemanticModelCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=SemanticModelResponse)
async def update_semantic_model(
    id: str,
    body: SemanticModelUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/{id}", status_code=204)
async def delete_semantic_model(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Sub-resource PUT endpoints ───────────────────────────────────────────────


@router.put("/{id}/tables", response_model=SemanticModelResponse)
async def update_tables(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"tables": body})


@router.put("/{id}/mappings", response_model=SemanticModelResponse)
async def update_mappings(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"mappings": body})


@router.put("/{id}/relations", response_model=SemanticModelResponse)
async def update_relations(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"relations": body})


@router.put("/{id}/rules", response_model=SemanticModelResponse)
async def update_rules(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(
        db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"validation_rules": body}
    )


@router.put("/{id}/metrics", response_model=SemanticModelResponse)
async def update_metrics(
    id: str,
    body: list,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"metrics": body})


@router.put("/{id}/security", response_model=SemanticModelResponse)
async def update_security(
    id: str,
    body: dict,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, {"security": body})
