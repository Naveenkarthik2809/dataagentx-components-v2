"""
Tool schemas — Create/Update/Response for standalone Tool entity.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from app.schemas.base import SchemaBase


class ToolCreate(SchemaBase):
    """Schema for creating a tool."""

    name: str
    type: str = "mcp"
    description: Optional[str] = None
    endpoint: Optional[str] = None
    auth: Optional[str] = "none"
    timeout_ms: Optional[int] = 5000
    tags: list[str] = []
    input_schema: dict[str, Any] = {}


class ToolUpdate(SchemaBase):
    """Schema for updating a tool (all fields optional)."""

    name: Optional[str] = None
    type: Optional[str] = None
    description: Optional[str] = None
    endpoint: Optional[str] = None
    auth: Optional[str] = None
    timeout_ms: Optional[int] = None
    tags: Optional[list[str]] = None
    input_schema: Optional[dict[str, Any]] = None


class ToolResponse(SchemaBase):
    """Full tool representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    type: str
    description: Optional[str] = None
    endpoint: Optional[str] = None
    auth: Optional[str] = None
    timeout_ms: Optional[int] = None
    tags: list[str] = []
    input_schema: dict[str, Any] = {}
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
