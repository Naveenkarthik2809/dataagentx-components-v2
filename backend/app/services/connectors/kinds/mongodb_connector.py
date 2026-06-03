"""MongoDB connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("mongodb")
class MongoDBConnector(BaseConnector):
    """MongoDB database connector."""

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
                    "id": "mongo-uri",
                    "name": "Connection URI",
                    "description": "Authenticate using a MongoDB connection URI",
                    "fields": [
                        {"name": "uri", "label": "URI", "type": "password", "required": True, "placeholder": "mongodb+srv://user:pass@cluster.mongodb.net/db"},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "tls", "label": "TLS", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
                {
                    "id": "mongo-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using MongoDB username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "defaultValue": "27017"},
                        {"name": "database", "label": "Database", "type": "text", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "authSource", "label": "Auth Source", "type": "text", "required": False, "placeholder": "admin"},
                        {"name": "tls", "label": "TLS", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-load", "name": "Full Load", "description": "Extract all records from the source table on each run.", "icon": "download"},
                {"id": "change-streams", "name": "Change Streams", "description": "Subscribe to real-time data changes via MongoDB change streams.", "icon": "activity"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("MongoDB connect not yet implemented")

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
