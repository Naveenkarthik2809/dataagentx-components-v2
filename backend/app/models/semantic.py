"""
Semantic & Domain models — Tables 14-15.

- SemanticModel: Business semantic layer with tables, mappings, relations, metrics, security
- DomainModel: Industry domain model with entities, events, rules
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class SemanticModel(Base, BaseModel):
    """Business semantic layer with tables, mappings, relations, metrics, and security."""

    __tablename__ = "semantic_models"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[str] = mapped_column(Text, nullable=False, default="1.0.0")
    status: Mapped[str] = mapped_column(Text, nullable=False)
    team: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    entity_count: Mapped[Optional[int]] = mapped_column(Integer, default=0)
    last_activity_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    vcs: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    versions: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    tables: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    mappings: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    relations: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    validation_rules: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    metrics: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    security: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        CheckConstraint("status IN ('active', 'draft', 'deprecated')", name="ck_semantic_models_status"),
        Index("idx_semantic_models_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_semantic_models_status", "workspace_id", "status", postgresql_where=text("deleted_at IS NULL")),
    )


class DomainModel(Base, BaseModel):
    """Industry domain model with entities, events, and rules."""

    __tablename__ = "domain_models"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    industry: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="draft")
    icon: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    tags: Mapped[Optional[list]] = mapped_column(ARRAY(Text), default=list)
    vcs: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    versions: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    entities: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    events: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    rules: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))

    __table_args__ = (
        CheckConstraint(
            "industry IN ('healthcare','insurance','manufacturing','retail','finance','logistics','energy','telecommunications')",
            name="ck_domain_models_industry",
        ),
        CheckConstraint("status IN ('active', 'draft', 'deprecated')", name="ck_domain_models_status"),
        Index("idx_domain_models_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_domain_models_industry", "workspace_id", "industry", postgresql_where=text("deleted_at IS NULL")),
    )
