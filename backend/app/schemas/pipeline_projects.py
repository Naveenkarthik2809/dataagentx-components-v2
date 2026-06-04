"""
PipelineProject domain schemas — Create/Update/Response for PipelineProject.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from app.schemas.base import SchemaBase


# ─── PipelineProject Schemas ─────────────────────────────────────────────────


class PipelineProjectCreate(SchemaBase):
    """Schema for creating a pipeline project."""

    name: str
    slug: str
    description: Optional[str] = None
    environment: str
    status: str = "draft"
    default_runtime_id: Optional[uuid.UUID] = None
    tags: list[str] = []
    settings: dict[str, Any] = {}


class PipelineProjectUpdate(SchemaBase):
    """Schema for updating a pipeline project (all fields optional)."""

    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    environment: Optional[str] = None
    status: Optional[str] = None
    default_runtime_id: Optional[uuid.UUID] = None
    tags: Optional[list[str]] = None
    settings: Optional[dict[str, Any]] = None


class PipelineProjectResponse(SchemaBase):
    """Full pipeline project representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    slug: str
    description: Optional[str] = None
    environment: str
    status: str
    owner_id: uuid.UUID
    default_runtime_id: Optional[uuid.UUID] = None
    tags: list[str]
    settings: dict[str, Any]
    execution_status: dict[str, Any] = {}
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
