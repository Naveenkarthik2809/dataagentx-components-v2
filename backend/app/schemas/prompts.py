"""
Prompt schemas — Create/Update/Response for standalone Prompt entity.
"""

import uuid
from datetime import datetime
from typing import Optional

from app.schemas.base import SchemaBase


class PromptCreate(SchemaBase):
    """Schema for creating a prompt."""

    name: str
    template: Optional[str] = None
    variables: list[str] = []
    version: Optional[str] = "1.0"
    variable_defaults: dict[str, str] = {}


class PromptUpdate(SchemaBase):
    """Schema for updating a prompt (all fields optional)."""

    name: Optional[str] = None
    template: Optional[str] = None
    variables: Optional[list[str]] = None
    version: Optional[str] = None
    variable_defaults: Optional[dict[str, str]] = None


class PromptResponse(SchemaBase):
    """Full prompt representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    template: Optional[str] = None
    variables: list[str] = []
    version: Optional[str] = None
    variable_defaults: dict[str, str] = {}
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
