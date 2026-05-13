"""
Node config schema domain model.

- NodeConfigSchema: System-level config schema for a node type. No workspace scoping.
"""

import uuid as uuid_mod
from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class NodeConfigSchema(Base):
    """System-level config schema for a node type. No workspace scoping.

    Each record defines the configuration fields (as a JSONB array of ConfigField)
    for a specific node_type, referenced via FK to node_type_definitions.node_type.
    """

    __tablename__ = "node_config_schemas"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    node_type: Mapped[str] = mapped_column(
        Text,
        ForeignKey("node_type_definitions.node_type", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    fields: Mapped[list] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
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
