"""File connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("file")
class FileConnector(BaseConnector):
    """Local/remote file connector (CSV, JSON, Parquet, etc.)."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=False,
            full_sync=True,
            write_modes=["append", "overwrite"],
            triggers=TriggerCapabilities(schedule=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "file-local",
                    "name": "Local / Remote File",
                    "description": "Read from a local file path or remote URL",
                    "fields": [
                        {"name": "filePath", "label": "File Path or URL", "type": "text", "required": True},
                        {"name": "fileFormat", "label": "File Format", "type": "select", "required": True, "options": ["csv", "json", "jsonl", "parquet", "excel", "avro"]},
                        {"name": "delimiter", "label": "Delimiter (CSV)", "type": "text", "required": False, "defaultValue": ","},
                        {"name": "hasHeader", "label": "Has Header Row", "type": "toggle", "required": False, "defaultValue": True},
                        {"name": "encoding", "label": "File Encoding", "type": "text", "required": False, "defaultValue": "utf-8"},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-sync", "name": "Full Sync", "description": "Synchronize all objects from the source on each run.", "icon": "download"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("File connect not yet implemented")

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
