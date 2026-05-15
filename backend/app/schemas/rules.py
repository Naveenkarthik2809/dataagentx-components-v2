"""
Rules domain schemas — Create/Update/Response for Policy.
"""

import uuid
from datetime import datetime
from typing import Optional

from pydantic import ConfigDict

from app.schemas.base import PolicyRule, SchemaBase


# ─── Policy Schemas ───────────────────────────────────────────────────────────


class PolicyCreate(SchemaBase):
    """Schema for creating a policy."""

    name: str
    description: Optional[str] = None
    scope: str
    status: str = "audit"
    owner_id: uuid.UUID
    rules: list[PolicyRule] = []


class PolicyUpdate(SchemaBase):
    """Schema for updating a policy (all fields optional)."""

    name: Optional[str] = None
    description: Optional[str] = None
    scope: Optional[str] = None
    status: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    rules: Optional[list[PolicyRule]] = None


class PolicyResponse(SchemaBase):
    """Full policy representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    description: Optional[str] = None
    scope: str
    status: str
    owner_id: uuid.UUID
    rules: list[PolicyRule]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
