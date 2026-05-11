"""
Data Endpoints router — CRUD for unified sources + destinations.

Supports filtering by direction ('source' or 'destination') via query param.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.data import DataEndpoint
from app.schemas.data import DataEndpointCreate, DataEndpointResponse, DataEndpointUpdate
from app.services.crud.base import GenericCRUDService
from app.services.data_endpoints import build_data_endpoint_service

router = APIRouter()
service = GenericCRUDService(DataEndpoint)


@router.get("", response_model=list[DataEndpointResponse])
async def list_data_endpoints(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    direction: str | None = Query(None, description="Filter by 'source' or 'destination'"),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    if direction:
        items = [i for i in items if i.direction == direction]
    return items


@router.get("/{id}", response_model=DataEndpointResponse)
async def get_data_endpoint(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    return service.get(db, UUID(id), ctx.workspace_id)


@router.post("", response_model=DataEndpointResponse, status_code=201)
async def create_data_endpoint(
    body: DataEndpointCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)


@router.put("/{id}", response_model=DataEndpointResponse)
async def update_data_endpoint(
    id: str,
    body: DataEndpointUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    return service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)


@router.delete("/{id}", status_code=204)
async def delete_data_endpoint(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Custom Actions ───────────────────────────────────────────────────────────


@router.post("/{id}/sync")
async def sync_data_endpoint(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Initiate a sync for a source-type data endpoint."""
    svc = build_data_endpoint_service()
    return svc.sync(db, UUID(id), ctx.workspace_id, "manual", ctx.user.user_id)


@router.get("/{id}/objects")
async def get_data_endpoint_objects(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get the objects (tables/schemas) for a data endpoint."""
    endpoint = service.get(db, UUID(id), ctx.workspace_id)
    return endpoint.objects or []
