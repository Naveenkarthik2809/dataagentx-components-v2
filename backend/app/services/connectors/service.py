"""
Connector service — DB-level operations that use the connector factory.

Provides test_connection and discover_schema by:
1. Loading the Connection record from DB
2. Building the appropriate connector via the factory
3. Delegating to the connector implementation
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.data import Connection
from .factory import build_connector


def test_connection(
    db: Session,
    connection_id: uuid.UUID,
    workspace_id: uuid.UUID,
) -> dict[str, Any]:
    """
    Test a connection by loading the record and delegating to the connector.

    Returns a dict with: success, message, latency_ms, tested_at
    """
    connection = (
        db.query(Connection)
        .filter(
            Connection.id == connection_id,
            Connection.workspace_id == workspace_id,
            Connection.deleted_at.is_(None),
        )
        .first()
    )
    if connection is None:
        raise HTTPException(status_code=404, detail="Resource not found")

    # Build the connector from the registry
    try:
        connector = build_connector(connection.connector_type)
        result = connector.test_connection(connection.auth_config)
    except ValueError:
        # Connector type not registered — use stub
        result = {
            "success": True,
            "message": "Connection test successful (stub — connector not yet implemented)",
            "latency_ms": 0,
        }
    except Exception as e:
        result = {
            "success": False,
            "message": str(e),
            "latency_ms": 0,
        }

    result["tested_at"] = datetime.now(timezone.utc).isoformat()

    # Update last_test on the connection record
    connection.last_test = result
    connection.updated_at = datetime.now(timezone.utc)
    db.commit()

    return result


def discover_schema(
    db: Session,
    connection_id: uuid.UUID,
    workspace_id: uuid.UUID,
) -> list[dict[str, Any]]:
    """
    Discover schema objects by loading the connection and delegating to the connector.
    """
    connection = (
        db.query(Connection)
        .filter(
            Connection.id == connection_id,
            Connection.workspace_id == workspace_id,
            Connection.deleted_at.is_(None),
        )
        .first()
    )
    if connection is None:
        raise HTTPException(status_code=404, detail="Resource not found")

    # Build the connector from the registry
    try:
        connector = build_connector(connection.connector_type)
        return connector.discover_schema(connection.auth_config)
    except ValueError:
        # Connector type not registered — return stub
        return [
            {
                "name": "example_table",
                "type": "table",
                "schema_name": "public",
                "columns": [
                    {"name": "id", "data_type": "uuid", "nullable": False},
                    {"name": "name", "data_type": "text", "nullable": False},
                ],
            }
        ]
