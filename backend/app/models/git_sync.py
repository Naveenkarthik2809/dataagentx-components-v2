"""
Git Sync domain models — conflict tracking and sync history.

- GitSyncConflict: Tracks entities where platform and git disagree
- GitSyncHistory: Audit log of every sync operation
"""

import uuid as uuid_mod
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class GitSyncConflict(Base):
    """Tracks entities where platform and git disagree."""

    __tablename__ = "git_sync_conflicts"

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
    entity_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    entity_type: Mapped[str] = mapped_column(Text, nullable=False)
    file_path: Mapped[str] = mapped_column(Text, nullable=False)
    platform_checksum: Mapped[str] = mapped_column(Text, nullable=False)
    git_checksum: Mapped[str] = mapped_column(Text, nullable=False)
    lock_checksum: Mapped[str] = mapped_column(Text, nullable=False)
    platform_modified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    git_modified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    resolution_strategy: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    resolved_by: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint(
            "resolution_strategy IN ('platform_wins', 'git_wins', 'manual', 'skip')",
            name="ck_gsc_resolution",
        ),
        Index(
            "idx_gsc_workspace_unresolved",
            "workspace_id",
            postgresql_where=text("resolved_at IS NULL"),
        ),
    )


class GitSyncHistory(Base):
    """Audit log of every sync operation."""

    __tablename__ = "git_sync_history"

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
    actor_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    action_type: Mapped[str] = mapped_column(Text, nullable=False)
    branch: Mapped[str] = mapped_column(Text, nullable=False)
    commit_sha: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    entities_affected: Mapped[list] = mapped_column(
        JSONB, server_default=text("'[]'::jsonb"), nullable=False
    )
    result: Mapped[str] = mapped_column(Text, nullable=False)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        nullable=False,
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        CheckConstraint(
            "action_type IN ('export', 'import', 'auto_sync', 'promote', 'pull')",
            name="ck_gsh_action",
        ),
        CheckConstraint(
            "result IN ('success', 'partial_failure', 'failure')",
            name="ck_gsh_result",
        ),
        Index(
            "idx_gsh_workspace_time",
            "workspace_id",
            text("started_at DESC"),
        ),
    )
