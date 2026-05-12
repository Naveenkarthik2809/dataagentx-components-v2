"""
Operations router — CRUD + alert acknowledge/resolve actions.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.operations import Operation
from app.schemas.operations import OperationCreate, OperationResponse, OperationUpdate
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Operation)


@router.get("", response_model=list[OperationResponse])
async def list_operations(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return items


@router.get("/{id}", response_model=OperationResponse)
async def get_operation(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=OperationResponse, status_code=201)
async def create_operation(
    body: OperationCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=OperationResponse)
async def update_operation(
    id: str,
    body: OperationUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/{id}", status_code=204)
async def delete_operation(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Alert Actions ────────────────────────────────────────────────────────────


@router.put("/alerts/{alert_id}/acknowledge", response_model=OperationResponse)
async def acknowledge_alert(
    alert_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Acknowledge an alert within an operation's alerts array."""
    from datetime import datetime, timezone

    # Find the operation containing this alert
    operations = (
        db.query(Operation)
        .filter(
            Operation.workspace_id == ctx.workspace_id,
            Operation.deleted_at.is_(None),
        )
        .all()
    )

    for op in operations:
        alerts = op.alerts or []
        for alert in alerts:
            if alert.get("id") == alert_id:
                alert["status"] = "acknowledged"
                alert["acknowledged_at"] = datetime.now(timezone.utc).isoformat()
                op.alerts = alerts
                op.updated_at = datetime.now(timezone.utc)
                op.updated_by = ctx.user.user_id
                db.commit()
                db.refresh(op)
                return op

    raise HTTPException(status_code=404, detail="Resource not found")


@router.put("/alerts/{alert_id}/resolve", response_model=OperationResponse)
async def resolve_alert(
    alert_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Resolve an alert within an operation's alerts array."""
    from datetime import datetime, timezone

    operations = (
        db.query(Operation)
        .filter(
            Operation.workspace_id == ctx.workspace_id,
            Operation.deleted_at.is_(None),
        )
        .all()
    )

    for op in operations:
        alerts = op.alerts or []
        for alert in alerts:
            if alert.get("id") == alert_id:
                alert["status"] = "resolved"
                alert["resolved_at"] = datetime.now(timezone.utc).isoformat()
                op.alerts = alerts
                op.updated_at = datetime.now(timezone.utc)
                op.updated_by = ctx.user.user_id
                db.commit()
                db.refresh(op)
                return op

    raise HTTPException(status_code=404, detail="Resource not found")
