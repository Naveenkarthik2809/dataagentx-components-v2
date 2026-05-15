"""
Workspace domain schemas — Create/Update/Response for Workspace and User.

Note: Roles and user-role assignments are managed by Keycloak (external IdP).
"""

import uuid
from datetime import datetime
from typing import Optional

from pydantic import ConfigDict

from app.schemas.base import (
    SchemaBase,
    WorkspaceSettings,
)


# ─── Workspace Schemas ────────────────────────────────────────────────────────


class WorkspaceCreate(SchemaBase):
    """Schema for creating a workspace.

    Only client-provided fields are accepted here. Server-managed fields
    (plan, status, member_count, owner_id) are set by the backend.
    """

    name: str
    slug: str
    description: Optional[str] = None
    region: Optional[str] = None
    timezone: Optional[str] = None
    settings: WorkspaceSettings = WorkspaceSettings()


class WorkspaceUpdate(SchemaBase):
    """Schema for updating a workspace (all fields optional for partial updates)."""

    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    region: Optional[str] = None
    timezone: Optional[str] = None
    settings: Optional[WorkspaceSettings] = None


class WorkspaceResponse(SchemaBase):
    """Workspace representation returned from API."""

    id: uuid.UUID
    name: str
    slug: str
    description: Optional[str] = None
    owner_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


# ─── User Schemas ─────────────────────────────────────────────────────────────


class UserCreate(SchemaBase):
    """Schema for creating a user."""

    email: str
    name: str
    avatar_url: Optional[str] = None
    status: str = "active"
    external_id: str
    mfa_enabled: bool = False
    preferences: dict = {}


class UserUpdate(SchemaBase):
    """Schema for updating a user (all fields optional)."""

    email: Optional[str] = None
    name: Optional[str] = None
    avatar_url: Optional[str] = None
    status: Optional[str] = None
    external_id: Optional[str] = None
    mfa_enabled: Optional[bool] = None
    preferences: Optional[dict] = None


class UserResponse(SchemaBase):
    """Full user representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    email: str
    name: str
    avatar_url: Optional[str] = None
    status: str
    external_id: str
    last_login_at: Optional[datetime] = None
    mfa_enabled: bool
    preferences: dict
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
