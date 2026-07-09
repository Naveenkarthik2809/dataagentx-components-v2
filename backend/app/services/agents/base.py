"""
AgentServiceBase — abstract base class for agent service implementations.

Defines the contract for running agents and reindexing RAG contexts.
Plug in / plug out.
"""

from abc import ABC, abstractmethod
from typing import Any
import uuid

from sqlalchemy.orm import Session


class AgentServiceBase(ABC):
    """Abstract base for agent service implementations. Plug in / plug out."""

    @abstractmethod
    def run(
        self,
        db: Session,
        agent_id: uuid.UUID,
        workspace_id: uuid.UUID,
        triggered_by: str,
        actor_id: uuid.UUID,
    ) -> Any:
        """Run an agent and return the created transfer run."""
        raise NotImplementedError

    @abstractmethod
    def reindex_rag(
        self,
        db: Session,
        agent_id: uuid.UUID,
        rag_id: str,
        workspace_id: uuid.UUID,
    ) -> dict[str, Any]:
        """Trigger a RAG context reindex for the specified agent and RAG context."""
        raise NotImplementedError
