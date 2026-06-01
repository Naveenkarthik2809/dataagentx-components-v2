"""MySQL connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("mysql")
class MySQLConnector(BaseConnector):
    """MySQL database connector."""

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
            "auth_methods": [
                {
                    "id": "mysql-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using a database username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "defaultValue": "3306"},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True, "placeholder": "root"},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "ssl", "label": "SSL", "type": "toggle", "required": False, "defaultValue": False},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-load", "name": "Full Load", "description": "Extract all records from the source table on each run.", "icon": "download"},
                {"id": "incremental-load", "name": "Incremental Load", "description": "Extract only new or changed records since the last run.", "icon": "refresh-cw"},
                {"id": "cdc-binlog", "name": "CDC (Binlog)", "description": "Capture row-level changes via MySQL binary log replication.", "icon": "activity"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("MySQL connect not yet implemented")

    def disconnect(self) -> None:
        pass

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        return {"success": True, "message": "Connection test successful (stub)", "latency_ms": 0}

    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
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
        return []

    def write(
        self,
        config: dict[str, Any],
        schema_object: str,
        data: list[dict[str, Any]],
        *,
        mode: str = "append",
    ) -> dict[str, Any]:
        return {"rows_written": 0, "status": "stub"}
