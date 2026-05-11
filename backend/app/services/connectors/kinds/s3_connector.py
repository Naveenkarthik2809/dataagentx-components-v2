"""AWS S3 connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("s3")
class S3Connector(BaseConnector):
    """AWS S3 object storage connector."""

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=True,
            full_sync=True,
            write_modes=["append", "overwrite"],
            triggers=TriggerCapabilities(schedule=True, event=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "bucket", "type": "string", "required": True, "label": "Bucket Name"},
                {"name": "region", "type": "string", "required": True, "default": "us-east-1", "label": "AWS Region"},
                {"name": "access_key_id", "type": "string", "required": True, "label": "Access Key ID"},
                {"name": "secret_access_key", "type": "password", "required": True, "label": "Secret Access Key"},
                {"name": "prefix", "type": "string", "required": False, "label": "Key Prefix"},
                {"name": "file_format", "type": "select", "required": False, "default": "csv", "label": "File Format", "options": ["csv", "json", "parquet", "avro"]},
            ]
        }

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("S3 connect not yet implemented")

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
