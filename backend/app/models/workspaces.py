"""
Workspace domain models — Tables 01-04.

- Workspace: Multi-tenant isolation boundary (does NOT have workspace_id FK — it IS the workspace)
- User: Platform user scoped to a workspace
- Role: Permission role with JSONB permissions array
- UserRole: Join table linking users to roles within a workspace
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, BaseModel, SoftDeleteMixin


# ─── TABLE 01: workspaces ────────────────────────────────────────────────────
# Special case: Workspace does NOT inherit BaseModel because it IS the workspace.
# It has its own id, created_at, updated_at, deleted_at but no workspace_id FK.

class Workspace(Base, SoftDeleteMixin):
    """Multi-tenant workspace isolation boundary."""

    __tablename__ = "workspaces"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    plan: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL", use_alter=True),
        nullable=False,
    )
    member_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    settings: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    created_by: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL", use_alter=True), nullable=True
    )
    updated_by: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL", use_alter=True), nullable=True
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, default=None)

    __table_args__ = (
        CheckConstraint("plan IN ('free', 'pro', 'enterprise')", name="ck_workspaces_plan"),
        CheckConstraint("status IN ('active', 'suspended')", name="ck_workspaces_status"),
        Index("idx_workspaces_owner", "owner_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_workspaces_slug", "slug", postgresql_where=text("deleted_at IS NULL")),
    )


# ─── TABLE 02: users ─────────────────────────────────────────────────────────

class User(Base, BaseModel):
    """Platform user scoped to a workspace."""

    __tablename__ = "users"

    email: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    external_id: Mapped[str] = mapped_column(Text, nullable=False)  # Keycloak subject
    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    preferences: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        CheckConstraint("status IN ('active', 'inactive', 'suspended')", name="ck_users_status"),
        UniqueConstraint("workspace_id", "email", name="uq_users_email_workspace"),
        Index("idx_users_email_workspace", "workspace_id", "email", unique=True, postgresql_where=text("deleted_at IS NULL")),
        Index("idx_users_external_id", "external_id", postgresql_where=text("deleted_at IS NULL")),
    )


# ─── TABLE 03: roles ─────────────────────────────────────────────────────────

class Role(Base, BaseModel):
    """Permission role with JSONB permissions array."""

    __tablename__ = "roles"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    permissions: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))

    __table_args__ = (
        Index("idx_roles_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
    )


# ─── TABLE 04: user_roles ────────────────────────────────────────────────────

class UserRole(Base, BaseModel):
    """Join table linking users to roles within a workspace (HOT PATH)."""

    __tablename__ = "user_roles"

    user_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    role_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), nullable=False
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        UniqueConstraint("user_id", "role_id", "workspace_id", name="uq_user_roles"),
        Index("idx_user_roles_lookup", "user_id", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_user_roles_role", "role_id", postgresql_where=text("deleted_at IS NULL")),
    )
