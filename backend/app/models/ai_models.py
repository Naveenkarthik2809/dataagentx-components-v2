"""
AI Models domain — Table 13.

- AiModel: AI/ML model registry with benchmarks and deployment info
"""

import uuid as uuid_mod
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    Index,
    Integer,
    Numeric,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class AiModel(Base, BaseModel):
    """AI/ML model registry with benchmarks and deployment configuration."""

    __tablename__ = "ai_models"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    context_window: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    cost_per_1k_tokens: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 6), nullable=True)
    latency_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    capabilities: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    benchmarks: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    deployment: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)

    __table_args__ = (
        CheckConstraint("type IN ('llm', 'embedding', 'vision', 'audio', 'multimodal')", name="ck_ai_models_type"),
        CheckConstraint("status IN ('available', 'deployed', 'deprecated')", name="ck_ai_models_status"),
        Index("idx_ai_models_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_ai_models_status", "workspace_id", "status", postgresql_where=text("deleted_at IS NULL")),
    )
