"""QuickBooks connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("quickbooks")
class QuickBooksConnector(BaseConnector):
    """QuickBooks Online accounting connector."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=False,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=True,
            full_sync=True,
            write_modes=[],
            triggers=TriggerCapabilities(schedule=True, webhook=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "qb-oauth",
                    "name": "OAuth 2.0",
                    "description": "Authenticate using QuickBooks OAuth 2.0 credentials",
                    "fields": [
                        {"name": "clientId", "label": "Client ID", "type": "text", "required": True},
                        {"name": "clientSecret", "label": "Client Secret", "type": "password", "required": True},
                        {"name": "refreshToken", "label": "Refresh Token", "type": "password", "required": True},
                        {"name": "realmId", "label": "Realm ID (Company ID)", "type": "text", "required": True},
                        {"name": "environment", "label": "Environment", "type": "select", "required": True, "options": ["sandbox", "production"], "defaultValue": "production"},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-sync", "name": "Full Sync", "description": "Synchronize all objects from the source on each run.", "icon": "download"},
                {"id": "incremental-sync", "name": "Incremental Sync", "description": "Sync only records modified since the last run.", "icon": "refresh-cw"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("QuickBooks connect not yet implemented")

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
