"""
Prompt domain model — standalone table for reusable agent prompts.

Prompts are workspace-scoped resources that can be attached to multiple agents.
"""

import uuid as uuid_mod
from typing import Optional

from sqlalchemy import Index, Text, Integer, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class Prompt(Base, BaseModel):
    """Reusable agent prompt — workspace-scoped, independent of any single agent."""

    __tablename__ = "prompts"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    template: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    variables: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    version: Mapped[Optional[str]] = mapped_column(Text, nullable=True, server_default="'1.0'")
    variable_defaults: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        Index("idx_prompts_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
    )
