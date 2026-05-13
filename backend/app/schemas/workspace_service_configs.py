"""
Workspace service configuration domain schemas — Create/Update/Response.

NOTE: Credentials are NEVER returned in response schemas.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from app.schemas.base import SchemaBase


# ─── Workspace Service Config Schemas ─────────────────────────────────────────


class WorkspaceServiceConfigCreate(SchemaBase):
    """Schema for creating a workspace service config."""

    service_type: str
    name: str
    auth_method: str
    credentials: dict[str, Any]
    config: dict[str, Any] = {}


class WorkspaceServiceConfigUpdate(SchemaBase):
    """Schema for updating a workspace service config (all fields optional)."""

    name: Optional[str] = None
    auth_method: Optional[str] = None
    credentials: Optional[dict[str, Any]] = None
    config: Optional[dict[str, Any]] = None
    status: Optional[str] = None


class WorkspaceServiceConfigResponse(SchemaBase):
    """Full workspace service config representation returned from API.

    NOTE: credentials are NEVER included in responses.
    """

    id: uuid.UUID
    workspace_id: uuid.UUID
    service_type: str
    name: str
    auth_method: str
    config: dict[str, Any]
    status: str
    last_validated_at: Optional[datetime] = None
    oauth_token_expires_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
