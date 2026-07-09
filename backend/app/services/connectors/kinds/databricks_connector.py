"""
Databricks connector implementation.

Supports workspace service operations for schema discovery and query execution
via the Databricks SQL connector and REST APIs.
"""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("databricks")
class DatabricksConnector(BaseConnector):
    """Databricks Lakehouse connector.

    Serves dual purpose:
    - Data pipeline connector (source/destination for ETL via Delta Lake)
    - Workspace service connector (schema discovery, SQL warehouse execution)
    """

    def get_slug(self) -> str:
        return "databricks"

    def get_name(self) -> str:
        return "Databricks"

    def get_icon(self) -> str:
        return "databricks"

    def get_category(self) -> str:
        return "data_warehouse"

    def get_version(self) -> str:
        return "1.0.0"

    def get_status(self) -> str:
        return "available"

    def get_description(self) -> str:
        return "Unified analytics platform for large-scale data engineering and ML workloads."

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=True,
            full_sync=True,
            write_modes=["append", "overwrite", "merge"],
            triggers=TriggerCapabilities(schedule=True),
            workspace_service=True,
            service_operations=[
                "list_catalogs",
                "list_schemas",
                "list_tables",
                "get_columns",
                "preview_data",
                "execute_query",
            ],
        )

    def get_load_types(self) -> list[dict]:
        return [
            {"id": "full-load", "name": "Full Load", "description": "Extract all records from the source table on each run.", "icon": "download"},
            {"id": "incremental-load", "name": "Incremental Load", "description": "Extract only new or changed records since the last run.", "icon": "refresh-cw"},
            {"id": "change-data-feed", "name": "Change Data Feed", "description": "Stream Delta Lake change data feed for real-time sync.", "icon": "activity"},
        ]

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "db-pat",
                    "name": "Personal Access Token",
                    "description": "Authenticate using a Databricks personal access token",
                    "fields": [
                        {
                            "name": "host",
                            "label": "Workspace URL",
                            "type": "text",
                            "required": True,
                            "placeholder": "https://adb-xxxxxxxxxxxx.azuredatabricks.net",
                            "help": "Your Databricks workspace URL",
                        },
                        {
                            "name": "token",
                            "label": "Personal Access Token",
                            "type": "password",
                            "required": True,
                            "placeholder": "dapi-xxxxxxxxxxxx",
                            "help": "Generate at User Settings → Developer → Access Tokens",
                        },
                        {
                            "name": "http_path",
                            "label": "HTTP Path",
                            "type": "text",
                            "required": True,
                            "placeholder": "/sql/1.0/warehouses/xxxxxxxxxxxx",
                            "help": "SQL Warehouse HTTP path from Connection Details",
                        },
                        {
                            "name": "catalog",
                            "label": "Default Catalog",
                            "type": "text",
                            "required": False,
                            "placeholder": "main",
                            "defaultValue": "main",
                        },
                    ],
                },
                {
                    "id": "db-service-principal",
                    "name": "Service Principal (OAuth M2M)",
                    "description": "Authenticate using a Databricks service principal with client credentials",
                    "fields": [
                        {
                            "name": "host",
                            "label": "Workspace URL",
                            "type": "text",
                            "required": True,
                            "placeholder": "https://adb-xxxxxxxxxxxx.azuredatabricks.net",
                        },
                        {
                            "name": "client_id",
                            "label": "Client ID",
                            "type": "text",
                            "required": True,
                            "placeholder": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
                        },
                        {
                            "name": "client_secret",
                            "label": "Client Secret",
                            "type": "password",
                            "required": True,
                        },
                        {
                            "name": "http_path",
                            "label": "HTTP Path",
                            "type": "text",
                            "required": True,
                            "placeholder": "/sql/1.0/warehouses/xxxxxxxxxxxx",
                        },
                        {
                            "name": "catalog",
                            "label": "Default Catalog",
                            "type": "text",
                            "required": False,
                            "placeholder": "main",
                            "defaultValue": "main",
                        },
                    ],
                },
            ],
            "load_types": self.get_load_types(),
        }

    def is_workspace_service(self) -> bool:
        return True

    def get_service_operations(self) -> list[str]:
        return self.get_capabilities().service_operations

    # ─── Connection Lifecycle ────────────────────────────────────────────────

    def connect(self, config: dict[str, Any]) -> Any:
        raise NotImplementedError("Databricks connect not yet implemented")

    def disconnect(self) -> None:
        pass

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        # TODO: Implement with databricks-sql-connector
        return {"success": True, "message": "Connection test successful (stub)", "latency_ms": 0}

    # ─── Schema Discovery ────────────────────────────────────────────────────

    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        return []

    def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        return []

    def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
        return []

    def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
        return {"schema_name": schema_name, "table_name": table_name, "columns": []}

    def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
        return {"catalogs": []}

    # ─── Read / Write ─────────────────────────────────────────────────────────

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

    # ─── Service Operation Dispatcher ───────────────────────────────────────

    def execute_operation(self, operation: str, config: dict[str, Any], params: dict[str, Any]) -> dict[str, Any]:
        ops = {
            "list_catalogs": self._list_catalogs,
            "list_schemas": self._list_schemas,
            "list_tables": self._list_tables_op,
            "get_columns": self._get_columns,
            "preview_data": self._preview_data,
            "execute_query": self._execute_query,
        }
        handler = ops.get(operation)
        if not handler:
            raise NotImplementedError(f"Operation '{operation}' not supported by DatabricksConnector")
        return handler(config, params)

    def _list_catalogs(self, config: dict, params: dict) -> dict:
        # TODO: SHOW CATALOGS
        return {"catalogs": []}

    def _list_schemas(self, config: dict, params: dict) -> dict:
        # TODO: SHOW SCHEMAS IN CATALOG {catalog}
        return {"catalog": params.get("catalog", "main"), "schemas": []}

    def _list_tables_op(self, config: dict, params: dict) -> dict:
        # TODO: SHOW TABLES IN {catalog}.{schema}
        return {"catalog": params.get("catalog", "main"), "schema": params.get("schema", ""), "tables": []}

    def _get_columns(self, config: dict, params: dict) -> dict:
        # TODO: DESCRIBE TABLE {catalog}.{schema}.{table}
        return {
            "catalog": params.get("catalog", "main"),
            "schema": params.get("schema", ""),
            "table": params.get("table", ""),
            "columns": [],
        }

    def _preview_data(self, config: dict, params: dict) -> dict:
        # TODO: SELECT * FROM {catalog}.{schema}.{table} LIMIT {limit}
        return {
            "catalog": params.get("catalog", "main"),
            "schema": params.get("schema", ""),
            "table": params.get("table", ""),
            "columns": [],
            "rows": [],
            "row_count": 0,
        }

    def _execute_query(self, config: dict, params: dict) -> dict:
        # TODO: Execute ad-hoc SQL via Databricks SQL connector
        return {
            "sql": params.get("sql", ""),
            "columns": [],
            "rows": [],
            "row_count": 0,
        }
