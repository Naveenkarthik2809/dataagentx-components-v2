"""
Connections router — CRUD + test connection + discover schema.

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
from app.models.data import Connection
from app.schemas.data import ConnectionCreate, ConnectionResponse, ConnectionUpdate
from app.services.base import GenericCRUDService
from app.services.connectors import test_connection as svc_test_connection
from app.services.connectors import discover_schema as svc_discover_schema

router = APIRouter()
service = GenericCRUDService(Connection)


@router.get("")
async def list_connections(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return success_response(
        data=[ConnectionResponse.model_validate(i).model_dump(mode="json") for i in items],
        meta=meta.to_dict(),
    )


@router.get("/{id}")
async def get_connection(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=ConnectionResponse.model_validate(item).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_connection(
    body: ConnectionCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=ConnectionResponse.model_validate(item).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_connection(
    id: str,
    body: ConnectionUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=ConnectionResponse.model_validate(item).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_connection(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Custom Actions ───────────────────────────────────────────────────────────


@router.post("/{id}/test")
async def test_connection(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    result = svc_test_connection(db, UUID(id), ctx.workspace_id)
    return success_response(data=result)


@router.get("/{id}/discover-schema")
async def discover_schema(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    result = svc_discover_schema(db, UUID(id), ctx.workspace_id)
    return success_response(data=result)
