"""
Pipeline domain model — Table 10.

- Pipeline: Data orchestration pipeline with drafts (nodes, connections, VCS)
"""

import uuid as uuid_mod
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class Pipeline(Base, BaseModel):
    """Data orchestration pipeline with drafts containing nodes, connections, and VCS info."""

    __tablename__ = "pipelines"

    pipeline_project_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pipeline_projects.id", ondelete="SET NULL"), nullable=True
    )
    pipeline_type: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'orchestration'")
    )
    system_runtime_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("system_runtimes.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    environment: Mapped[str] = mapped_column(Text, nullable=False)
    schedule: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # cron expression
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=False
    )
    success_rate: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), default=0)
    avg_duration_ms: Mapped[Optional[int]] = mapped_column(Integer, default=0)
    drafts: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    branch_drafts: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        CheckConstraint("status IN ('active', 'paused', 'failed', 'draft')", name="ck_pipelines_status"),
        CheckConstraint("environment IN ('DEV', 'STAGING', 'PROD')", name="ck_pipelines_environment"),
        CheckConstraint(
            "pipeline_type IN ('orchestration', 'transformation')", name="ck_pipelines_pipeline_type"
        ),
        Index("idx_pipelines_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_pipelines_pipeline_project", "pipeline_project_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_pipelines_runtime", "system_runtime_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_pipelines_status", "workspace_id", "status", postgresql_where=text("deleted_at IS NULL")),
    )
