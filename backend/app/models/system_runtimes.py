"""
System runtime domain model.

- SystemRuntime: System-level runtime provider configuration. No workspace scoping.
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class SystemRuntime(Base):
    """System-level runtime provider configuration.

    These are shared across all workspaces — any authenticated user can
    see and use the available runtimes. Admin-only for create/update/delete.

    Resolution at execution time:
    - SystemRuntime provides the base config (account, warehouse, database, schema, role)
    - WorkspaceServiceConfig provides user-level credential overrides (PAT, password, OAuth)
    - The ExecutionOrchestrator merges both: system base + user credentials
    """

    __tablename__ = "system_runtimes"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    runtime_type: Mapped[str] = mapped_column(Text, nullable=False)
    config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    status: Mapped[str] = mapped_column(Text, nullable=False, default="active")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        CheckConstraint(
            "runtime_type IN ('snowflake', 'databricks', 'dataagentx')",
            name="ck_system_runtimes_type",
        ),
        CheckConstraint(
            "status IN ('active', 'inactive', 'error')",
            name="ck_system_runtimes_status",
        ),
        UniqueConstraint("name", name="uq_system_runtimes_name"),
    )
