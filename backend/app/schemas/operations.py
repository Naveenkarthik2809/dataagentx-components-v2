"""
Operations domain schemas — Create/Update/Response for Operation and Notification.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import ConfigDict

from app.schemas.base import Alert, HealthStatus, MetricValue, NotificationPayload, SchemaBase


# ─── Operation Schemas ────────────────────────────────────────────────────────


class OperationCreate(SchemaBase):
    """Schema for creating an operation snapshot."""

    captured_at: Optional[datetime] = None
    alerts: list[Alert] = []
    health: list[HealthStatus] = []
    metrics: list[MetricValue] = []


class OperationUpdate(SchemaBase):
    """Schema for updating an operation (all fields optional)."""

    captured_at: Optional[datetime] = None
    alerts: Optional[list[Alert]] = None
    health: Optional[list[HealthStatus]] = None
    metrics: Optional[list[MetricValue]] = None


class OperationResponse(SchemaBase):
    """Full operation snapshot representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    captured_at: datetime
    alerts: list[Alert]
    health: list[HealthStatus]
    metrics: list[MetricValue]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── Notification Schemas ─────────────────────────────────────────────────────


class NotificationCreate(SchemaBase):
    """Schema for creating a notification."""

    user_id: uuid.UUID
    alert_id: Optional[uuid.UUID] = None
    channel: str
    template_id: str
    payload: NotificationPayload = NotificationPayload()
    status: str = "pending"


class NotificationUpdate(SchemaBase):
    """Schema for updating a notification (all fields optional)."""

    channel: Optional[str] = None
    template_id: Optional[str] = None
    payload: Optional[NotificationPayload] = None
    status: Optional[str] = None
    sent_at: Optional[datetime] = None
    read_at: Optional[datetime] = None


class NotificationResponse(SchemaBase):
    """Full notification representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    user_id: uuid.UUID
    alert_id: Optional[uuid.UUID] = None
    channel: str
    template_id: str
    payload: NotificationPayload
    status: str
    sent_at: Optional[datetime] = None
    read_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
