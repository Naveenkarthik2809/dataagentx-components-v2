"""
Audit Logs router — list + retrieve ONLY (no create/update/delete from API).

Audit logs are append-only and created internally by the system.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.admin import AuditLog
from app.schemas.admin import AuditLogResponse
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(AuditLog)


@router.get("")
async def list_audit_logs(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
):
    items, meta = service.list(db, ctx.workspace_id, pagination)
    data = [AuditLogResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_audit_log(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=AuditLogResponse.model_validate(item).model_dump(mode="json"))
