"""
Model Versions router — CRUD endpoints for model version snapshots.

Supports creating, listing, retrieving, restoring, and setting default versions
for both semantic and domain models.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.semantic import DomainModel, SemanticModel
from app.schemas.model_version import ModelType, ModelVersionCreate, ModelVersionListItem, ModelVersionResponse
from app.schemas.semantic import DomainModelResponse, SemanticModelResponse
from app.services.model_versions import ModelVersionService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = ModelVersionService()


def _serialize_parent_model(model) -> dict:
    """Serialize a parent model (SemanticModel or DomainModel) to a JSON-safe dict."""
    if isinstance(model, SemanticModel):
        return SemanticModelResponse.model_validate(model).model_dump(mode="json")
    elif isinstance(model, DomainModel):
        return DomainModelResponse.model_validate(model).model_dump(mode="json")
    return {}


@router.post("", status_code=201)
async def create_version(
    body: ModelVersionCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.create_version(db, ctx.workspace_id, UUID(ctx.user.user_id), body)
    return success_response(
        data=ModelVersionResponse.model_validate(item).model_dump(mode="json"),
        status_code=201,
    )


@router.get("")
async def list_versions(
    model_id: str = Query(..., description="UUID of the parent model"),
    model_type: ModelType = Query(..., description="Type of model (semantic or domain)"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
):
    items, meta = service.list_versions(db, ctx.workspace_id, UUID(model_id), model_type, pagination)
    data = [ModelVersionListItem.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_version(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get_version(db, ctx.workspace_id, UUID(id))
    return success_response(data=ModelVersionResponse.model_validate(item).model_dump(mode="json"))


@router.post("/{id}/restore")
async def restore_version(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    updated_model = service.restore_version(db, ctx.workspace_id, UUID(ctx.user.user_id), UUID(id))
    return success_response(data=_serialize_parent_model(updated_model))


@router.post("/{id}/set-default")
async def set_default_version(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.set_default_version(db, ctx.workspace_id, UUID(ctx.user.user_id), UUID(id))
    return success_response(data=ModelVersionListItem.model_validate(item).model_dump(mode="json"))
