"""
Data domain models — Tables 04-09.

- ConnectorCatalog: Global catalog of available connector types
- Project: Logical grouping of resources within a workspace
- DataSource: Unified data source/destination linked to a connector catalog entry
- TransferRun: Unified run log for syncs, pipeline runs, agent runs
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


# ─── TABLE 04: connector_catalog ─────────────────────────────────────────────

class ConnectorCatalog(Base):
    """Global catalog of available connector types (not workspace-scoped)."""

    __tablename__ = "connector_catalog"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    slug: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    icon: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="available")
    description: Mapped[str] = mapped_column(Text, nullable=False)
    capabilities: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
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

    __table_args__ = (
        CheckConstraint(
            "category IN ('database','warehouse','file','streaming','saas','api')",
            name="ck_connector_catalog_category",
        ),
        CheckConstraint(
            "status IN ('available','installed','deprecated')",
            name="ck_connector_catalog_status",
        ),
    )


# ─── TABLE 04b: code_templates ───────────────────────────────────────────────


class CodeTemplate(Base):
    """Global catalog of code generation templates (not workspace-scoped)."""

    __tablename__ = "code_templates"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    template_key: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(Text, nullable=False)
    template: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("''"))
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

    __table_args__ = (
        UniqueConstraint("template_key", "language", name="uq_code_templates_key_language"),
    )


# ─── TABLE 05: projects ──────────────────────────────────────────────────────

class Project(Base, BaseModel):
    """Logical grouping of resources within a workspace."""

    __tablename__ = "projects"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    environment: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=False
    )
    tags: Mapped[Optional[list]] = mapped_column(ARRAY(Text), default=list)
    resources: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    settings: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        CheckConstraint("environment IN ('DEV', 'STAGING', 'PROD')", name="ck_projects_environment"),
        CheckConstraint("status IN ('active', 'draft', 'archived')", name="ck_projects_status"),
        Index("idx_projects_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        UniqueConstraint("workspace_id", "slug", name="uq_projects_slug"),
        Index("idx_projects_slug", "workspace_id", "slug", unique=True, postgresql_where=text("deleted_at IS NULL")),
    )


# ─── TABLE 07: data_sources (combined sources + destinations) ─────────────────

class DataSource(Base, BaseModel):
    """
    Unified data source/destination linked to a connector catalog entry.

    direction='source' → ingestion endpoint (reads data from external system)
    direction='destination' → output endpoint (writes data to external system)
    direction=NULL → direction not yet assigned
    """

    __tablename__ = "data_sources"

    connection_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("connector_catalog.id", ondelete="SET NULL"), nullable=True
    )
    project_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    direction: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    type: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # destination type (e.g., warehouse, lake)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    sync_mode: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # for sources
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=False
    )
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    record_count: Mapped[Optional[int]] = mapped_column(BigInteger, default=0)
    sync_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    write_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    objects: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    auth_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        CheckConstraint(
            "direction IS NULL OR direction IN ('source', 'destination')",
            name="ck_data_sources_direction",
        ),
        CheckConstraint(
            "status IN ('healthy', 'syncing', 'failed', 'paused', 'active', 'inactive', 'error')",
            name="ck_data_sources_status",
        ),
        CheckConstraint(
            "sync_mode IS NULL OR sync_mode IN ('full_refresh', 'incremental', 'cdc')",
            name="ck_data_sources_sync_mode",
        ),
        Index("idx_data_sources_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_data_sources_connection", "connection_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_data_sources_project", "project_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_data_sources_direction", "workspace_id", "direction", postgresql_where=text("deleted_at IS NULL")),
    )


# ─── TABLE 09: transfer_runs ─────────────────────────────────────────────────

class TransferRun(Base, BaseModel):
    """Unified run log: data syncs, pipeline runs, agent runs, connection tests."""

    __tablename__ = "transfer_runs"

    runner_type: Mapped[str] = mapped_column(Text, nullable=False)
    runner_id: Mapped[uuid_mod.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)  # polymorphic FK
    status: Mapped[str] = mapped_column(Text, nullable=False)
    mode: Mapped[str] = mapped_column(Text, nullable=False, default="run")
    phase: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), default=lambda: datetime.now(timezone.utc)
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    triggered_by: Mapped[str] = mapped_column(Text, nullable=False)
    metrics: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    tasks: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (
        CheckConstraint(
            "runner_type IN ('inbound', 'outbound', 'test', 'pipeline', 'agent')",
            name="ck_transfer_runs_runner_type",
        ),
        CheckConstraint("status IN ('success', 'failed', 'running', 'cancelled')", name="ck_transfer_runs_status"),
        CheckConstraint("mode IN ('run', 'dry_run')", name="ck_transfer_runs_mode"),
        CheckConstraint(
            "phase IS NULL OR phase IN ('initialization', 'running', 'completed', 'failed')",
            name="ck_transfer_runs_phase",
        ),
        CheckConstraint(
            "triggered_by IN ('manual', 'schedule', 'api', 'pipeline')",
            name="ck_transfer_runs_triggered_by",
        ),
        Index("idx_transfer_runs_runner", "runner_type", "runner_id", "started_at", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_transfer_runs_workspace", "workspace_id", "started_at", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_transfer_runs_status", "workspace_id", "status", postgresql_where=text("deleted_at IS NULL")),
    )
