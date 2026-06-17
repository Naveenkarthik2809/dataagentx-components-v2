"""Databricks runtime provider placeholder.

This module registers the Databricks provider in the runtime registry
but all methods raise NotImplementedError until a full implementation
is provided.
"""

from typing import Any, AsyncGenerator

from ..base import RuntimeProviderBase
from ..factory import register_runtime_provider


@register_runtime_provider("databricks")
class DatabricksRuntimeProvider(RuntimeProviderBase):
    """Placeholder Databricks runtime provider.

    All methods raise NotImplementedError until a full implementation
    using the Databricks SDK is provided.
    """

    def __init__(self, config: dict):
        self.config = config

    def validate_query(self, query: str) -> dict:
        """Validate a query without executing it."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        """Execute a query against the runtime."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def get_status(self) -> dict:
        """Get the current status of the runtime provider."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        """Retrieve a limited result set for a specific node's query."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def get_execution_metrics(self, query_id: str) -> dict:
        """Retrieve execution metrics for a completed query."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def get_query_status(self, query_id: str) -> dict:
        """Get the current state of a specific query."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def cancel_query(self, query_id: str) -> bool:
        """Cancel a running query."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def validate_connection(self) -> bool:
        """Test whether the runtime is reachable with current credentials."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def discover_schema(
        self,
        level: str,
        database: str | None = None,
        schema: str | None = None,
        table: str | None = None,
    ) -> dict:
        """Introspect runtime metadata catalog at the specified level."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        """Execute a DDL operation on a schema object."""
        raise NotImplementedError("Databricks provider not yet implemented")

    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        """Yield log entries as queries transition between states."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def retry_query(self, query_id: str, node_id: str) -> dict:
        """Re-execute a failed query and return new query_id."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def create_session(self, config: dict) -> Any:
        """Establish a connection session with the runtime."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def close_session(self) -> None:
        """Gracefully terminate the active session."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def classify_error(self, error: Exception) -> str:
        """Classify an error as 'transient', 'permanent', or 'timeout'."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def build_time_travel_clause(self, time_offset: str) -> str:
        """Build a Databricks time travel clause (VERSION AS OF / TIMESTAMP AS OF)."""
        raise NotImplementedError("Databricks provider not yet implemented")

    def get_supported_data_types(self) -> list[str]:
        return [
            "STRING", "INT", "BIGINT", "SMALLINT", "TINYINT",
            "DECIMAL", "FLOAT", "DOUBLE",
            "BOOLEAN",
            "TIMESTAMP", "DATE",
            "BINARY",
            "ARRAY", "MAP", "STRUCT",
        ]
