"""PostgreSQL connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("postgres")
class PostgresConnector(BaseConnector):
    """PostgreSQL database connector."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=True,
            full_sync=True,
            write_modes=["append", "overwrite", "upsert"],
            triggers=TriggerCapabilities(schedule=True, cdc=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "host", "type": "string", "required": True, "label": "Host"},
                {"name": "port", "type": "integer", "required": True, "default": 5432, "label": "Port"},
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "username", "type": "string", "required": True, "label": "Username"},
                {"name": "password", "type": "password", "required": True, "label": "Password"},
                {"name": "schema", "type": "string", "required": False, "default": "public", "label": "Schema"},
                {"name": "ssl_mode", "type": "select", "required": False, "default": "prefer", "label": "SSL Mode", "options": ["disable", "prefer", "require", "verify-ca", "verify-full"]},
            ]
        }

    def connect(self, config: dict[str, Any]) -> Any:
        # Stub: actual PostgreSQL connection logic
        raise NotImplementedError("PostgreSQL connect not yet implemented")

    def disconnect(self) -> None:
        # Stub: close connection
        pass

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        # Stub: test PostgreSQL connectivity
        return {"success": True, "message": "Connection test successful (stub)", "latency_ms": 0}

    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        # Stub: discover tables and columns
        return []

    def read(
        self,
        config: dict[str, Any],
        schema_object: str,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        filters: Optional[dict[str, Any]] = None,
    ) -> list[dict[str, Any]]:
        # Stub: read from PostgreSQL table
        return []

    def write(
        self,
        config: dict[str, Any],
        schema_object: str,
        data: list[dict[str, Any]],
        *,
        mode: str = "append",
    ) -> dict[str, Any]:
        # Stub: write to PostgreSQL table
        return {"rows_written": 0, "status": "stub"}
