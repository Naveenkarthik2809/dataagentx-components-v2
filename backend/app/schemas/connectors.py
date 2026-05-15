"""Pydantic schemas for connector introspection endpoints."""

from pydantic import BaseModel
from typing import Any


class IntrospectionRequest(BaseModel):
    """Base request for introspection endpoints."""
    connector_type: str
    config: dict[str, Any]


class SchemaIntrospectionRequest(IntrospectionRequest):
    """Request that requires a schema_name."""
    schema_name: str


class TableIntrospectionRequest(IntrospectionRequest):
    """Request that requires schema_name and table_name."""
    schema_name: str
    table_name: str
