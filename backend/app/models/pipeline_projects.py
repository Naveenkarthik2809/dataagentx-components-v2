"""
PipelineProject domain model.

- PipelineProject: Pipeline-specific container model replacing the generic Project FK for pipelines.
"""

import uuid as uuid_mod
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class PipelineProject(Base, BaseModel):
    """Pipeline-specific project container for grouping pipelines.

    Decouples pipeline organization from the generic Project model
    used by agents and reports. Environment is managed via Git branches
    (e.g. main=prod, dev=dev) — not stored as a column.
    """

    __tablename__ = "pipeline_projects"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    environment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="draft")
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=False
    )
    default_runtime_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("system_runtimes.id", ondelete="SET NULL"), nullable=True
    )
    tags: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    settings: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    execution_status: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    repository_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    git_provider: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    current_branch: Mapped[str] = mapped_column(Text, nullable=False, default="main", server_default=text("'main'"))

    __table_args__ = (
        Index(
            "uq_pipeline_projects_slug",
            "workspace_id", "slug",
            unique=True,
            postgresql_where=text("deleted_at IS NULL"),
        ),
        CheckConstraint(
            "status IN ('active', 'draft', 'archived')",
            name="ck_pipeline_projects_status",
        ),
        Index(
            "idx_pipeline_projects_workspace", "workspace_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
