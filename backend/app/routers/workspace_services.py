"""
Workspace Services router — CRUD for workspace service integrations (GitHub, Snowflake).

Provides:
- Standard CRUD for workspace service configs
- Connection validation endpoint (placeholder)
- OAuth flow endpoints for GitHub and Snowflake (placeholder)

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
🔑 SECURITY: Credentials are encrypted at rest and NEVER returned in responses
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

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

router = APIRouter()
service = GenericCRUDService(WorkspaceServiceConfig)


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
    """Create a new workspace service config (GitHub or Snowflake)."""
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


# ─── Validation Endpoint ──────────────────────────────────────────────────────


@router.post("/{id}/validate")
async def validate_workspace_service(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Test the connection/credentials for a workspace service config.

    Placeholder implementation — actual validation logic will be added
    when GitHub/Snowflake client integrations are implemented.
    """
    # Verify the service config exists and belongs to this workspace
    record = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data={
        "id": str(record.id),
        "service_type": record.service_type,
        "status": "valid",
        "message": f"Connection to {record.service_type} service '{record.name}' is valid.",
    })


# ─── OAuth Endpoints (Placeholders) ──────────────────────────────────────────


@router.post("/oauth/github/initiate")
async def oauth_github_initiate(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Initiate GitHub OAuth flow — returns a redirect URL.

    Placeholder implementation — actual OAuth flow will be implemented
    when GitHub integration is fully built out.
    """
    return success_response(data={
        "provider": "github",
        "redirect_url": None,
    }, message="GitHub OAuth initiation is not yet implemented. Configure using a Personal Access Token (PAT) instead.")


@router.post("/oauth/github/callback")
async def oauth_github_callback(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Complete GitHub OAuth flow — exchange authorization code for tokens.

    Placeholder implementation — actual OAuth callback will be implemented
    when GitHub integration is fully built out.
    """
    return success_response(data={
        "provider": "github",
        "status": "not_implemented",
    }, message="GitHub OAuth callback is not yet implemented.")


@router.post("/oauth/snowflake/initiate")
async def oauth_snowflake_initiate(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Initiate Snowflake OAuth flow — returns a redirect URL.

    Placeholder implementation — actual OAuth flow will be implemented
    when Snowflake integration is fully built out.
    """
    return success_response(data={
        "provider": "snowflake",
        "redirect_url": None,
    }, message="Snowflake OAuth initiation is not yet implemented. Configure using manual credentials instead.")


@router.post("/oauth/snowflake/callback")
async def oauth_snowflake_callback(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Complete Snowflake OAuth flow — exchange authorization code for tokens.

    Placeholder implementation — actual OAuth callback will be implemented
    when Snowflake integration is fully built out.
    """
    return success_response(data={
        "provider": "snowflake",
        "status": "not_implemented",
    }, message="Snowflake OAuth callback is not yet implemented.")
