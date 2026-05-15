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

    # ─── Staging Methods (non-abstract, opt-in for batch extraction) ──────────

    def stage_file(
        self,
        local_path: str,
        stage_name: str,
        overwrite: bool = True,
    ) -> dict:
        """
        Upload a local file to the runtime's internal staging area.

        Used by the batch extraction flow to stage Parquet/CSV files
        before bulk loading into the target table.

        Args:
            local_path: Absolute path to the local file to upload.
            stage_name: Name of the stage (e.g., "@pipeline_stage").
            overwrite: Whether to overwrite existing files with the same name.

        Returns:
            dict with keys: status, stage, file
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support file staging. "
            "Implement stage_file() to enable batch extraction."
        )

    def load_from_stage(
        self,
        stage_name: str,
        target_table: str,
        file_format: dict,
        options: dict | None = None,
    ) -> dict:
        """
        Load all staged files into the target table.

        Executes the equivalent of Snowflake's COPY INTO — bulk loading
        from staged files with parallel processing, deduplication, and
        error handling managed by the runtime.

        Args:
            stage_name: Name of the stage containing files.
            target_table: Fully qualified target table name.
            file_format: Format specification, e.g. {"type": "PARQUET"}.
            options: Additional options, e.g. {"on_error": "CONTINUE"}.

        Returns:
            dict with keys: status, target, files_loaded
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support stage loading. "
            "Implement load_from_stage() to enable batch extraction."
        )

    def cleanup_stage(
        self,
        stage_name: str,
        pattern: str = "*",
    ) -> dict:
        """
        Remove files from the staging area after successful load.

        Should be called after load_from_stage() succeeds to free
        storage on the runtime's staging area.

        Args:
            stage_name: Name of the stage to clean.
            pattern: Glob pattern for files to remove (default: all).

        Returns:
            dict with keys: status, stage, pattern
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support stage cleanup. "
            "Implement cleanup_stage() to enable batch extraction."
        )
