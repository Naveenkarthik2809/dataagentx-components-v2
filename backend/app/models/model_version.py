"""
Model Versioning — Table for capturing full JSONB snapshots of semantic and domain models.

- ModelType: String enum with values "semantic" and "domain"
- ModelVersion: Stores version snapshots with model_id, model_type, version_number, description, snapshot, is_default
"""

import uuid as uuid_mod
from enum import Enum as PyEnum
from typing import Optional

from sqlalchemy import Boolean, CheckConstraint, Index, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class ModelType(str, PyEnum):
    """Extensible string enum for model types."""

    SEMANTIC = "semantic"
    DOMAIN = "domain"


class ModelVersion(Base, BaseModel):
    """Captures a full JSONB snapshot of a semantic or domain model at deploy time."""

    __tablename__ = "model_versions"

    model_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    model_type: Mapped[str] = mapped_column(Text, nullable=False)
    version_number: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    snapshot: Mapped[dict] = mapped_column(JSONB, nullable=False)
    is_default: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    __table_args__ = (
        CheckConstraint(
            "model_type IN ('semantic', 'domain')",
            name="ck_model_versions_model_type",
        ),
        Index(
            "idx_model_versions_model_lookup",
            "workspace_id",
            "model_id",
            "model_type",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_model_versions_created_at",
            "workspace_id",
            "model_id",
            "created_at",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_model_versions_default",
            "model_id",
            unique=True,
            postgresql_where=text("is_default = TRUE AND deleted_at IS NULL"),
        ),
    )
