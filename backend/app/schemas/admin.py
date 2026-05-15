"""
Admin domain schemas — Create/Update/Response for AuditLog, Billing, SchemaLineage, StatusHistory.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import ConfigDict, Field

from app.schemas.base import (
    AuditMetadata,
    BillingLineItem,
    LineageEdge,
    SchemaBase,
    SchemaField,
    SchemaVersion,
    UsageSnapshot,
)


# ─── AuditLog Schemas ─────────────────────────────────────────────────────────
# AuditLog is append-only: no Update schema, no updated_at/deleted_at in response.


class AuditLogCreate(SchemaBase):
    """Schema for creating an audit log entry."""

    action: str
    resource: str
    resource_id: Optional[uuid.UUID] = None
    user_id: Optional[uuid.UUID] = None
    user_name: str
    ip_address: Optional[str] = None
    timestamp: Optional[datetime] = None
    details: Optional[str] = None
    metadata: AuditMetadata = AuditMetadata()


class AuditLogResponse(SchemaBase):
    """Full audit log representation returned from API (read-only)."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    action: str
    resource: str
    resource_id: Optional[uuid.UUID] = None
    user_id: Optional[uuid.UUID] = None
    user_name: str
    ip_address: Optional[str] = None
    timestamp: datetime
    details: Optional[str] = None
    metadata: AuditMetadata = Field(validation_alias="audit_metadata")
    created_at: datetime


# ─── Billing Schemas ──────────────────────────────────────────────────────────


class BillingCreate(SchemaBase):
    """Schema for creating a billing record."""

    period: str
    amount: Decimal
    currency: str = "USD"
    status: str = "pending"
    invoice_url: Optional[str] = None
    line_items: list[BillingLineItem] = []
    usage_snapshot: UsageSnapshot = UsageSnapshot()


class BillingUpdate(SchemaBase):
    """Schema for updating a billing record (all fields optional)."""

    period: Optional[str] = None
    amount: Optional[Decimal] = None
    currency: Optional[str] = None
    status: Optional[str] = None
    invoice_url: Optional[str] = None
    line_items: Optional[list[BillingLineItem]] = None
    usage_snapshot: Optional[UsageSnapshot] = None


class BillingResponse(SchemaBase):
    """Full billing record representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    period: str
    amount: Decimal
    currency: str
    status: str
    invoice_url: Optional[str] = None
    line_items: list[BillingLineItem]
    usage_snapshot: UsageSnapshot
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── SchemaLineage Schemas ────────────────────────────────────────────────────


class SchemaLineageCreate(SchemaBase):
    """Schema for creating a schema lineage entry."""

    name: str
    namespace: str
    current_version: int = 1
    fields: list[SchemaField] = []
    versions: list[SchemaVersion] = []
    lineage_edges: list[LineageEdge] = []


class SchemaLineageUpdate(SchemaBase):
    """Schema for updating a schema lineage entry (all fields optional)."""

    name: Optional[str] = None
    namespace: Optional[str] = None
    current_version: Optional[int] = None
    fields: Optional[list[SchemaField]] = None
    versions: Optional[list[SchemaVersion]] = None
    lineage_edges: Optional[list[LineageEdge]] = None


class SchemaLineageResponse(SchemaBase):
    """Full schema lineage representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    namespace: str
    current_version: int
    fields: list[SchemaField]
    versions: list[SchemaVersion]
    lineage_edges: list[LineageEdge]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── StatusHistory Schemas ────────────────────────────────────────────────────
# StatusHistory is append-only: no Update schema, no updated_at/deleted_at in response.


class StatusHistoryCreate(SchemaBase):
    """Schema for creating a status history entry."""

    entity_type: str
    entity_id: uuid.UUID
    from_status: str
    to_status: str
    actor_id: Optional[uuid.UUID] = None
    reason: Optional[str] = None
    occurred_at: Optional[datetime] = None


class StatusHistoryResponse(SchemaBase):
    """Full status history representation returned from API (read-only)."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    entity_type: str
    entity_id: uuid.UUID
    from_status: str
    to_status: str
    actor_id: Optional[uuid.UUID] = None
    reason: Optional[str] = None
    occurred_at: datetime
    created_at: datetime
