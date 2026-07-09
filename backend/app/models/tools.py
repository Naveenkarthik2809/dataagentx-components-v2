"""
Tool domain model — standalone table for reusable agent tools.

Tools are workspace-scoped resources that can be attached to multiple agents.
"""

import uuid as uuid_mod
from typing import Optional

from sqlalchemy import Index, Text, Integer, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class Tool(Base, BaseModel):
    """Reusable agent tool — workspace-scoped, independent of any single agent."""

    __tablename__ = "tools"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[str] = mapped_column(Text, nullable=False, server_default="mcp")
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    endpoint: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    auth: Mapped[Optional[str]] = mapped_column(Text, nullable=True, server_default="none")
    timeout_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, server_default="5000")
    tags: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    input_schema: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        Index("idx_tools_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
    )
