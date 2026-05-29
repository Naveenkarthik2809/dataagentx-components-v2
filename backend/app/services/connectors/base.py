"""
BaseConnector — abstract base class defining the full connector contract.

Every connector implementation must extend this class and implement all
abstract methods. The managerial pattern allows plug in / plug out of
connector types without modifying core logic.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Optional

from sqlalchemy.orm import Session


@dataclass
class TriggerCapabilities:
    """Defines what trigger mechanisms a connector supports."""

    schedule: bool = False
    webhook: bool = False
    cdc: bool = False  # Change Data Capture
    event: bool = False


@dataclass
class ConnectorCapabilities:
    """Defines what operations a connector supports."""

    source: bool = False
    destination: bool = False
    schema_discovery: bool = False
    data_preview: bool = False
    incremental_sync: bool = False
    full_sync: bool = True
    batch_extraction: bool = False
    supported_pagination: list[str] = field(default_factory=list)
    write_modes: list[str] = field(default_factory=lambda: ["append"])
    triggers: TriggerCapabilities = field(default_factory=TriggerCapabilities)
    # Workspace service integration support
    oauth: bool = False
    workspace_service: bool = False
    service_operations: list[str] = field(default_factory=list)


class BaseConnector(ABC):
    """
    Abstract base for all connector implementations. Plug in / plug out.

    Each connector must declare its capabilities and implement the full
    lifecycle: connect, disconnect, test, discover schema, read, and write.
    """

    @abstractmethod
    def get_capabilities(self) -> ConnectorCapabilities:
        """Return the capabilities this connector supports."""
        raise NotImplementedError

    @abstractmethod
    def get_connection_definition(self) -> dict[str, Any]:
        """
        Return the UI schema / form definition for configuring this connector.

        Should return a dict with fields like:
        {
            "fields": [
                {"name": "host", "type": "string", "required": True, "label": "Host"},
                {"name": "port", "type": "integer", "required": True, "default": 5432},
                ...
            ]
        }
        """
        raise NotImplementedError

    @abstractmethod
    def connect(self, config: dict[str, Any]) -> Any:
        """Establish a connection using the provided configuration."""
        raise NotImplementedError

    @abstractmethod
    def disconnect(self) -> None:
        """Close the connection and release resources."""
        raise NotImplementedError

    @abstractmethod
    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        """
        Test the connection and return result.

        Returns:
            dict with keys: success (bool), message (str), latency_ms (int)
        """
        raise NotImplementedError

    @abstractmethod
    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        """
        Discover available schema objects (tables, collections, endpoints).

        Returns:
            List of schema objects with name, type, and columns/fields.
        """
        raise NotImplementedError

    @abstractmethod
    def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        """
        Fetch all available schemas from the data source.

        Returns:
            List of schema dicts: [{"schema_name": "public"}, ...]
        """
        raise NotImplementedError

    @abstractmethod
    def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
        """
        List all tables within a specific schema.

        Args:
            config: Connection configuration
            schema_name: Name of the schema to list tables from

        Returns:
            List of table dicts: [{"table_name": "users", "table_type": "BASE TABLE"}, ...]
        """
        raise NotImplementedError

    @abstractmethod
    def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
        """
        Get column-level metadata for a specific table.

        Args:
            config: Connection configuration
            schema_name: Schema containing the table
            table_name: Name of the table

        Returns:
            Dict with schema_name, table_name, and columns list.
            Each column: {column_name, data_type, is_nullable, column_default, is_primary_key}
        """
        raise NotImplementedError

    @abstractmethod
    def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
        """
        Get combined metadata dump of all schemas, tables, and columns.

        Returns:
            Dict with schemas list, each containing tables with column metadata.
        """
        raise NotImplementedError

    def get_record_counts(self, config: dict[str, Any]) -> dict[str, int]:
        """Return row counts keyed by 'schema.table'. Override for fast native queries."""
        return {}

    @abstractmethod
    def read(
        self,
        config: dict[str, Any],
        schema_object: str,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        filters: Optional[dict[str, Any]] = None,
    ) -> list[dict[str, Any]]:
        """
        Read data from the specified schema object.

        Args:
            config: Connection configuration
            schema_object: Name of the table/collection/endpoint to read from
            limit: Maximum number of records to return
            offset: Number of records to skip
            filters: Optional filter criteria

        Returns:
            List of records as dictionaries.
        """
        raise NotImplementedError

    @abstractmethod
    def write(
        self,
        config: dict[str, Any],
        schema_object: str,
        data: list[dict[str, Any]],
        *,
        mode: str = "append",
    ) -> dict[str, Any]:
        """
        Write data to the specified schema object.

        Args:
            config: Connection configuration
            schema_object: Name of the table/collection/endpoint to write to
            data: List of records to write
            mode: Write mode (append, overwrite, upsert)

        Returns:
            dict with keys: rows_written (int), status (str)
        """
        raise NotImplementedError

    # ─── Extraction Config Builder (connector-driven query construction) ────────

    def build_extraction_config(self, ui_config: dict[str, Any]) -> dict[str, Any]:
        """
        Transform UI config into extraction parameters this connector understands.

        Default implementation: standard SQL construction (works for all relational DBs).
        Non-SQL connectors (API, S3, MongoDB, Kafka) override this to return
        connector-specific extraction parameters.

        Args:
            ui_config: Merged config from the UI (draft config + component config).
                       Contains fields like schema_name, table_name, data_selection,
                       data_source_filter, row_limit, mode, sql_query, etc.

        Returns:
            dict with extraction parameters. For SQL connectors:
                {"custom_query": "SELECT ... FROM ...", "schema_name": ..., "table_name": ...}
            Non-SQL connectors return their own keys which are passed through
            to open_batch_cursor() and fetch_batch().
        """
        mode = (ui_config.get("mode") or "basic").strip()
        schema_name = ui_config.get("schema_name") or ui_config.get("schemaName") or ""
        table_name = ui_config.get("table_name") or ui_config.get("tableName") or ""
        data_selection = (ui_config.get("data_selection") or ui_config.get("dataSelection") or "").strip()
        data_source_filter = (ui_config.get("data_source_filter") or ui_config.get("dataSourceFilter") or "").strip()
        row_limit = (ui_config.get("row_limit") or ui_config.get("rowLimit") or "").strip()

        if mode == "advanced":
            custom_query = (ui_config.get("sql_query") or ui_config.get("sqlQuery") or "").strip()
        else:
            select_cols = data_selection or "*"
            from_table = f"{schema_name}.{table_name}" if schema_name and table_name else table_name
            where_clause = f" WHERE {data_source_filter}" if data_source_filter else ""
            limit_clause = f" LIMIT {row_limit}" if row_limit else ""
            custom_query = f"SELECT {select_cols} FROM {from_table}{where_clause}{limit_clause}"

        return {
            "custom_query": custom_query,
            "schema_name": schema_name,
            "table_name": table_name,
            "data_selection": data_selection,
            "data_source_filter": data_source_filter,
            "row_limit": row_limit,
        }

    # ─── Batch Extraction Methods (non-abstract, opt-in) ──────────────────────

    def estimate_row_count(
        self,
        config: dict[str, Any],
        schema_name: str,
        table_name: str,
    ) -> int:
        """
        Estimate total row count for progress tracking.

        Uses fast stats-based estimation where available (e.g., pg_class.reltuples).
        Returns 0 if estimation is not supported.

        Args:
            config: Connection configuration
            schema_name: Schema containing the table
            table_name: Name of the table

        Returns:
            Estimated row count (0 if unknown).
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support batch extraction. "
            "Implement estimate_row_count() to enable it."
        )

    def open_batch_cursor(
        self,
        config: dict[str, Any],
        schema_name: str,
        table_name: str,
        batch_size: int,
        *,
        cursor_column: Optional[str] = None,
        cursor_state: Optional[dict[str, Any]] = None,
        custom_query: Optional[str] = None,
    ) -> Any:
        """
        Open a server-side cursor for batch reading.

        Creates a resumable cursor positioned at cursor_state (if provided)
        for incremental batch extraction. The cursor should be memory-efficient
        and not load all rows into the application server.

        Args:
            config: Connection configuration
            schema_name: Schema containing the table
            table_name: Name of the table
            batch_size: Number of rows per batch fetch
            cursor_column: Column used for keyset pagination (must be indexed).
                           If None, no ORDER BY is applied.
            cursor_state: Resume state from a previous run, e.g. {"last_value": "uuid-xxx"}
            custom_query: Optional custom SQL query from the Configure step.
                          If provided, overrides the default SELECT * FROM schema.table.

        Returns:
            A cursor handle (opaque to the caller, passed to fetch_batch/close_batch_cursor).
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support batch extraction. "
            "Implement open_batch_cursor() to enable it."
        )

    def fetch_batch(
        self,
        cursor_handle: Any,
        batch_size: int,
    ) -> tuple[list[tuple], list[str], Optional[dict[str, Any]]]:
        """
        Fetch the next batch of rows from an open cursor as raw tuples.

        Returns raw tuples + column names for direct columnar conversion
        via Polars. No intermediate dict creation.

        Args:
            cursor_handle: The handle returned by open_batch_cursor()
            batch_size: Number of rows to fetch in this batch

        Returns:
            A tuple of (raw_rows, column_names, cursor_state):
            - raw_rows: List of tuples from the DB cursor. Empty = extraction complete.
            - column_names: List of column name strings.
            - cursor_state: Serializable state for resume (e.g., {"last_value": ...}).
              None if raw_rows is empty (extraction done).
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support batch extraction. "
            "Implement fetch_batch() to enable it."
        )

    def close_batch_cursor(self, cursor_handle: Any) -> None:
        """
        Close the batch cursor and release all associated resources.

        Must be called after extraction completes or on error to prevent
        resource leaks (open connections, server-side cursors, etc.).

        Args:
            cursor_handle: The handle returned by open_batch_cursor()
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support batch extraction. "
            "Implement close_batch_cursor() to enable it."
        )

    # ─── OAuth Support (opt-in, non-abstract) ─────────────────────────────────

    def supports_oauth(self) -> bool:
        """Whether this connector supports OAuth authentication."""
        return False

    def get_oauth_config(self) -> dict[str, Any]:
        """Return OAuth configuration (authorization_url, token_url, scopes, etc.)."""
        return {}

    def oauth_initiate(self, config: dict[str, Any], redirect_uri: str) -> dict[str, Any]:
        """
        Generate OAuth authorization URL.

        Args:
            config: Connector config containing client_id, etc.
            redirect_uri: The callback URL after authorization.

        Returns:
            dict with keys: redirect_url (str), state (str)
        """
        raise NotImplementedError(f"{self.__class__.__name__} does not support OAuth")

    def oauth_callback(self, code: str, state: str, config: dict[str, Any]) -> dict[str, Any]:
        """
        Exchange authorization code for tokens.

        Args:
            code: Authorization code from OAuth provider.
            state: State parameter for CSRF verification.
            config: Connector config containing client_id, client_secret, etc.

        Returns:
            dict with keys: access_token, refresh_token (optional), expires_at (optional)
        """
        raise NotImplementedError(f"{self.__class__.__name__} does not support OAuth")

    def oauth_refresh(self, refresh_token: str, config: dict[str, Any]) -> dict[str, Any]:
        """
        Refresh an expired OAuth token.

        Args:
            refresh_token: The refresh token to exchange.
            config: Connector config containing client_id, client_secret, etc.

        Returns:
            dict with keys: access_token, expires_at
        """
        raise NotImplementedError(f"{self.__class__.__name__} does not support OAuth")

    # ─── Workspace Service Operations (opt-in, non-abstract) ──────────────────

    def is_workspace_service(self) -> bool:
        """Whether this connector can serve as a workspace-level service integration."""
        return False

    def get_service_operations(self) -> list[str]:
        """Return list of named operations this connector supports beyond read/write."""
        return []

    def execute_operation(
        self, operation: str, config: dict[str, Any], params: dict[str, Any]
    ) -> dict[str, Any]:
        """
        Execute a named service operation.

        Connectors that declare workspace_service=True should override this
        to dispatch to internal operation methods.

        Args:
            operation: Name of the operation to execute.
            config: Connection credentials/config.
            params: Operation-specific parameters.

        Returns:
            dict with operation results.
        """
        raise NotImplementedError(
            f"Operation '{operation}' not supported by {self.__class__.__name__}"
        )
