"""Salesforce connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("salesforce")
class SalesforceConnector(BaseConnector):
    """Salesforce CRM connector."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=True,
            full_sync=True,
            write_modes=["append", "upsert"],
            triggers=TriggerCapabilities(schedule=True, webhook=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "instance_url", "type": "string", "required": True, "label": "Instance URL"},
                {"name": "client_id", "type": "string", "required": True, "label": "Client ID"},
                {"name": "client_secret", "type": "password", "required": True, "label": "Client Secret"},
                {"name": "refresh_token", "type": "password", "required": True, "label": "Refresh Token"},
                {"name": "api_version", "type": "string", "required": False, "default": "v58.0", "label": "API Version"},
                {"name": "sandbox", "type": "boolean", "required": False, "default": False, "label": "Sandbox Environment"},
            ]
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("Salesforce connect not yet implemented")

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
