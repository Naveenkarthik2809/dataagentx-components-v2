"""
Workspace domain schemas — Create/Update/Response for Workspace, User, Role, UserRole.
"""

import uuid
from datetime import datetime
from typing import Optional

from pydantic import ConfigDict

from app.schemas.base import (
    Permission,
    SchemaBase,
    WorkspaceSettings,
)


# ─── Workspace Schemas ────────────────────────────────────────────────────────


class WorkspaceCreate(SchemaBase):
    """Schema for creating a workspace."""

    name: str
    slug: str
    description: Optional[str] = None
    plan: str
    status: str = "active"
    owner_id: uuid.UUID
    member_count: int = 0
    settings: WorkspaceSettings = WorkspaceSettings()


class WorkspaceUpdate(SchemaBase):
    """Schema for updating a workspace (all fields optional)."""

    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    plan: Optional[str] = None
    status: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    member_count: Optional[int] = None
    settings: Optional[WorkspaceSettings] = None


class WorkspaceResponse(SchemaBase):
    """Full workspace representation returned from API."""

    id: uuid.UUID
    name: str
    slug: str
    description: Optional[str] = None
    plan: str
    status: str
    owner_id: uuid.UUID
    member_count: int
    settings: WorkspaceSettings
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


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


# ─── Role Schemas ─────────────────────────────────────────────────────────────


class RoleCreate(SchemaBase):
    """Schema for creating a role."""

    name: str
    description: Optional[str] = None
    is_system: bool = False
    permissions: list[Permission] = []


class RoleUpdate(SchemaBase):
    """Schema for updating a role (all fields optional)."""

    name: Optional[str] = None
    description: Optional[str] = None
    is_system: Optional[bool] = None
    permissions: Optional[list[Permission]] = None


class RoleResponse(SchemaBase):
    """Full role representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    description: Optional[str] = None
    is_system: bool
    permissions: list[Permission]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── UserRole Schemas ─────────────────────────────────────────────────────────


class UserRoleCreate(SchemaBase):
    """Schema for assigning a role to a user."""

    user_id: uuid.UUID
    role_id: uuid.UUID


class UserRoleResponse(SchemaBase):
    """Full user-role assignment representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    user_id: uuid.UUID
    role_id: uuid.UUID
    assigned_at: datetime
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
