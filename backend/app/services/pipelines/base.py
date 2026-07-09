"""
PipelineServiceBase — abstract base class for pipeline service implementations.

Defines the contract for publishing and executing pipelines.
Plug in / plug out.
"""

from abc import ABC, abstractmethod
from typing import Any
import uuid

from sqlalchemy.orm import Session


class PipelineServiceBase(ABC):
    """Abstract base for pipeline service implementations. Plug in / plug out."""

    @abstractmethod
    def publish(
        self,
        db: Session,
        pipeline_id: uuid.UUID,
        workspace_id: uuid.UUID,
        actor_id: uuid.UUID,
    ) -> Any:
        """Publish a pipeline draft by updating its status to 'published'."""
        raise NotImplementedError

    @abstractmethod
    def execute(
        self,
        db: Session,
        pipeline_id: uuid.UUID,
        workspace_id: uuid.UUID,
        triggered_by: str,
        actor_id: uuid.UUID,
    ) -> Any:
        """Execute a pipeline and return the created transfer run."""
        raise NotImplementedError
