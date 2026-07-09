"""HTTP connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("http")
class HTTPConnector(BaseConnector):
    """HTTP/Webhook connector for raw HTTP data ingestion."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=False,
            schema_discovery=False,
            data_preview=False,
            incremental_sync=False,
            full_sync=True,
            write_modes=[],
            triggers=TriggerCapabilities(schedule=True, webhook=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "http-bearer",
                    "name": "Bearer Token",
                    "description": "Authenticate using a Bearer token",
                    "fields": [
                        {"name": "url", "label": "URL", "type": "text", "required": True},
                        {"name": "method", "label": "HTTP Method", "type": "select", "required": True, "options": ["GET", "POST", "PUT", "PATCH"], "defaultValue": "GET"},
                        {"name": "token", "label": "Bearer Token", "type": "password", "required": True},
                        {"name": "headers", "label": "Headers", "type": "text", "required": False},
                    ],
                },
                {
                    "id": "http-basic",
                    "name": "Basic Auth",
                    "description": "Authenticate using username and password",
                    "fields": [
                        {"name": "url", "label": "URL", "type": "text", "required": True},
                        {"name": "method", "label": "HTTP Method", "type": "select", "required": True, "options": ["GET", "POST", "PUT", "PATCH"], "defaultValue": "GET"},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "headers", "label": "Headers", "type": "text", "required": False},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-fetch", "name": "Full Fetch", "description": "Fetch all records from the endpoint on each run.", "icon": "download"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("HTTP connect not yet implemented")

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
