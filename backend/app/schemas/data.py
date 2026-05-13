"""
Data domain schemas — Create/Update/Response for Project, Connection, DataSource, Destination, TransferRun.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import ConfigDict

from app.schemas.base import (
    AuthMethod,
    ColumnMapping,
    ConnectionTestResult,
    DataObject,
    ProjectResource,
    ScheduleConfig,
    SchemaBase,
    TransferRunMetrics,
    TransferRunTask,
)


# ─── ConnectorCatalog Schemas ─────────────────────────────────────────────────


class ConnectorCatalogResponse(SchemaBase):
    """Connector catalog entry returned from API."""

    id: uuid.UUID
    slug: str
    name: str
    icon: str
    category: str
    version: str
    status: str
    description: str
    capabilities: dict[str, Any]
    created_at: datetime
    updated_at: datetime


# ─── Project Schemas ──────────────────────────────────────────────────────────


class ProjectCreate(SchemaBase):
    """Schema for creating a project."""

    name: str
    slug: str
    description: Optional[str] = None
    environment: str
    status: str = "active"
    owner_id: uuid.UUID
    tags: Optional[list[str]] = None
    resources: list[ProjectResource] = []
    settings: dict[str, Any] = {}


class ProjectUpdate(SchemaBase):
    """Schema for updating a project (all fields optional)."""

    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    environment: Optional[str] = None
    status: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    tags: Optional[list[str]] = None
    resources: Optional[list[ProjectResource]] = None
    settings: Optional[dict[str, Any]] = None


class ProjectResponse(SchemaBase):
    """Full project representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    slug: str
    description: Optional[str] = None
    environment: str
    status: str
    owner_id: uuid.UUID
    tags: Optional[list[str]] = None
    resources: list[ProjectResource]
    settings: dict[str, Any]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── Connection Schemas ───────────────────────────────────────────────────────


class ConnectionCreate(SchemaBase):
    """Schema for creating a connection."""

    name: str
    connector_type: str
    connector_slug: str
    connector_icon_url: Optional[str] = None
    connector_category: str
    connector_version: Optional[str] = None
    connector_capabilities: dict[str, Any] = {}
    auth_method: AuthMethod = AuthMethod(name="default")
    auth_config: dict[str, Any] = {}
    environment: str
    status: str = "active"
    load_type: Optional[str] = None
    schedule_config: ScheduleConfig = ScheduleConfig()
    column_mappings: list[ColumnMapping] = []


class ConnectionUpdate(SchemaBase):
    """Schema for updating a connection (all fields optional)."""

    name: Optional[str] = None
    connector_type: Optional[str] = None
    connector_slug: Optional[str] = None
    connector_icon_url: Optional[str] = None
    connector_category: Optional[str] = None
    connector_version: Optional[str] = None
    connector_capabilities: Optional[dict[str, Any]] = None
    auth_method: Optional[AuthMethod] = None
    auth_config: Optional[dict[str, Any]] = None
    environment: Optional[str] = None
    status: Optional[str] = None
    load_type: Optional[str] = None
    schedule_config: Optional[ScheduleConfig] = None
    last_test: Optional[ConnectionTestResult] = None
    column_mappings: Optional[list[ColumnMapping]] = None


class ConnectionResponse(SchemaBase):
    """Full connection representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    connector_type: str
    connector_slug: str
    connector_icon_url: Optional[str] = None
    connector_category: str
    connector_version: Optional[str] = None
    connector_capabilities: dict[str, Any]
    auth_method: AuthMethod
    auth_config: dict[str, Any]
    environment: str
    status: str
    load_type: Optional[str] = None
    schedule_config: ScheduleConfig
    last_test: Optional[ConnectionTestResult] = None
    column_mappings: list[ColumnMapping]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── DataEndpoint Schemas (unified source + destination) ──────────────────────


class DataEndpointCreate(SchemaBase):
    """Schema for creating a data endpoint (source or destination)."""

    connection_id: uuid.UUID
    project_id: Optional[uuid.UUID] = None
    name: str
    direction: str  # 'source' or 'destination'
    type: Optional[str] = None  # destination type
    status: str = "healthy"
    sync_mode: Optional[str] = None  # for sources
    owner_id: uuid.UUID
    sync_config: dict[str, Any] = {}
    write_config: dict[str, Any] = {}
    objects: list[DataObject] = []


class DataEndpointUpdate(SchemaBase):
    """Schema for updating a data endpoint (all fields optional)."""

    connection_id: Optional[uuid.UUID] = None
    project_id: Optional[uuid.UUID] = None
    name: Optional[str] = None
    direction: Optional[str] = None
    type: Optional[str] = None
    status: Optional[str] = None
    sync_mode: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    last_sync_at: Optional[datetime] = None
    record_count: Optional[int] = None
    sync_config: Optional[dict[str, Any]] = None
    write_config: Optional[dict[str, Any]] = None
    objects: Optional[list[DataObject]] = None


class DataEndpointResponse(SchemaBase):
    """Full data endpoint representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    connection_id: uuid.UUID
    project_id: Optional[uuid.UUID] = None
    name: str
    direction: str
    type: Optional[str] = None
    status: str
    sync_mode: Optional[str] = None
    owner_id: uuid.UUID
    last_sync_at: Optional[datetime] = None
    record_count: Optional[int] = None
    sync_config: dict[str, Any]
    write_config: dict[str, Any]
    objects: list[DataObject]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── TransferRun Schemas ──────────────────────────────────────────────────────


class TransferRunCreate(SchemaBase):
    """Schema for creating a transfer run."""

    runner_type: str
    runner_id: uuid.UUID
    status: str = "running"
    mode: str = "run"
    phase: Optional[str] = None
    triggered_by: str
    metrics: TransferRunMetrics = TransferRunMetrics()
    tasks: list[TransferRunTask] = []
    error: Optional[str] = None


class TransferRunUpdate(SchemaBase):
    """Schema for updating a transfer run (all fields optional)."""

    status: Optional[str] = None
    mode: Optional[str] = None
    phase: Optional[str] = None
    completed_at: Optional[datetime] = None
    duration_ms: Optional[int] = None
    triggered_by: Optional[str] = None
    metrics: Optional[TransferRunMetrics] = None
    tasks: Optional[list[TransferRunTask]] = None
    error: Optional[str] = None


class TransferRunResponse(SchemaBase):
    """Full transfer run representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    runner_type: str
    runner_id: uuid.UUID
    status: str
    mode: str
    phase: Optional[str] = None
    started_at: datetime
    completed_at: Optional[datetime] = None
    duration_ms: Optional[int] = None
    triggered_by: str
    metrics: TransferRunMetrics
    tasks: list[TransferRunTask]
    error: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
