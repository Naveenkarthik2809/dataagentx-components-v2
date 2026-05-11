"""
System runtime domain model.

- SystemRuntime: Registered runtime provider configuration.
"""

from sqlalchemy import (
    CheckConstraint,
    Index,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class SystemRuntime(Base, BaseModel):
    """Registered runtime provider configuration."""

    __tablename__ = "system_runtimes"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    runtime_type: Mapped[str] = mapped_column(Text, nullable=False)
    config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    status: Mapped[str] = mapped_column(Text, nullable=False, default="active")

    __table_args__ = (
        CheckConstraint(
            "runtime_type IN ('snowflake', 'databricks', 'dataagentx')",
            name="ck_system_runtimes_type",
        ),
        CheckConstraint(
            "status IN ('active', 'inactive', 'error')",
            name="ck_system_runtimes_status",
        ),
        UniqueConstraint("workspace_id", "name", name="uq_system_runtimes_name"),
        Index(
            "idx_system_runtimes_workspace",
            "workspace_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
