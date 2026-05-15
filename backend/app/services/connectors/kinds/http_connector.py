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
            "fields": [
                {"name": "url", "type": "string", "required": True, "label": "URL"},
                {"name": "method", "type": "select", "required": True, "default": "GET", "label": "HTTP Method", "options": ["GET", "POST", "PUT", "PATCH"]},
                {"name": "headers", "type": "json", "required": False, "label": "Headers"},
                {"name": "body", "type": "json", "required": False, "label": "Request Body"},
                {"name": "auth_type", "type": "select", "required": False, "label": "Auth Type", "options": ["none", "bearer", "basic", "api_key"]},
                {"name": "auth_value", "type": "password", "required": False, "label": "Auth Value"},
            ]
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
