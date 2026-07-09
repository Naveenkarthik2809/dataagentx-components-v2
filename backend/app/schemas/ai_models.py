"""
AI Models domain schemas — Create/Update/Response for AiModel.
"""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import ConfigDict

from app.schemas.base import AiBenchmark, AiCapability, AiDeployment, SchemaBase


# ─── AiModel Schemas ──────────────────────────────────────────────────────────


class AiModelCreate(SchemaBase):
    """Schema for creating an AI model."""

    name: str
    provider: str
    version: str
    type: str
    status: str = "available"
    context_window: Optional[int] = None
    cost_per_1k_tokens: Optional[Decimal] = None
    latency_ms: Optional[int] = None
    capabilities: list[AiCapability] = []
    benchmarks: list[AiBenchmark] = []
    deployment: Optional[AiDeployment] = None


class AiModelUpdate(SchemaBase):
    """Schema for updating an AI model (all fields optional)."""

    name: Optional[str] = None
    provider: Optional[str] = None
    version: Optional[str] = None
    type: Optional[str] = None
    status: Optional[str] = None
    context_window: Optional[int] = None
    cost_per_1k_tokens: Optional[Decimal] = None
    latency_ms: Optional[int] = None
    capabilities: Optional[list[AiCapability]] = None
    benchmarks: Optional[list[AiBenchmark]] = None
    deployment: Optional[AiDeployment] = None


class AiModelResponse(SchemaBase):
    """Full AI model representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    provider: str
    version: str
    type: str
    status: str
    context_window: Optional[int] = None
    cost_per_1k_tokens: Optional[Decimal] = None
    latency_ms: Optional[int] = None
    capabilities: list[AiCapability]
    benchmarks: list[AiBenchmark]
    deployment: Optional[AiDeployment] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
