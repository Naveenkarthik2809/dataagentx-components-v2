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
            "auth_methods": [
                {
                    "id": "sf-oauth",
                    "name": "OAuth 2.0",
                    "description": "Authenticate using Salesforce OAuth 2.0 credentials",
                    "fields": [
                        {"name": "instanceUrl", "label": "Instance URL", "type": "text", "required": True, "placeholder": "https://myorg.salesforce.com"},
                        {"name": "clientId", "label": "Client ID", "type": "text", "required": True},
                        {"name": "clientSecret", "label": "Client Secret", "type": "password", "required": True},
                        {"name": "username", "label": "Username", "type": "text", "required": True},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "sandbox", "label": "Sandbox", "type": "toggle", "required": False, "defaultValue": False},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-sync", "name": "Full Sync", "description": "Synchronize all objects from the source on each run.", "icon": "download"},
                {"id": "incremental-sync", "name": "Incremental Sync", "description": "Sync only records modified since the last run.", "icon": "refresh-cw"},
            ],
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
