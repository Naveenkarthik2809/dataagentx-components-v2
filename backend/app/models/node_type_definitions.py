"""
Node type definition domain model.

- NodeTypeDefinition: System-level node type metadata. No workspace scoping.
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class NodeTypeDefinition(Base):
    """System-level node type definition. No workspace scoping.

    Each record represents a specific node card variant (e.g., "source-table:mysql",
    "ddl:create-table"). The base_type maps to the frontend NodeType union.
    """

    __tablename__ = "node_type_definitions"

    id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
        default=uuid_mod.uuid4,
    )
    node_type: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    base_type: Mapped[str] = mapped_column(Text, nullable=False)
    label: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    icon: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    default_config: Mapped[dict] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    supported_pipeline_types: Mapped[list] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'::text[]")
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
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
        Index(
            "idx_node_type_defs_category",
            "category",
            postgresql_where=text("is_active = true"),
        ),
        Index("idx_node_type_defs_base_type", "base_type"),
    )
