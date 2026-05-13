"""
Node type definition domain schemas — Response schemas for NodeTypeDefinition and NodeConfigSchema.

These are system-level resources (no workspace_id in responses).
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from app.schemas.base import SchemaBase


# ─── Node Type Definition Schemas ─────────────────────────────────────────────


class NodeTypeDefinitionResponse(SchemaBase):
    """Full node type definition representation returned from API."""

    id: uuid.UUID
    node_type: str
    base_type: str
    label: str
    description: Optional[str] = None
    icon: Optional[str] = None
    category: str
    default_config: dict[str, Any]
    supported_pipeline_types: list[str]
    is_active: bool
    sort_order: int
    created_at: datetime
    updated_at: datetime


# ─── Node Config Schema Schemas ───────────────────────────────────────────────


class NodeConfigSchemaResponse(SchemaBase):
    """Full node config schema representation returned from API."""

    id: uuid.UUID
    node_type: str
    fields: list[Any]
    created_at: datetime
    updated_at: datetime
