"""
Default agent service implementation.

Moved from the original flat services/agents.py.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.agents import Agent
from app.models.data import TransferRun
from ..base import AgentServiceBase
from ..factory import register_agent_service


@register_agent_service("default")
class DefaultAgentService(AgentServiceBase):
    """
    Implementation of agent-specific operations.

    Note: Actual agent execution and RAG indexing logic will be implemented later.
    These create the appropriate records and return them.
    """

    def run(
        self,
        db: Session,
        agent_id: uuid.UUID,
        workspace_id: uuid.UUID,
        triggered_by: str,
        actor_id: uuid.UUID,
    ) -> TransferRun:
        """
        Run an agent by creating a TransferRun with runner_type='agent'.
        """
        agent = (
            db.query(Agent)
            .filter(
                Agent.id == agent_id,
                Agent.workspace_id == workspace_id,
                Agent.deleted_at.is_(None),
            )
            .first()
        )
        if agent is None:
            raise HTTPException(status_code=404, detail="Resource not found")

        transfer_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="agent",
            runner_id=agent_id,
            status="running",
            mode="run",
            phase="initialization",
            triggered_by=triggered_by,
            started_at=datetime.now(timezone.utc),
            metrics={},
            tasks=[],
            created_by=actor_id,
        )
        db.add(transfer_run)
        db.commit()
        db.refresh(transfer_run)

        return transfer_run

    def reindex_rag(
        self,
        db: Session,
        agent_id: uuid.UUID,
        rag_id: str,
        workspace_id: uuid.UUID,
    ) -> dict[str, Any]:
        """
        Trigger a RAG context reindex for the specified agent.

        Updates the last_indexed_at timestamp on the matching RAG context.
        """
        agent = (
            db.query(Agent)
            .filter(
                Agent.id == agent_id,
                Agent.workspace_id == workspace_id,
                Agent.deleted_at.is_(None),
            )
            .first()
        )
        if agent is None:
            raise HTTPException(status_code=404, detail="Resource not found")

        # Find the RAG context by id and update last_indexed_at
        rag_contexts = agent.rag_contexts or []
        rag_found = False
        for rag in rag_contexts:
            if rag.get("id") == rag_id:
                rag["last_indexed_at"] = datetime.now(timezone.utc).isoformat()
                rag_found = True
                break

        if not rag_found:
            raise HTTPException(status_code=404, detail="RAG context not found")

        agent.rag_contexts = rag_contexts
        agent.updated_at = datetime.now(timezone.utc)
        db.commit()

        return {
            "agent_id": str(agent_id),
            "rag_id": rag_id,
            "status": "reindexing",
            "triggered_at": datetime.now(timezone.utc).isoformat(),
        }
