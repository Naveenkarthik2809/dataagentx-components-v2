"""
Rules domain model — Table 16.

- Policy: Data governance policy with rules (conditions + actions)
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


class Policy(Base, BaseModel):
    """Data governance policy with configurable rules for validation and enforcement."""

    __tablename__ = "policies"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    scope: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=False
    )
    rules: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))

    __table_args__ = (
        CheckConstraint(
            "scope IN ('global', 'workspace', 'pipeline', 'source')",
            name="ck_policies_scope",
        ),
        CheckConstraint(
            "status IN ('enforced', 'audit', 'disabled')",
            name="ck_policies_status",
        ),
        Index("idx_policies_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index(
            "idx_policies_scope",
            "workspace_id",
            "scope",
            "status",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
