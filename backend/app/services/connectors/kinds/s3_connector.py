"""AWS S3 connector implementation."""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("s3")
class S3Connector(BaseConnector):
    """AWS S3 object storage connector.

    S3 is a file-based source. It does not speak SQL.
    build_extraction_config() returns file-based parameters instead of a custom_query.
    The runtime can load directly from S3 (bypassing batch extraction) if it supports it.
    """

    # ─── Catalog Metadata ─────────────────────────────────────────────────

    def get_slug(self) -> str:
        return "s3"

    def get_name(self) -> str:
        return "Amazon S3"

    def get_icon(self) -> str:
        return "s3"

    def get_category(self) -> str:
        return "file"

    def get_description(self) -> str:
        return "Scalable object storage for data lakes and backups."

    def get_version(self) -> str:
        return "2.9.0"

    def get_load_types(self) -> list[dict[str, str]]:
        return [
            {"id": "full-sync", "name": "Full Sync", "description": "Synchronize all objects from the source on each run.", "icon": "download"},
            {"id": "new-files-only", "name": "New Files Only", "description": "Process only files added since the last sync.", "icon": "file-plus"},
        ]

    # ─── Capabilities & Config ────────────────────────────────────────────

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
            "auth_methods": [
                {
                    "id": "s3-iam",
                    "name": "IAM Credentials",
                    "description": "Authenticate using AWS IAM access keys",
                    "fields": [
                        {"name": "bucket", "label": "Bucket", "type": "text", "required": True},
                        {"name": "region", "label": "Region", "type": "select", "required": True, "options": ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1"]},
                        {"name": "accessKeyId", "label": "Access Key ID", "type": "text", "required": True},
                        {"name": "secretAccessKey", "label": "Secret Access Key", "type": "password", "required": True},
                        {"name": "prefix", "label": "Prefix", "type": "text", "required": False},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-sync", "name": "Full Sync", "description": "Synchronize all objects from the source on each run.", "icon": "download"},
                {"id": "new-files-only", "name": "New Files Only", "description": "Process only files added since the last sync.", "icon": "file-plus"},
            ],
        }

    def get_credential_fields(self) -> list[dict]:
        """
        Fields stored in CloudCredential.config for S3 staging/loading.

        access_key_id and secret_access_key map to the {{AWS_KEY_ID}} and
        {{AWS_SECRET_KEY}} placeholders used in Snowflake COPY INTO SQL.
        """
        return [
            {
                "name": "access_key_id",
                "type": "string",
                "label": "Access Key ID",
                "placeholder": "AWS_KEY_ID",
            },
            {
                "name": "secret_access_key",
                "type": "password",
                "label": "Secret Access Key",
                "placeholder": "AWS_SECRET_KEY",
            },
            {
                "name": "region",
                "type": "string",
                "label": "Region",
            },
        ]

    def build_extraction_config(self, ui_config: dict[str, Any]) -> dict[str, Any]:
        """
        S3 does not use SQL. Returns file-based extraction parameters.

        The runtime's direct_load_from_source() uses these to build
        a native COPY INTO (Snowflake) or LOAD DATA (Databricks) command.
        If direct load is not supported, open_batch_cursor() uses these
        to list and read files from S3.
        """
        return {
            "custom_query": "",  # not used for S3
            "bucket": ui_config.get("bucket", ""),
            "prefix": ui_config.get("prefix", ui_config.get("schema_name", "")),
            "pattern": ui_config.get("pattern", ""),
            "file_format": ui_config.get("file_format", "parquet"),
            "schema_name": "",
            "table_name": "",
            "data_selection": "",
            "data_source_filter": "",
            "row_limit": "",
        }

    def supports_direct_load_hint(self) -> bool:
        """Hint that S3 data can be loaded directly by runtimes that support it."""
        return True

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("S3 connect not yet implemented")

    def disconnect(self) -> None:
        pass

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        return {"success": True, "message": "Connection test successful (stub)", "latency_ms": 0}

    def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        return []

    def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
        return []

    def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
        return {"schema_name": schema_name, "table_name": table_name, "columns": []}

    def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
        return {"schemas": []}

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
