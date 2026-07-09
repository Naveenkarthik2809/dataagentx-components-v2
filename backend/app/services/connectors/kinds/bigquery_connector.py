"""Google BigQuery connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("bigquery")
class BigQueryConnector(BaseConnector):
    """Google BigQuery data warehouse connector."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=True,
            full_sync=True,
            write_modes=["append", "overwrite"],
            triggers=TriggerCapabilities(schedule=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "bq-service-account",
                    "name": "Service Account Key",
                    "description": "Authenticate using a GCP service account JSON key",
                    "fields": [
                        {"name": "projectId", "label": "Project ID", "type": "text", "required": True},
                        {"name": "serviceAccountKey", "label": "Service Account Key", "type": "password", "required": True, "placeholder": "Paste JSON key contents"},
                        {"name": "dataset", "label": "Dataset", "type": "text", "required": False},
                        {"name": "location", "label": "Location", "type": "select", "required": True, "options": ["US", "EU", "asia-east1"]},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-load", "name": "Full Load", "description": "Extract all records from the source table on each run.", "icon": "download"},
                {"id": "incremental-load", "name": "Incremental Load", "description": "Extract only new or changed records since the last run.", "icon": "refresh-cw"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("BigQuery connect not yet implemented")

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
