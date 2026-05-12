"""
Billing router — CRUD + usage endpoint.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.admin import Billing
from app.schemas.admin import BillingCreate, BillingResponse, BillingUpdate
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Billing)


@router.get("", response_model=list[BillingResponse])
async def list_billing(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return items


@router.get("/usage")
async def get_usage(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get current usage snapshot for the workspace."""
    # Return the latest billing record's usage_snapshot
    latest = (
        db.query(Billing)
        .filter(
            Billing.workspace_id == ctx.workspace_id,
            Billing.deleted_at.is_(None),
        )
        .order_by(Billing.created_at.desc())
        .first()
    )
    if latest and latest.usage_snapshot:
        return latest.usage_snapshot
    return {}


@router.get("/{id}", response_model=BillingResponse)
async def get_billing(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=BillingResponse, status_code=201)
async def create_billing(
    body: BillingCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=BillingResponse)
async def update_billing(
    id: str,
    body: BillingUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/{id}", status_code=204)
async def delete_billing(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)
