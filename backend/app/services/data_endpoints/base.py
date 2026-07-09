"""
DataEndpointServiceBase — abstract base class for data endpoint service implementations.

Defines the contract for syncing data endpoints.
Plug in / plug out.
"""

from abc import ABC, abstractmethod
from typing import Any
import uuid

from sqlalchemy.orm import Session


class DataEndpointServiceBase(ABC):
    """Abstract base for data endpoint service implementations. Plug in / plug out."""

    @abstractmethod
    def sync(
        self,
        db: Session,
        endpoint_id: uuid.UUID,
        workspace_id: uuid.UUID,
        triggered_by: str,
        actor_id: uuid.UUID,
    ) -> Any:
        """Initiate a sync for a data endpoint and return the result."""
        raise NotImplementedError
