from dataclasses import asdict

from fastapi import APIRouter, Query

from app.core.response import error_response, success_response
from app.schemas.subscription import OAuthRefreshRequest
from app.services.connectors.registry import connector_registry
from app.services.connectors.service import connector_service

router = APIRouter(prefix="/api/v1/connectors", tags=["connectors"])


@router.get("/registry")
def list_registry():
    connectors = [asdict(c) for c in connector_registry.list_all()]
    return success_response(data=connectors)


@router.get("/registry/{connector_type}")
def get_registry_detail(connector_type: str):
    defn = connector_registry.get(connector_type)
    if defn is None:
        return error_response(
            message=f"Connector type '{connector_type}' not found", status_code=404
        )
    return success_response(data=asdict(defn))


@router.post("/test")
def test_connector(params: dict):
    result = connector_service.test_connection(params)
    return success_response(data=result)


@router.get("/oauth/{connector_type}/authorize")
def oauth_authorize(
    connector_type: str,
    workspace_id: str = Query(default=""),
    redirect_uri: str = Query(default=""),
):
    url = connector_service.get_oauth_authorize_url(connector_type, workspace_id, redirect_uri)
    return success_response(data={"authorize_url": url})


@router.get("/oauth/{connector_type}/callback")
def oauth_callback(connector_type: str, code: str = Query(default="")):
    result = connector_service.handle_oauth_callback(connector_type, code)
    return success_response(data=result)


@router.post("/oauth/{connector_type}/refresh")
def oauth_refresh(connector_type: str, body: OAuthRefreshRequest):
    result = connector_service.refresh_oauth_tokens(body.connector_id)
    return success_response(data=result)


@router.get("/{connector_id}/metadata/schemas")
def get_schemas(connector_id: str):
    schemas = connector_service.get_schemas(connector_id)
    return success_response(data=schemas)


@router.get("/{connector_id}/metadata/tables")
def get_tables(connector_id: str, schema: str | None = Query(default=None)):
    tables = connector_service.get_tables(connector_id, schema)
    return success_response(data=tables)


@router.get("/{connector_id}/metadata/columns/{table_name}")
def get_columns(connector_id: str, table_name: str):
    columns = connector_service.get_columns(connector_id, table_name)
    return success_response(data=columns)
