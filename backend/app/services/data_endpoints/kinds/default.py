"""
Default data endpoint service implementation.
"""

from typing import Any
import uuid

from sqlalchemy.orm import Session

from ..base import DataEndpointServiceBase
from ..factory import register_data_endpoint_service


@register_data_endpoint_service("default")
class DefaultDataEndpointService(DataEndpointServiceBase):
    """Default implementation for data endpoint sync operations."""

    def sync(
        self,
        db: Session,
        endpoint_id: uuid.UUID,
        workspace_id: uuid.UUID,
        triggered_by: str,
        actor_id: uuid.UUID,
    ) -> Any:
        """Initiate a sync for a data endpoint."""
        # TODO: Implement actual sync logic (connector discovery, transfer run creation)
        return {
            "endpoint_id": str(endpoint_id),
            "workspace_id": str(workspace_id),
            "triggered_by": triggered_by,
            "status": "queued",
        }
