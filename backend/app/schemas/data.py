"""
Data domain schemas — Create/Update/Response for Project, DataSource, TransferRun.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import ConfigDict

from app.schemas.base import (
    DataObject,
    ProjectResource,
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


# ─── CodeTemplate Schemas ─────────────────────────────────────────────────────


class CodeTemplateResponse(SchemaBase):
    """Code template entry returned from API."""

    id: uuid.UUID
    template_key: str
    language: str
    template: str
    category: str
    description: str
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


# ─── DataSource Schemas (unified source + destination) ────────────────────────


class DataSourceCreate(SchemaBase):
    """Schema for creating a data source."""

    connection_id: Optional[uuid.UUID] = None
    project_id: Optional[uuid.UUID] = None
    name: str
    direction: Optional[str] = None
    type: Optional[str] = None
    status: str = "healthy"
    sync_mode: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    sync_config: dict[str, Any] = {}
    write_config: dict[str, Any] = {}
    objects: list[DataObject] = []
    auth_config: dict[str, Any] = {}


class DataSourceUpdate(SchemaBase):
    """Schema for updating a data source (all fields optional)."""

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
    auth_config: Optional[dict[str, Any]] = None


class DataSourceResponse(SchemaBase):
    """Full data source representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    connection_id: Optional[uuid.UUID] = None
    project_id: Optional[uuid.UUID] = None
    name: str
    direction: Optional[str] = None
    type: Optional[str] = None
    status: str
    sync_mode: Optional[str] = None
    owner_id: uuid.UUID
    last_sync_at: Optional[datetime] = None
    record_count: Optional[int] = None
    sync_config: dict[str, Any]
    write_config: dict[str, Any]
    objects: list[DataObject]
    auth_config: dict[str, Any]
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
