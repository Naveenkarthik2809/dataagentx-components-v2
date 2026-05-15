"""
Base model module — provides reusable mixins for all domain models.

BaseModel: Standard mixin with UUID v7 PK, workspace scoping, audit columns, soft delete.
AppendOnlyBase: Mixin for immutable tables (audit_logs, status_history) — no updated_at/deleted_at.
SoftDeleteManager: Query helper that filters out soft-deleted records by default.
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import DateTime, ForeignKey, Index, event, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    declared_attr,
    mapped_column,
)


class Base(DeclarativeBase):
    """SQLAlchemy declarative base for all models."""
    pass


class SoftDeleteMixin:
    """
    Provides soft-delete filtering utilities.

    Usage in queries:
        query.filter(Model.not_deleted())
    Or use the class method:
        Model.active_query(session)
    """

    @classmethod
    def not_deleted(cls):
        """Filter clause for non-deleted records."""
        return cls.deleted_at.is_(None)  # type: ignore[attr-defined]

    @classmethod
    def active_query(cls, session: Session):
        """Return a query pre-filtered to exclude soft-deleted records."""
        return session.query(cls).filter(cls.not_deleted())


class BaseModel(SoftDeleteMixin):
    """
    Abstract mixin providing common columns for all tenant-scoped tables.

    Columns:
        - id: UUID v7 primary key (time-sortable)
        - workspace_id: FK to workspaces table (multi-tenant isolation)
        - created_at: Timestamp of creation
        - updated_at: Timestamp of last update
        - created_by: FK to users table (who created)
        - updated_by: FK to users table (who last updated)
        - deleted_at: Nullable timestamp for soft delete

    Methods:
        - soft_delete(actor_id): Mark record as deleted
        - not_deleted(): Class method returning filter clause
        - active_query(session): Class method returning pre-filtered query
    """

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,  # Python-side fallback for tests
    )

    @declared_attr
    def workspace_id(cls) -> Mapped[uuid_mod.UUID]:
        return mapped_column(
            UUID(as_uuid=True),
            ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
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

    @declared_attr
    def created_by(cls) -> Mapped[Optional[uuid_mod.UUID]]:
        return mapped_column(
            UUID(as_uuid=True),
            ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        )

    @declared_attr
    def updated_by(cls) -> Mapped[Optional[uuid_mod.UUID]]:
        return mapped_column(
            UUID(as_uuid=True),
            ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        )

    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        default=None,
    )

    def soft_delete(self, actor_id: Optional[uuid_mod.UUID] = None) -> None:
        """Mark this record as soft-deleted."""
        self.deleted_at = datetime.now(timezone.utc)
        if actor_id:
            self.updated_by = actor_id


class AppendOnlyBase:
    """
    Abstract mixin for append-only tables (audit_logs, status_history).

    These tables are immutable — no updated_at, no deleted_at.
    Only id, workspace_id, and created_at are provided.
    """

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )

    @declared_attr
    def workspace_id(cls) -> Mapped[uuid_mod.UUID]:
        return mapped_column(
            UUID(as_uuid=True),
            ForeignKey("workspaces.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        default=lambda: datetime.now(timezone.utc),
    )
