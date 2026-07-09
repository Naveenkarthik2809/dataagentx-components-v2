"""
Pipeline component domain model.

- PipelineComponent: Stores executable code for each pipeline node.
"""

import uuid as uuid_mod
from typing import Optional

from sqlalchemy import (
    Boolean,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class PipelineComponent(Base, BaseModel):
    """Stores executable code for each pipeline node."""

    __tablename__ = "pipeline_components"

    pipeline_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pipelines.id", ondelete="CASCADE"), nullable=False
    )
    node_id: Mapped[str] = mapped_column(Text, nullable=False)
    code: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(Text, nullable=False, default="sql")
    config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    node_timeout_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    code_modified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    __table_args__ = (
        UniqueConstraint("workspace_id", "pipeline_id", "node_id", name="uq_pipeline_components_node"),
        Index(
            "idx_pipeline_components_pipeline",
            "pipeline_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
