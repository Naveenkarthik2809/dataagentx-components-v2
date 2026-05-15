"""
Data Sources router — CRUD + introspection for unified sources + destinations.

Supports filtering by direction ('source' or 'destination') via query param.
Includes introspection endpoints (test, schemas, tables, metadata) that use
raw connector configuration without requiring a saved record.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import error_response, success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.data import DataSource
from app.schemas.data import DataSourceCreate, DataSourceResponse, DataSourceUpdate
from app.services.base import GenericCRUDService
from app.services.connectors import test_connection as svc_test_connection
from app.services.connectors import discover_schema as svc_discover_schema
from app.services.connectors.factory import build_connector
from app.schemas.connectors import (
    IntrospectionRequest,
    SchemaIntrospectionRequest,
    TableIntrospectionRequest,
)

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(DataSource)


# ─── CRUD Endpoints ───────────────────────────────────────────────────────────


@router.get("")
async def list_data_sources(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    direction: str | None = Query(None, description="Filter by 'source' or 'destination'"),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    if direction:
        items = [i for i in items if i.direction == direction]
    return success_response(
        data=[DataSourceResponse.model_validate(i).model_dump(mode="json") for i in items],
        meta=meta.to_dict(),
    )


@router.get("/{id}")
async def get_data_source(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=DataSourceResponse.model_validate(item).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_data_source(
    body: DataSourceCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    # Override owner_id with the resolved internal user ID from auth context
    data["owner_id"] = ctx.user.user_id
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=DataSourceResponse.model_validate(item).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_data_source(
    id: str,
    body: DataSourceUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=DataSourceResponse.model_validate(item).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_data_source(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Introspection Endpoints (raw config, no DB record needed) ────────────────


@router.post("/test")
async def test_connection_raw(
    body: IntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """Test connection using raw config (no saved DataSource record needed)."""
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)

    try:
        result = connector.test_connection(body.config)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


@router.post("/schemas")
async def list_schemas(
    body: IntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """List all schemas in the database using raw config."""
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)

    try:
        result = connector.fetch_schemas(body.config)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


@router.post("/tables")
async def list_tables(
    body: SchemaIntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """List tables within a specific schema using raw config."""
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)

    try:
        result = connector.list_tables(body.config, body.schema_name)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


@router.post("/metadata")
async def get_table_metadata(
    body: TableIntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """Get column-level metadata for a specific table using raw config."""
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)

    try:
        result = connector.get_table_metadata(body.config, body.schema_name, body.table_name)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


@router.post("/full-metadata")
async def get_full_metadata(
    body: IntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """Get combined schemas + tables + columns metadata dump using raw config."""
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)

    try:
        result = connector.get_full_metadata(body.config)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


@router.post("/record-counts")
async def get_record_counts(
    body: IntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """Return approximate row counts for all tables using native fast queries."""
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)

    try:
        result = connector.get_record_counts(body.config)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


@router.post("/full-metadata/table")
async def get_full_metadata_table(
    body: TableIntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """Get full metadata for a single table using raw config."""
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)

    try:
        result = connector.get_table_metadata(body.config, body.schema_name, body.table_name)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


# ─── DB-backed Introspection (uses saved DataSource record) ───────────────────


@router.post("/{id}/test")
async def test_data_source_connection(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Test connectivity for a saved data source."""
    result = svc_test_connection(db, UUID(id), ctx.workspace_id)
    return success_response(data=result)


@router.get("/{id}/discover-schema")
async def discover_data_source_schema(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Discover schema for a saved data source."""
    result = svc_discover_schema(db, UUID(id), ctx.workspace_id)
    return success_response(data=result)


# ─── Custom Actions ───────────────────────────────────────────────────────────


@router.post("/{id}/sync")
async def sync_data_source(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Initiate a sync for a source-type data source."""
    # TODO: Implement sync service
    return success_response(data={"status": "sync_initiated", "data_source_id": id})


@router.get("/{id}/objects")
async def get_data_source_objects(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get the objects (tables/schemas) for a data source."""
    data_source = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=data_source.objects or [])
