"""
Model versioning schemas — Create/List/Response for ModelVersion.
"""

import uuid
from datetime import datetime
from enum import Enum as PyEnum
from typing import Optional

from pydantic import field_validator

from app.schemas.base import SchemaBase


# ─── Enums ────────────────────────────────────────────────────────────────────


class ModelType(str, PyEnum):
    """Extensible string enum for model types."""

    SEMANTIC = "semantic"
    DOMAIN = "domain"


# ─── ModelVersion Schemas ─────────────────────────────────────────────────────


class ModelVersionCreate(SchemaBase):
    """Schema for creating a model version snapshot."""

    model_id: uuid.UUID
    model_type: ModelType
    version_number: str
    description: Optional[str] = None
    snapshot: dict

    @field_validator("version_number")
    @classmethod
    def version_number_not_empty(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("version_number must not be empty")
        return v.strip()


class ModelVersionListItem(SchemaBase):
    """Schema for version list items (excludes snapshot for performance)."""

    id: uuid.UUID
    model_id: uuid.UUID
    model_type: ModelType
    version_number: str
    description: Optional[str] = None
    is_default: bool
    created_at: datetime
    created_by: Optional[uuid.UUID] = None


class ModelVersionResponse(ModelVersionListItem):
    """Full model version representation returned from API."""

    workspace_id: uuid.UUID
    snapshot: dict
    updated_at: datetime
    deleted_at: Optional[datetime] = None
