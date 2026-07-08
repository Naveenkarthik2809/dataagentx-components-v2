"""
ResourcePermission domain model.

Provides resource-level access control for pipeline projects and pipelines.
Each record grants a user a specific role on a specific resource (pipeline_project or pipeline).

Roles:
    - owner: Full access — create, read, update, delete, manage permissions
    - editor: Read + write access — create, read, update (no delete or permission management)

Resource types:
    - pipeline_project: Permission scoped to a PipelineProject entity
    - pipeline: Permission scoped to a Pipeline entity
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ResourcePermission(Base):
    """Resource-level permission granting a user a role on a specific resource."""

    __tablename__ = "resource_permissions"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    workspace_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    resource_type: Mapped[str] = mapped_column(
        Text, nullable=False
    )  # 'pipeline_project' or 'pipeline'
    resource_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    role: Mapped[str] = mapped_column(
        Text, nullable=False
    )  # 'owner' or 'editor'
    granted_by: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    __table_args__ = (
        # A user can have only one active permission per resource
        UniqueConstraint(
            "workspace_id", "user_id", "resource_type", "resource_id",
            name="uq_resource_permission_user_resource",
        ),
        CheckConstraint(
            "resource_type IN ('pipeline_project', 'pipeline')",
            name="ck_resource_permissions_resource_type",
        ),
        CheckConstraint(
            "role IN ('owner', 'editor')",
            name="ck_resource_permissions_role",
        ),
        Index(
            "idx_resource_permissions_resource",
            "resource_type", "resource_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_resource_permissions_user",
            "user_id", "workspace_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_resource_permissions_workspace",
            "workspace_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )

    @classmethod
    def not_deleted(cls):
        """Filter clause for non-deleted records."""
        return cls.deleted_at.is_(None)
