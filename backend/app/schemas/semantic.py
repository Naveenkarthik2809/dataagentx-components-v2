"""
Semantic & Domain model schemas — Create/Update/Response for SemanticModel and DomainModel.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import ConfigDict, field_validator

from app.schemas.base import (
    DomainEntity,
    DomainEvent,
    DomainRule,
    SchemaBase,
    SemanticMapping,
    SemanticMetric,
    SemanticRelation,
    SemanticSecurity,
    SemanticTable,
    SemanticValidationRule,
    SemanticVersion,
    VcsInfo,
)


# ─── SemanticModel Schemas ────────────────────────────────────────────────────


class SemanticModelCreate(SchemaBase):
    """Schema for creating a semantic model."""

    name: str
    version: str = "1.0.0"
    status: str = "draft"
    team: Optional[str] = None
    description: Optional[str] = None
    entity_count: Optional[int] = None
    vcs: Optional[VcsInfo] = None
    versions: list[SemanticVersion] = []
    tables: list[SemanticTable] = []
    mappings: list[SemanticMapping] = []
    relations: list[SemanticRelation] = []
    validation_rules: list[SemanticValidationRule] = []
    metrics: list[SemanticMetric] = []
    security: SemanticSecurity = SemanticSecurity()


class SemanticModelUpdate(SchemaBase):
    """Schema for updating a semantic model (all fields optional)."""

    name: Optional[str] = None
    version: Optional[str] = None
    status: Optional[str] = None
    team: Optional[str] = None
    description: Optional[str] = None
    entity_count: Optional[int] = None
    last_activity_at: Optional[datetime] = None
    vcs: Optional[VcsInfo] = None
    versions: Optional[list[SemanticVersion]] = None
    tables: Optional[list[SemanticTable]] = None
    mappings: Optional[list[SemanticMapping]] = None
    relations: Optional[list[SemanticRelation]] = None
    validation_rules: Optional[list[SemanticValidationRule]] = None
    metrics: Optional[list[SemanticMetric]] = None
    security: Optional[SemanticSecurity] = None


class SemanticModelResponse(SchemaBase):
    """Full semantic model representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    version: str
    status: str
    team: Optional[str] = None
    description: Optional[str] = None
    entity_count: Optional[int] = None
    last_activity_at: Optional[datetime] = None
    vcs: Optional[VcsInfo] = None
    versions: list[SemanticVersion]
    tables: list[SemanticTable]
    mappings: list[SemanticMapping]
    relations: list[SemanticRelation]
    validation_rules: list[SemanticValidationRule]
    metrics: list[SemanticMetric]
    security: SemanticSecurity
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None

    @field_validator("version", mode="before")
    @classmethod
    def coerce_version(cls, v: Any) -> str:
        """Accept legacy integer versions stored in the DB and convert to string."""
        return str(v) if v is not None else "1.0"


# ─── DomainModel Schemas ──────────────────────────────────────────────────────


class DomainModelCreate(SchemaBase):
    """Schema for creating a domain model."""

    name: str
    description: Optional[str] = None
    industry: str
    version: Optional[str] = None
    status: str = "draft"
    icon: Optional[str] = None
    tags: Optional[list[str]] = None
    vcs: Optional[VcsInfo] = None
    versions: list[SemanticVersion] = []
    entities: list[DomainEntity] = []
    events: list[DomainEvent] = []
    rules: list[DomainRule] = []


class DomainModelUpdate(SchemaBase):
    """Schema for updating a domain model (all fields optional)."""

    name: Optional[str] = None
    description: Optional[str] = None
    industry: Optional[str] = None
    version: Optional[str] = None
    status: Optional[str] = None
    icon: Optional[str] = None
    tags: Optional[list[str]] = None
    vcs: Optional[VcsInfo] = None
    versions: Optional[list[SemanticVersion]] = None
    entities: Optional[list[DomainEntity]] = None
    events: Optional[list[DomainEvent]] = None
    rules: Optional[list[DomainRule]] = None


class DomainModelResponse(SchemaBase):
    """Full domain model representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    description: Optional[str] = None
    industry: str
    version: Optional[str] = None
    status: str
    icon: Optional[str] = None
    tags: Optional[list[str]] = None
    vcs: Optional[VcsInfo] = None
    versions: list[SemanticVersion]
    entities: list[DomainEntity]
    events: list[DomainEvent]
    rules: list[DomainRule]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
