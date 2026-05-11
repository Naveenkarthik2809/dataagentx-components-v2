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

    project_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True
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

    __table_args__ = (
        CheckConstraint("status IN ('active', 'paused', 'failed', 'draft')", name="ck_pipelines_status"),
        CheckConstraint("environment IN ('DEV', 'STAGING', 'PROD')", name="ck_pipelines_environment"),
        Index("idx_pipelines_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_pipelines_project", "project_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_pipelines_status", "workspace_id", "status", postgresql_where=text("deleted_at IS NULL")),
    )
