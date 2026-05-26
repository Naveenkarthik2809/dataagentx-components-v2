"""
CreateTableExecutor — executes create-table pipeline nodes.

This executor reads the table definition from the node config and generates
a CREATE OR REPLACE TABLE statement against the workspace runtime. It supports
creating tables from explicit column definitions or from upstream query results.

Follows the common executor interface pattern (execute method) so it can be
registered in the NODE_EXECUTOR_MAP dispatch and used by the execution engine.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable


@runtime_checkable
class RuntimeProvider(Protocol):
    """Protocol defining the runtime provider interface used by this executor."""

    def execute_query(self, sql: str) -> dict[str, Any]: ...


class CreateTableExecutor:
    """Executes create-table nodes by generating and running DDL statements.

    This executor reads table configuration (database, schema, table name,
    columns or source query) and generates CREATE OR REPLACE TABLE DDL.

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol.
        runtime_config: Workspace runtime configuration dict containing
            default database and schema values.

    Example:
        >>> executor = CreateTableExecutor(runtime_provider, runtime_config)
        >>> result = executor.execute(
        ...     config={
        ...         "database": "MY_DB",
        ...         "schema": "PUBLIC",
        ...         "table": "METRICS_OUTPUT",
        ...         "columns": [{"name": "id", "type": "INTEGER"}, {"name": "value", "type": "VARCHAR"}],
        ...     },
        ...     dry_run=False,
        ... )
    """

    def __init__(self, runtime_provider: Any = None, runtime_config: dict[str, Any] | None = None) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute a create-table node by generating and optionally running DDL.

        Supports two modes:
        1. Column-based: Creates table from explicit column definitions.
        2. Query-based: Creates table AS SELECT from a source query (CTAS).

        Args:
            config: Node configuration dict containing:
                - database (str): Target database (empty = use runtime default).
                - schema (str): Target schema (empty = use runtime default).
                - table (str): Target table name (required).
                - columns (list[dict]): Column definitions with name and type.
                - source_query (str): Optional SQL query for CTAS.
                - if_exists (str): "replace" (default) or "error".
            dry_run: When True, returns the generated DDL without executing.

        Returns:
            A result dict:
                - sql (str): The generated DDL statement.
                - executed (bool): Whether the DDL was executed.
                - query_id (str | None): The runtime query ID if executed.

        Raises:
            ValueError: If table name is not provided.
        """
        table_name = config.get("table", "").strip()
        if not table_name:
            raise ValueError("Create Table node requires a table name")

        database = (config.get("database", "").strip()
                    or self.runtime_config.get("database", ""))
        schema = (config.get("schema", "").strip()
                  or self.runtime_config.get("schema", "PUBLIC"))

        qualified_ref = f"{database}.{schema}.{table_name}" if database else f"{schema}.{table_name}"

        # Determine DDL mode
        source_query = config.get("source_query", "").strip()
        columns = config.get("columns", [])
        if_exists = config.get("if_exists", "replace")

        if source_query:
            # CTAS mode: CREATE TABLE AS SELECT
            if if_exists == "replace":
                sql = f"CREATE OR REPLACE TABLE {qualified_ref} AS\n{source_query}"
            else:
                sql = f"CREATE TABLE {qualified_ref} AS\n{source_query}"
        elif columns:
            # Column-based mode
            col_defs = ", ".join(
                f"{col['name']} {col.get('type', 'VARCHAR')}" for col in columns
            )
            if if_exists == "replace":
                sql = f"CREATE OR REPLACE TABLE {qualified_ref} (\n  {col_defs}\n)"
            else:
                sql = f"CREATE TABLE IF NOT EXISTS {qualified_ref} (\n  {col_defs}\n)"
        else:
            # Minimal: just create an empty table placeholder
            if if_exists == "replace":
                sql = f"CREATE OR REPLACE TABLE {qualified_ref} (id VARCHAR)"
            else:
                sql = f"CREATE TABLE IF NOT EXISTS {qualified_ref} (id VARCHAR)"

        if dry_run:
            return {"sql": sql, "executed": False, "query_id": None}

        result = self.runtime.execute_query(sql)
        return {"sql": sql, "executed": True, "query_id": result.get("query_id")}
