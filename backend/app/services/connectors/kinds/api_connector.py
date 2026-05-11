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
            "fields": [
                {"name": "base_url", "type": "string", "required": True, "label": "Base URL"},
                {"name": "auth_type", "type": "select", "required": True, "label": "Auth Type", "options": ["none", "api_key", "bearer", "basic", "oauth2"]},
                {"name": "api_key", "type": "password", "required": False, "label": "API Key"},
                {"name": "api_key_header", "type": "string", "required": False, "default": "X-API-Key", "label": "API Key Header"},
                {"name": "bearer_token", "type": "password", "required": False, "label": "Bearer Token"},
                {"name": "username", "type": "string", "required": False, "label": "Username"},
                {"name": "password", "type": "password", "required": False, "label": "Password"},
                {"name": "headers", "type": "json", "required": False, "label": "Custom Headers"},
            ]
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
