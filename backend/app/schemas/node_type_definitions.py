"""
Node type definition domain schemas — Response schemas for factory-backed node types.

These are system-level resources (no workspace_id in responses).
"""

from typing import Any, Optional

from app.schemas.base import SchemaBase


class NodeTypeDefinitionResponse(SchemaBase):
    """Node type definition returned from API (factory-backed)."""

    node_type: str
    label: str
    description: Optional[str] = None
    icon: Optional[str] = None
    category: str
    default_config: dict[str, Any] = {}
    supported_pipeline_types: list[str] = []


class NodeConfigSchemaResponse(SchemaBase):
    """Config schema for a specific node type (factory-backed)."""

    node_type: str
    fields: list[Any]
