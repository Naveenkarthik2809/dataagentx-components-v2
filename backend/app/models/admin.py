"""
Admin domain models — Tables 21–24.

- AuditLog: Append-only audit trail (immutable, no updated_at/deleted_at)
- Billing: Workspace billing records with usage snapshots
- SchemaLineage: Schema versioning and lineage tracking
- StatusHistory: Append-only status transition log (immutable)
"""

import uuid as uuid_mod
from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import AppendOnlyBase, Base, BaseModel


class AuditLog(Base, AppendOnlyBase):
    """Append-only audit trail. Never updated. Never soft-deleted."""

    __tablename__ = "audit_logs"

    action: Mapped[str] = mapped_column(Text, nullable=False)
    resource: Mapped[str] = mapped_column(Text, nullable=False)
    resource_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    user_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    user_name: Mapped[str] = mapped_column(Text, nullable=False)
    ip_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("now()"),
    )
    details: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    audit_metadata: Mapped[dict] = mapped_column(
        "metadata", JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )

    __table_args__ = (
        CheckConstraint(
            "action IN ('create','update','delete','login','logout','export','import','execute','configure','deploy')",
            name="ck_audit_logs_action",
        ),
        CheckConstraint(
            "resource IN ('source','destination','pipeline','agent','model','report','rule','user','workspace','policy','semantic_model','domain_model','connection','contract')",
            name="ck_audit_logs_resource",
        ),
        Index(
            "idx_audit_logs_resource",
            "resource",
            "resource_id",
            timestamp.desc(),
        ),
        Index(
            "idx_audit_logs_user",
            "user_id",
            timestamp.desc(),
        ),
        Index(
            "idx_audit_logs_workspace",
            "workspace_id",
            timestamp.desc(),
        ),
    )


class Billing(Base, BaseModel):
    """Workspace billing record with line items and usage snapshot."""

    __tablename__ = "billing"

    period: Mapped[str] = mapped_column(Text, nullable=False)  # 'YYYY-MM'
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'USD'")
    )
    status: Mapped[str] = mapped_column(Text, nullable=False)
    invoice_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    line_items: Mapped[list] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    usage_snapshot: Mapped[dict] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('paid', 'pending', 'overdue')",
            name="ck_billing_status",
        ),
        UniqueConstraint("workspace_id", "period", name="uq_billing_workspace_period"),
        Index(
            "idx_billing_workspace",
            "workspace_id",
            period.desc(),
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_billing_status",
            "status",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )


class SchemaLineage(Base, BaseModel):
    """Schema versioning and lineage tracking for data entities."""

    __tablename__ = "schema_lineage"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    namespace: Mapped[str] = mapped_column(Text, nullable=False)
    current_version: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1")
    )
    fields: Mapped[list] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    versions: Mapped[list] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    lineage_edges: Mapped[list] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )

    __table_args__ = (
        CheckConstraint(
            "namespace IN ('public', 'analytics', 'staging', 'raw')",
            name="ck_schema_lineage_namespace",
        ),
        Index(
            "idx_schema_lineage_workspace",
            "workspace_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_schema_lineage_namespace",
            "workspace_id",
            "namespace",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )


class StatusHistory(Base, AppendOnlyBase):
    """Polymorphic append-only status transition log. Never updated. Never soft-deleted."""

    __tablename__ = "status_history"

    entity_type: Mapped[str] = mapped_column(Text, nullable=False)
    entity_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    from_status: Mapped[str] = mapped_column(Text, nullable=False)
    to_status: Mapped[str] = mapped_column(Text, nullable=False)
    actor_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("now()"),
    )

    __table_args__ = (
        CheckConstraint(
            "entity_type IN ('pipeline','agent','data_source','destination','connection','contract','ai_model','semantic_model','domain_model')",
            name="ck_status_history_entity_type",
        ),
        Index(
            "idx_status_history_entity",
            "entity_type",
            "entity_id",
            occurred_at.desc(),
        ),
        Index(
            "idx_status_history_workspace",
            "workspace_id",
            occurred_at.desc(),
        ),
    )
