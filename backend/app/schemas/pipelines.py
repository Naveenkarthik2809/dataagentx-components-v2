"""
Pipeline domain schemas — Create/Update/Response for Pipeline.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal, Optional

from app.schemas.base import PipelineDraft, SchemaBase


# ─── Pipeline Schemas ─────────────────────────────────────────────────────────


class PipelineCreate(SchemaBase):
    """Schema for creating a pipeline.

    Note: owner_id is injected server-side from the authenticated user context.
    system_runtime_id is set at creation time and locked thereafter.
    """

    pipeline_project_id: Optional[uuid.UUID] = None
    pipeline_type: Literal["orchestration", "transformation"]
    system_runtime_id: Optional[uuid.UUID] = None
    name: str
    description: Optional[str] = None
    status: str = "draft"
    environment: str
    schedule: Optional[str] = None
    success_rate: Optional[Decimal] = None
    avg_duration_ms: Optional[int] = None
    drafts: list[PipelineDraft] = []


class PipelineUpdate(SchemaBase):
    """Schema for updating a pipeline (all fields optional).

    Note: system_runtime_id is NOT updatable — it is locked after creation.
    """

    pipeline_project_id: Optional[uuid.UUID] = None
    pipeline_type: Optional[Literal["orchestration", "transformation"]] = None
    name: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    environment: Optional[str] = None
    schedule: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    success_rate: Optional[Decimal] = None
    avg_duration_ms: Optional[int] = None
    drafts: Optional[list[PipelineDraft]] = None


class PipelineResponse(SchemaBase):
    """Full pipeline representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    pipeline_project_id: Optional[uuid.UUID] = None
    pipeline_type: str
    system_runtime_id: Optional[uuid.UUID] = None
    name: str
    description: Optional[str] = None
    status: str
    environment: str
    schedule: Optional[str] = None
    owner_id: uuid.UUID
    success_rate: Optional[Decimal] = None
    avg_duration_ms: Optional[int] = None
    drafts: list[PipelineDraft]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
