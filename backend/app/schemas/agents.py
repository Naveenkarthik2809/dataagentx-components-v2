"""
Agent domain schemas — Create/Update/Response for Agent and WebhookDelivery.
"""

import uuid
from datetime import datetime
from typing import Any, Optional

from pydantic import ConfigDict

from app.schemas.base import AgentPrompt, AgentTool, RagContext, SchemaBase


# ─── Agent Schemas ────────────────────────────────────────────────────────────


class AgentCreate(SchemaBase):
    """Schema for creating an agent."""

    project_id: Optional[uuid.UUID] = None
    name: str
    description: Optional[str] = None
    model_name: str
    model_provider: str
    status: str = "active"
    owner_id: Optional[uuid.UUID] = None
    config: dict[str, Any] = {}
    stats: dict[str, Any] = {}
    prompts: list[AgentPrompt] = []
    tools: list[AgentTool] = []
    rag_contexts: list[RagContext] = []
    tool_ids: list[str] = []
    prompt_ids: list[str] = []


class AgentUpdate(SchemaBase):
    """Schema for updating an agent (all fields optional)."""

    project_id: Optional[uuid.UUID] = None
    name: Optional[str] = None
    description: Optional[str] = None
    model_name: Optional[str] = None
    model_provider: Optional[str] = None
    status: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    config: Optional[dict[str, Any]] = None
    stats: Optional[dict[str, Any]] = None
    prompts: Optional[list[AgentPrompt]] = None
    tools: Optional[list[AgentTool]] = None
    rag_contexts: Optional[list[RagContext]] = None
    tool_ids: Optional[list[str]] = None
    prompt_ids: Optional[list[str]] = None


class AgentResponse(SchemaBase):
    """Full agent representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    project_id: Optional[uuid.UUID] = None
    name: str
    description: Optional[str] = None
    model_name: str
    model_provider: str
    status: str
    owner_id: uuid.UUID
    config: dict[str, Any]
    stats: dict[str, Any]
    prompts: list[AgentPrompt]
    tools: list[AgentTool]
    rag_contexts: list[RagContext]
    tool_ids: list[str] = []
    prompt_ids: list[str] = []
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None


# ─── AgentWebhookDelivery Schemas ─────────────────────────────────────────────


class AgentWebhookDeliveryCreate(SchemaBase):
    """Schema for creating an agent webhook delivery."""

    agent_id: uuid.UUID
    tool_id: uuid.UUID
    run_id: uuid.UUID
    url: str
    method: str
    request_body: Optional[dict[str, Any]] = None
    attempt: int = 1
    status: str = "pending"


class AgentWebhookDeliveryUpdate(SchemaBase):
    """Schema for updating an agent webhook delivery (all fields optional)."""

    response_code: Optional[int] = None
    response_body: Optional[str] = None
    duration_ms: Optional[int] = None
    attempt: Optional[int] = None
    status: Optional[str] = None
    delivered_at: Optional[datetime] = None


class AgentWebhookDeliveryResponse(SchemaBase):
    """Full agent webhook delivery representation returned from API."""

    id: uuid.UUID
    workspace_id: uuid.UUID
    agent_id: uuid.UUID
    tool_id: uuid.UUID
    run_id: uuid.UUID
    url: str
    method: str
    request_body: Optional[dict[str, Any]] = None
    response_code: Optional[int] = None
    response_body: Optional[str] = None
    duration_ms: Optional[int] = None
    attempt: int
    status: str
    delivered_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
    deleted_at: Optional[datetime] = None
