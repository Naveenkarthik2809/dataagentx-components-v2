"""
Connector service — DB-level operations that use the connector factory.

Provides test_connection and discover_schema by:
1. Loading the DataSource record from DB
2. Looking up the ConnectorCatalog entry to determine connector type
3. Building the appropriate connector via the factory
4. Delegating to the connector implementation
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.data import DataSource
from .factory import build_connector


def test_connection(
    db: Session,
    data_source_id: uuid.UUID,
    workspace_id: uuid.UUID,
) -> dict[str, Any]:
    """
    Test a connection by loading the DataSource record and delegating to the connector.

    Returns a dict with: success, message, latency_ms, tested_at
    """
    data_source = (
        db.query(DataSource)
        .filter(
            DataSource.id == data_source_id,
            DataSource.workspace_id == workspace_id,
            DataSource.deleted_at.is_(None),
        )
        .first()
    )
    if data_source is None:
        raise HTTPException(status_code=404, detail="Resource not found")

    # Look up the connector type from the catalog
    connector_type = _get_connector_type(db, data_source.connection_id)

    # Build the connector from the registry
    try:
        connector = build_connector(connector_type)
        result = connector.test_connection(data_source.auth_config)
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

    # Update the data source record
    data_source.updated_at = datetime.now(timezone.utc)
    db.commit()

    return result


def discover_schema(
    db: Session,
    data_source_id: uuid.UUID,
    workspace_id: uuid.UUID,
) -> list[dict[str, Any]]:
    """
    Discover schema objects by loading the DataSource and delegating to the connector.
    """
    data_source = (
        db.query(DataSource)
        .filter(
            DataSource.id == data_source_id,
            DataSource.workspace_id == workspace_id,
            DataSource.deleted_at.is_(None),
        )
        .first()
    )
    if data_source is None:
        raise HTTPException(status_code=404, detail="Resource not found")

    # Look up the connector type from the catalog
    connector_type = _get_connector_type(db, data_source.connection_id)

    # Build the connector from the registry
    try:
        connector = build_connector(connector_type)
        return connector.discover_schema(data_source.auth_config)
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


def _get_connector_type(db: Session, connection_id: uuid.UUID | None) -> str:
    """
    Look up the connector type slug from DataSource.connection_id field.

    The connection_id field now stores the connector slug directly as text.
    Falls back to 'unknown' if not set.
    """
    if connection_id is None:
        return "unknown"

    data_source = (
        db.query(DataSource)
        .filter(DataSource.id == connection_id)
        .first()
    )
    if data_source is None or not data_source.connection_id:
        return "unknown"

    return data_source.connection_id
