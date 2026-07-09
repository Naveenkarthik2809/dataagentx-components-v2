"""
Agent domain models — Tables 11-12.

- Agent: AI agent with prompts, tools, and RAG contexts
- AgentWebhookDelivery: Webhook execution log for agent tool calls
"""

import uuid as uuid_mod
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class Agent(Base, BaseModel):
    """AI agent with prompts, tools, and RAG contexts."""

    __tablename__ = "agents"

    project_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    model_name: Mapped[str] = mapped_column(Text, nullable=False)
    model_provider: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=False
    )
    config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    stats: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    prompts: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    tools: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    rag_contexts: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    tool_ids: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    prompt_ids: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))

    __table_args__ = (
        CheckConstraint("status IN ('active', 'inactive', 'error')", name="ck_agents_status"),
        Index("idx_agents_workspace", "workspace_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_agents_project", "project_id", postgresql_where=text("deleted_at IS NULL")),
    )


class AgentWebhookDelivery(Base, BaseModel):
    """Webhook execution log for agent tool calls — high write volume, independent retry lifecycle."""

    __tablename__ = "agent_webhook_deliveries"

    agent_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("agents.id", ondelete="CASCADE"), nullable=False
    )
    tool_id: Mapped[uuid_mod.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)  # references agents.tools[].id
    run_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("transfer_runs.id", ondelete="CASCADE"), nullable=False
    )
    url: Mapped[str] = mapped_column(Text, nullable=False)
    method: Mapped[str] = mapped_column(Text, nullable=False)
    request_body: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    response_code: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    response_body: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duration_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    attempt: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    delivered_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint("method IN ('POST', 'GET', 'PUT', 'PATCH')", name="ck_agent_webhook_deliveries_method"),
        CheckConstraint("status IN ('success', 'failed', 'pending')", name="ck_agent_webhook_deliveries_status"),
        Index("idx_agent_webhook_deliveries_agent", "agent_id", "delivered_at", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_agent_webhook_deliveries_run", "run_id", postgresql_where=text("deleted_at IS NULL")),
        Index("idx_agent_webhook_deliveries_status", "workspace_id", "status", postgresql_where=text("deleted_at IS NULL")),
    )
