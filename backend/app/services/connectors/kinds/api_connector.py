"""Generic API connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("api")
class APIConnector(BaseConnector):
    """Generic REST API connector."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=False,
            data_preview=True,
            incremental_sync=False,
            full_sync=True,
            write_modes=["append"],
            triggers=TriggerCapabilities(schedule=True, webhook=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "rest-bearer",
                    "name": "Bearer Token",
                    "description": "Authenticate using a Bearer token in the Authorization header",
                    "fields": [
                        {"name": "baseUrl", "label": "Base URL", "type": "text", "required": True, "placeholder": "https://api.example.com/v1"},
                        {"name": "token", "label": "Token", "type": "password", "required": True},
                        {"name": "headers", "label": "Headers", "type": "text", "required": False},
                    ],
                },
                {
                    "id": "rest-api-key",
                    "name": "API Key",
                    "description": "Authenticate using an API key in header or query parameter",
                    "fields": [
                        {"name": "baseUrl", "label": "Base URL", "type": "text", "required": True},
                        {"name": "apiKeyName", "label": "API Key Name", "type": "text", "required": True, "placeholder": "x-api-key"},
                        {"name": "apiKeyValue", "label": "API Key Value", "type": "password", "required": True},
                        {"name": "keyLocation", "label": "Key Location", "type": "select", "required": True, "options": ["header", "query"]},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-fetch", "name": "Full Fetch", "description": "Fetch all records from the API endpoint on each run.", "icon": "download"},
                {"id": "paginated-fetch", "name": "Paginated Fetch", "description": "Fetch records page by page following API pagination.", "icon": "book-open"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("API connect not yet implemented")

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
