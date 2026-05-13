"""
System runtime domain schemas — Create/Update/Response for SystemRuntime.

System runtimes are system-scoped (no workspace_id).
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from app.schemas.base import SchemaBase


# ─── System Runtime Schemas ───────────────────────────────────────────────────


class SystemRuntimeCreate(SchemaBase):
    """Schema for creating a system runtime."""

    name: str
    runtime_type: str
    config: dict[str, Any] = {}
    status: str = "active"


class SystemRuntimeUpdate(SchemaBase):
    """Schema for updating a system runtime (all fields optional for PUT)."""

    name: Optional[str] = None
    runtime_type: Optional[str] = None
    config: Optional[dict[str, Any]] = None
    status: Optional[str] = None


class SystemRuntimeResponse(SchemaBase):
    """Full system runtime representation returned from API (config is masked)."""

    id: uuid.UUID
    name: str
    runtime_type: str
    config: dict[str, Any]
    status: str
    created_at: datetime
    updated_at: datetime
