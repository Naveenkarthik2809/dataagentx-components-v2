"""
Snowflake connector implementation.

Extended with OAuth support and workspace service operations for
platform-level Snowflake integration (schema discovery, query execution).
"""

from typing import Any, Optional

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("snowflake")
class SnowflakeConnector(BaseConnector):
    """Snowflake data warehouse connector.

    Serves dual purpose:
    - Data pipeline connector (source/destination for ETL)
    - Workspace service connector (schema discovery, query execution)
    """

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
            # Workspace service capabilities
            oauth=True,
            workspace_service=True,
            service_operations=[
                "list_databases",
                "list_schemas",
                "list_tables",
                "get_columns",
                "preview_data",
                "execute_query",
            ],
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "method": "manual",
                    "label": "Username & Password",
                    "fields": [
                        {"name": "name", "type": "string", "required": True, "label": "Connection Name"},
                        {"name": "account_url", "type": "string", "required": True,
                         "label": "Account URL", "help": "e.g. https://xyz.snowflakecomputing.com"},
                        {"name": "username", "type": "string", "required": True, "label": "Username"},
                        {"name": "password", "type": "password", "required": True, "label": "Password"},
                        {"name": "warehouse", "type": "string", "required": True, "label": "Warehouse"},
                        {"name": "database", "type": "string", "required": False, "label": "Database"},
                        {"name": "schema", "type": "string", "required": False, "default": "PUBLIC", "label": "Schema"},
                        {"name": "role", "type": "string", "required": False, "label": "Role"},
                    ],
                },
                {
                    "method": "key_pair",
                    "label": "Key Pair Authentication",
                    "fields": [
                        {"name": "name", "type": "string", "required": True, "label": "Connection Name"},
                        {"name": "account_url", "type": "string", "required": True, "label": "Account URL"},
                        {"name": "username", "type": "string", "required": True, "label": "Username"},
                        {"name": "private_key", "type": "password", "required": True, "label": "Private Key (PEM)"},
                        {"name": "private_key_passphrase", "type": "password", "required": False, "label": "Passphrase"},
                        {"name": "warehouse", "type": "string", "required": True, "label": "Warehouse"},
                        {"name": "database", "type": "string", "required": False, "label": "Database"},
                        {"name": "role", "type": "string", "required": False, "label": "Role"},
                    ],
                },
                {
                    "method": "oauth",
                    "label": "OAuth (Snowflake SSO)",
                    "fields": [],
                },
            ],
        }

    def is_workspace_service(self) -> bool:
        return True

    def get_service_operations(self) -> list[str]:
        return self.get_capabilities().service_operations

    # ─── OAuth Support ──────────────────────────────────────────────────────

    def supports_oauth(self) -> bool:
        return True

    def get_oauth_config(self) -> dict[str, Any]:
        return {
            "provider": "snowflake",
            "scopes": ["session:role:any"],
            "note": "Requires Snowflake OAuth integration configured in your account",
        }

    def oauth_initiate(self, config: dict[str, Any], redirect_uri: str) -> dict[str, Any]:
        """Build Snowflake OAuth authorization URL."""
        import secrets
        account_url = config.get("account_url", "")
        client_id = config.get("client_id")
        if not client_id or not account_url:
            raise ValueError("client_id and account_url are required for Snowflake OAuth")
        state = secrets.token_urlsafe(32)
        # Snowflake OAuth endpoint
        auth_url = (
            f"{account_url.rstrip('/')}/oauth/authorize"
            f"?client_id={client_id}"
            f"&redirect_uri={redirect_uri}"
            f"&response_type=code"
            f"&state={state}"
        )
        return {"redirect_url": auth_url, "state": state}

    def oauth_callback(self, code: str, state: str, config: dict[str, Any]) -> dict[str, Any]:
        """Exchange Snowflake authorization code for tokens."""
        import httpx
        account_url = config.get("account_url", "")
        token_url = f"{account_url.rstrip('/')}/oauth/token-request"
        resp = httpx.post(
            token_url,
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": config.get("redirect_uri", ""),
                "client_id": config["client_id"],
                "client_secret": config["client_secret"],
            },
            timeout=30.0,
        )
        resp.raise_for_status()
        data = resp.json()
        return {
            "access_token": data.get("access_token"),
            "refresh_token": data.get("refresh_token"),
            "expires_in": data.get("expires_in"),
            "token_type": data.get("token_type", "Bearer"),
        }

    def oauth_refresh(self, refresh_token: str, config: dict[str, Any]) -> dict[str, Any]:
        """Refresh Snowflake OAuth token."""
        import httpx
        account_url = config.get("account_url", "")
        token_url = f"{account_url.rstrip('/')}/oauth/token-request"
        resp = httpx.post(
            token_url,
            data={
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
                "client_id": config["client_id"],
                "client_secret": config["client_secret"],
            },
            timeout=30.0,
        )
        resp.raise_for_status()
        data = resp.json()
        return {
            "access_token": data.get("access_token"),
            "expires_in": data.get("expires_in"),
        }

    # ─── Connection Lifecycle ────────────────────────────────────────────────

    def connect(self, config: dict[str, Any]) -> Any:
        """Establish Snowflake connection. Requires snowflake-connector-python."""
        # TODO: Implement with snowflake-connector-python
        raise NotImplementedError("Snowflake connect not yet implemented")

    def disconnect(self) -> None:
        pass

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        """Test Snowflake connection by running SELECT 1."""
        # TODO: Implement actual connection test
        return {"success": True, "message": "Connection test successful (stub)", "latency_ms": 0}

    # ─── Schema Discovery (BaseConnector abstract methods) ────────────────────

    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        return []

    def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        return []

    def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
        return []

    def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
        return {"schema_name": schema_name, "table_name": table_name, "columns": []}

    def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
        return {"schemas": []}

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
        """Dispatch to internal Snowflake service operations."""
        ops = {
            "list_databases": self._list_databases,
            "list_schemas": self._list_schemas,
            "list_tables_op": self._list_tables_op,
            "get_columns": self._get_columns,
            "preview_data": self._preview_data,
            "execute_query": self._execute_query,
        }
        handler = ops.get(operation)
        if not handler:
            raise NotImplementedError(f"Operation '{operation}' not supported by SnowflakeConnector")
        return handler(config, params)

    # ─── Internal Service Operations ─────────────────────────────────────────

    def _list_databases(self, config: dict, params: dict) -> dict:
        """SHOW DATABASES — list all accessible databases."""
        # TODO: Implement with actual Snowflake connection
        return {"databases": []}

    def _list_schemas(self, config: dict, params: dict) -> dict:
        """SHOW SCHEMAS IN DATABASE {database}"""
        # TODO: Implement with actual Snowflake connection
        return {"database": params.get("database", ""), "schemas": []}

    def _list_tables_op(self, config: dict, params: dict) -> dict:
        """SHOW TABLES IN {database}.{schema}"""
        # TODO: Implement with actual Snowflake connection
        return {
            "database": params.get("database", ""),
            "schema": params.get("schema", ""),
            "tables": [],
        }

    def _get_columns(self, config: dict, params: dict) -> dict:
        """DESCRIBE TABLE {database}.{schema}.{table}"""
        # TODO: Implement with actual Snowflake connection
        return {
            "database": params.get("database", ""),
            "schema": params.get("schema", ""),
            "table": params.get("table", ""),
            "columns": [],
        }

    def _preview_data(self, config: dict, params: dict) -> dict:
        """SELECT * FROM {database}.{schema}.{table} LIMIT {limit}"""
        # TODO: Implement with actual Snowflake connection
        return {
            "database": params.get("database", ""),
            "schema": params.get("schema", ""),
            "table": params.get("table", ""),
            "columns": [],
            "rows": [],
            "row_count": 0,
        }

    def _execute_query(self, config: dict, params: dict) -> dict:
        """Execute ad-hoc SQL query."""
        # TODO: Implement with actual Snowflake connection
        return {
            "sql": params.get("sql", ""),
            "columns": [],
            "rows": [],
            "row_count": 0,
        }
