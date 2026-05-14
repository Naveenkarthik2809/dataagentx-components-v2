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
    write_modes: list[str] = field(default_factory=lambda: ["append"])
    triggers: TriggerCapabilities = field(default_factory=TriggerCapabilities)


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
