"""
Workspace domain models — Tables 01-02.

- Workspace: Multi-tenant isolation boundary (does NOT have workspace_id FK — it IS the workspace)
- User: Platform user scoped to a workspace

Note: Roles and user-role assignments are managed by Keycloak (external IdP).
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
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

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



