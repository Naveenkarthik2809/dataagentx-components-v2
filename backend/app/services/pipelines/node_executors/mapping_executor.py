"""
MappingNodeExecutor — executes mapping pipeline nodes.

This executor reads column mapping configuration (source → target pairs) from
the node config and generates a SQL SELECT statement with column aliases. It
applies configured column mappings between source and target schemas.

Follows the common executor interface pattern (execute method) so it can be
registered in the NODE_EXECUTOR_MAP dispatch and used by the execution engine.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable


@runtime_checkable
class RuntimeProvider(Protocol):
    """Protocol defining the runtime provider interface used by this executor.

    Any runtime provider (Snowflake, DuckDB, etc.) that implements
    execute_query can be injected here.
    """

    def execute_query(self, sql: str) -> dict[str, Any]: ...


class MappingNodeExecutor:
    """Executes mapping pipeline nodes by generating column-aliased SELECT SQL.

    This executor reads a list of source-to-target column mappings and a
    source table reference from the node config, then generates a SELECT
    statement with `source AS target` aliases for each mapping entry.

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol
            (must have an `execute_query(sql) -> dict` method).
        runtime_config: Workspace runtime configuration dict. Accepted for
            interface consistency with other executors.

    Example:
        >>> executor = MappingNodeExecutor(runtime_provider, runtime_config)
        >>> result = executor.execute(
        ...     config={
        ...         "mappings": [{"source": "first_name", "target": "fname"}],
        ...         "source_table": "RAW_DB.PUBLIC.CUSTOMERS",
        ...     },
        ...     dry_run=False,
        ... )
    """

    def __init__(self, runtime_provider: Any, runtime_config: dict[str, Any] | None = None) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute a mapping node by generating and optionally running column-alias SQL.

        Reads the `mappings` list from config (each item has `source` and `target`
        keys) and the `source_table` reference (resolved from upstream node output).
        Generates a SELECT clause with `{source} AS {target}` for each mapping,
        then builds the full SQL statement.

        Args:
            config: Node configuration dict containing:
                - mappings (list[dict]): List of {"source": str, "target": str} pairs.
                - source_table (str): Fully qualified table reference from upstream.
            dry_run: When True, returns the generated SQL without executing it
                against the runtime.

        Returns:
            A result dict:
                - sql (str): The generated SELECT statement.
                - executed (bool): Whether the SQL was executed against the runtime.
                - query_id (str | None): The runtime query ID if executed, else None.

        Raises:
            ValueError: If mappings list is empty or source_table is not provided.
        """
        mappings = config.get("mappings", [])
        source_table = config.get("source_table", "").strip()

        if not mappings:
            raise ValueError("Mapping node requires at least one column mapping")

        if not source_table:
            raise ValueError("Mapping node requires a source_table reference")

        select_parts = [f"{m['source']} AS {m['target']}" for m in mappings]
        sql = f"SELECT {', '.join(select_parts)}\nFROM {source_table}"

        if dry_run:
            return {"sql": sql, "executed": False, "query_id": None}

        result = self.runtime.execute_query(sql)
        return {"sql": sql, "executed": True, "query_id": result.get("query_id")}
