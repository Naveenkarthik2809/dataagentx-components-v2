"""
Workspace Services router — CRUD for workspace service integrations.

Provides:
- Standard CRUD for workspace service configs
- Dynamic connection validation via connector registry
- Dynamic OAuth flow via connector registry (/{service_type}/oauth/*)
- Connection definition endpoint for dynamic UI form rendering

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
🔑 SECURITY: Credentials are encrypted at rest and NEVER returned in responses
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.workspace_service_configs import WorkspaceServiceConfig
from app.schemas.workspace_service_configs import (
    WorkspaceServiceConfigCreate,
    WorkspaceServiceConfigResponse,
    WorkspaceServiceConfigUpdate,
)
from app.services.base import GenericCRUDService
from app.services.connectors import build_connector

router = APIRouter()
service = GenericCRUDService(WorkspaceServiceConfig)


# ─── Request Schemas ──────────────────────────────────────────────────────────


class OAuthInitiateRequest(BaseModel):
    """Request body for OAuth initiation."""
    redirect_uri: Optional[str] = None


class OAuthCallbackRequest(BaseModel):
    """Request body for OAuth callback."""
    code: str
    state: str


# ─── Helper: Resolve Connector ────────────────────────────────────────────────


def _get_connector(service_type: str):
    """Resolve a connector from the registry by service_type. Raises 400 if not found."""
    try:
        return build_connector(service_type)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ─── CRUD Endpoints ───────────────────────────────────────────────────────────


@router.get("")
async def list_workspace_services(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    """List all workspace service configs for the current workspace."""
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    data = [WorkspaceServiceConfigResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_workspace_service(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a workspace service config by ID. Credentials are excluded from response."""
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=WorkspaceServiceConfigResponse.model_validate(item).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_workspace_service(
    body: WorkspaceServiceConfigCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new workspace service config."""
    # Validate that the service_type is a registered connector
    # GitHub and GitLab are managed via git_sync/clients, not the connector registry
    if body.service_type not in ("github", "gitlab"):
        _get_connector(body.service_type)
    data = body.model_dump(exclude_unset=True)
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=WorkspaceServiceConfigResponse.model_validate(item).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_workspace_service(
    id: str,
    body: WorkspaceServiceConfigUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Update a workspace service config."""
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=WorkspaceServiceConfigResponse.model_validate(item).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_workspace_service(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Soft-delete a workspace service config."""
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Connection Validation (Dynamic via Connector) ────────────────────────────


@router.post("/{id}/validate")
async def validate_workspace_service(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Test the connection/credentials for a workspace service config.

    Delegates to the registered connector's test_connection() method.
    """
    record = service.get(db, UUID(id), ctx.workspace_id)
    connector = _get_connector(record.service_type)

    # Merge config + credentials for the connector
    merged_config = {**(record.config or {}), **(record.credentials or {})}
    result = connector.test_connection(merged_config)

    # Update last_validated_at and status based on result
    from datetime import datetime, timezone
    update_data = {
        "last_validated_at": datetime.now(timezone.utc),
        "status": "active" if result.get("success") else "error",
    }
    service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, update_data)

    return success_response(data={
        "id": str(record.id),
        "service_type": record.service_type,
        **result,
    })


# ─── Connection Definition (Dynamic UI Form Schema) ──────────────────────────


@router.get("/definition/{service_type}")
async def get_service_definition(
    service_type: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """Get the connection definition (form schema) for a service type.

    Returns the field definitions and auth methods that the frontend
    can use to dynamically render configuration forms.
    """
    connector = _get_connector(service_type)
    definition = connector.get_connection_definition()
    capabilities = connector.get_capabilities()

    return success_response(data={
        "service_type": service_type,
        "definition": definition,
        "capabilities": {
            "oauth": capabilities.oauth,
            "workspace_service": capabilities.workspace_service,
            "service_operations": capabilities.service_operations,
        },
    })


# ─── Dynamic OAuth Endpoints ─────────────────────────────────────────────────


@router.post("/{service_type}/oauth/initiate")
async def oauth_initiate(
    service_type: str,
    body: OAuthInitiateRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Initiate OAuth flow for any service type.

    Delegates to the registered connector's oauth_initiate() method.
    Returns a redirect URL for the OAuth authorization page.
    """
    connector = _get_connector(service_type)

    if not connector.supports_oauth():
        raise HTTPException(
            status_code=400,
            detail=f"Service type '{service_type}' does not support OAuth authentication.",
        )

    # Build config from environment/settings for OAuth client credentials
    from app.config.settings import settings
    oauth_config = _get_oauth_client_config(service_type, settings)

    redirect_uri = body.redirect_uri or f"{settings.frontend_url}/oauth/callback/{service_type}"

    result = connector.oauth_initiate(oauth_config, redirect_uri)
    return success_response(data={
        "provider": service_type,
        **result,
    })


@router.post("/{service_type}/oauth/callback")
async def oauth_callback(
    service_type: str,
    body: OAuthCallbackRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Complete OAuth flow for any service type.

    Exchanges the authorization code for tokens and creates/updates
    the workspace service config with the obtained credentials.
    """
    connector = _get_connector(service_type)

    if not connector.supports_oauth():
        raise HTTPException(
            status_code=400,
            detail=f"Service type '{service_type}' does not support OAuth authentication.",
        )

    from app.config.settings import settings
    oauth_config = _get_oauth_client_config(service_type, settings)

    # Exchange code for tokens
    tokens = connector.oauth_callback(body.code, body.state, oauth_config)

    # Fetch connected account info (username, avatar, etc.)
    connected_account = {}
    try:
        test_result = connector.test_connection(tokens)
        if test_result.get("success"):
            connected_account = {
                "connected_username": test_result.get("user", ""),
                "connected_scopes": test_result.get("scopes", ""),
            }
    except Exception:
        pass  # Non-critical — proceed without account info

    from datetime import datetime, timezone
    config_data = {
        **connected_account,
        "connected_at": datetime.now(timezone.utc).isoformat(),
    }

    # Create or update the workspace service config with OAuth credentials
    existing = (
        db.query(WorkspaceServiceConfig)
        .filter(
            WorkspaceServiceConfig.workspace_id == ctx.workspace_id,
            WorkspaceServiceConfig.service_type == service_type,
            WorkspaceServiceConfig.auth_method == "oauth",
            WorkspaceServiceConfig.deleted_at.is_(None),
        )
        .first()
    )

    if existing:
        # Update existing OAuth config
        existing.credentials = tokens
        existing.config = {**(existing.config or {}), **config_data}
        existing.status = "active"
        existing.updated_by = ctx.user.user_id
        existing.updated_at = datetime.now(timezone.utc)
        existing.last_validated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(existing)
        return success_response(data=WorkspaceServiceConfigResponse.model_validate(existing).model_dump(mode="json"))
    else:
        # Create new OAuth config
        new_config = WorkspaceServiceConfig(
            workspace_id=ctx.workspace_id,
            service_type=service_type,
            name=f"{service_type.title()} (OAuth)",
            auth_method="oauth",
            credentials=tokens,
            config=config_data,
            status="active",
            last_validated_at=datetime.now(timezone.utc),
            created_by=ctx.user.user_id,
            updated_by=ctx.user.user_id,
        )
        db.add(new_config)
        db.commit()
        db.refresh(new_config)
        return success_response(
            data=WorkspaceServiceConfigResponse.model_validate(new_config).model_dump(mode="json"),
            status_code=201,
        )


# ─── Service Operations Endpoint ─────────────────────────────────────────────


@router.post("/{id}/execute/{operation}")
async def execute_service_operation(
    id: str,
    operation: str,
    params: dict = {},
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a named service operation on a workspace service config.

    Delegates to the registered connector's execute_operation() method.
    The connector must declare workspace_service=True in its capabilities.
    """
    record = service.get(db, UUID(id), ctx.workspace_id)
    connector = _get_connector(record.service_type)

    if not connector.is_workspace_service():
        raise HTTPException(
            status_code=400,
            detail=f"Service type '{record.service_type}' does not support service operations.",
        )

    available_ops = connector.get_service_operations()
    if operation not in available_ops:
        raise HTTPException(
            status_code=400,
            detail=f"Operation '{operation}' not supported. Available: {available_ops}",
        )

    # Merge config + credentials for the connector
    merged_config = {**(record.config or {}), **(record.credentials or {})}
    result = connector.execute_operation(operation, merged_config, params)

    return success_response(data=result)


# ─── Helper: OAuth Client Config ─────────────────────────────────────────────


def _get_oauth_client_config(service_type: str, settings) -> dict:
    """Resolve OAuth client credentials from application settings.

    Each service type has its own client_id/client_secret configured
    via environment variables:
    - GitHub: GITHUB_OAUTH_CLIENT_ID, GITHUB_OAUTH_CLIENT_SECRET
    - Snowflake: SNOWFLAKE_OAUTH_CLIENT_ID, SNOWFLAKE_OAUTH_CLIENT_SECRET, SNOWFLAKE_ACCOUNT_URL
    """
    if service_type == "github":
        client_id = settings.github_oauth_client_id
        client_secret = settings.github_oauth_client_secret
    elif service_type == "snowflake":
        client_id = settings.snowflake_oauth_client_id
        client_secret = settings.snowflake_oauth_client_secret
    else:
        # Fallback: try generic env var pattern
        import os
        prefix = service_type.upper()
        client_id = os.environ.get(f"{prefix}_OAUTH_CLIENT_ID", "")
        client_secret = os.environ.get(f"{prefix}_OAUTH_CLIENT_SECRET", "")

    if not client_id:
        raise HTTPException(
            status_code=501,
            detail=f"OAuth is not configured for '{service_type}'. "
            f"Set {service_type.upper()}_OAUTH_CLIENT_ID and "
            f"{service_type.upper()}_OAUTH_CLIENT_SECRET environment variables.",
        )

    config = {
        "client_id": client_id,
        "client_secret": client_secret,
    }

    # Snowflake needs account_url for OAuth endpoints
    if service_type == "snowflake" and settings.snowflake_account_url:
        config["account_url"] = settings.snowflake_account_url

    return config
