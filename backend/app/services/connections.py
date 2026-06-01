"""
ConnectionService — resolves connection credentials from the database.

Used by Temporal activities to look up source connection configs
without embedding DB access logic in the activity layer.
"""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


class ConnectionService:
    """Service for resolving data source connection credentials."""

    def resolve(
        self,
        connection_id: UUID,
        workspace_id: UUID,
    ) -> dict[str, Any]:
        """
        Resolve connection credentials from the database.

        Looks up the DataSource record by ID and workspace, returning
        the auth_config and connector_type needed for extraction.

        Args:
            connection_id: UUID of the data source connection.
            workspace_id: UUID of the workspace (for access control).

        Returns:
            dict with keys:
                - source_config: dict — connection credentials/auth config
                - connector_type: str — type of connector (e.g., "postgres", "snowflake")

        Raises:
            ValueError: If the connection is not found in the workspace.
        """
        from app.core.database import SessionLocal
        from app.models.data import DataSource

        db = SessionLocal()
        try:
            record = (
                db.query(DataSource)
                .filter(
                    DataSource.id == connection_id,
                    DataSource.workspace_id == workspace_id,
                    DataSource.deleted_at.is_(None),
                )
                .first()
            )

            if record is None:
                raise ValueError(
                    f"Connection {connection_id} not found in workspace {workspace_id}"
                )

            connector_type = getattr(record, "connector_type", None) or "postgres"
            auth_config = record.auth_config or {}

            logger.info(
                "Resolved connector_type=%s for connection=%s",
                connector_type,
                connection_id,
            )

            return {
                "source_config": auth_config,
                "connector_type": connector_type,
            }
        finally:
            db.close()
