"""Abstract base class for runtime provider implementations."""

from abc import ABC, abstractmethod
from typing import Any, AsyncGenerator


class RuntimeProviderBase(ABC):
    """Abstract base for runtime provider implementations."""

    @abstractmethod
    def validate_query(self, query: str) -> dict:
        """Validate a query without executing it."""
        ...

    @abstractmethod
    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        """Execute a query against the runtime. Returns query_ids mapping."""
        ...

    @abstractmethod
    def get_status(self) -> dict:
        """Get the current status of the runtime provider."""
        ...

    @abstractmethod
    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        """Retrieve a limited result set for a specific node's query."""
        ...

    @abstractmethod
    def get_execution_metrics(self, query_id: str) -> dict:
        """Retrieve execution metrics for a completed query."""
        ...

    @abstractmethod
    def get_query_status(self, query_id: str) -> dict:
        """Get the current state of a specific query."""
        ...

    @abstractmethod
    def cancel_query(self, query_id: str) -> bool:
        """Cancel a running query. Returns True if cancellation submitted."""
        ...

    @abstractmethod
    def validate_connection(self) -> bool:
        """Test whether the runtime is reachable with current credentials."""
        ...

    @abstractmethod
    def discover_schema(
        self,
        level: str,
        database: str | None = None,
        schema: str | None = None,
        table: str | None = None,
    ) -> dict:
        """Introspect runtime metadata catalog at the specified level."""
        ...

    @abstractmethod
    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        """Execute a DDL operation (create/alter/drop) on a schema object."""
        ...

    @abstractmethod
    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        """Yield log entries as queries transition between states."""
        ...

    @abstractmethod
    def retry_query(self, query_id: str, node_id: str) -> dict:
        """Re-execute a failed query and return new query_id."""
        ...

    @abstractmethod
    def create_session(self, config: dict) -> Any:
        """Establish a connection session with the runtime."""
        ...

    @abstractmethod
    def close_session(self) -> None:
        """Gracefully terminate the active session."""
        ...

    @abstractmethod
    def classify_error(self, error: Exception) -> str:
        """Classify an error as 'transient', 'permanent', or 'timeout'."""
        ...
