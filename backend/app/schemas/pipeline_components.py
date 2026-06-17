"""
Pipeline component domain schemas — Create/Update/Response for PipelineComponent.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from app.schemas.base import SchemaBase


# ─── Pipeline Component Schemas ───────────────────────────────────────────────


class PipelineComponentCreate(SchemaBase):
    """Schema for creating a pipeline component."""

    pipeline_id: uuid.UUID
    node_id: str
    code: Optional[str] = None
    language: str = "sql"
    config: dict[str, Any] = {}
    node_timeout_ms: Optional[int] = None
    code_modified: bool = False


class PipelineComponentUpdate(SchemaBase):
    """Schema for updating a pipeline component (all fields optional for PATCH)."""

    code: Optional[str] = None
    language: Optional[str] = None
    config: Optional[dict[str, Any]] = None
    node_timeout_ms: Optional[int] = None
    code_modified: Optional[bool] = None
    node_type: Optional[str] = None


class PipelineComponentBatchItem(SchemaBase):
    """Schema for a single item in a batch component sync request."""

    node_id: str
    node_type: Optional[str] = None
    code: Optional[str] = None
    language: str = "sql"
    config: dict[str, Any] = {}
    node_timeout_ms: Optional[int] = None
    code_modified: bool = False


class PipelineComponentResponse(SchemaBase):
    """Full pipeline component representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    pipeline_id: uuid.UUID
    node_id: str
    code: Optional[str] = None
    language: str
    config: dict[str, Any]
    node_timeout_ms: Optional[int] = None
    code_modified: bool = False
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
