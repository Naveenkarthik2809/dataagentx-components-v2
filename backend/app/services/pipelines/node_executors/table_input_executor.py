"""
TableInputNodeExecutor — executes table-input and multi-table-input pipeline nodes.

This executor integrates the pure SQL generation logic from TableInputSQLBuilder
with the runtime provider to execute queries or return preview SQL in dry-run mode.

Follows the common executor interface pattern (execute method) so it can be
registered in the NODE_EXECUTOR_MAP dispatch and used by the execution engine.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable

from .table_input_builder import RuntimeDefaults, TableInputSQLBuilder


@runtime_checkable
class RuntimeProvider(Protocol):
    """Protocol defining the runtime provider interface used by this executor.

    Any runtime provider (Snowflake, DuckDB, etc.) that implements
    execute_query can be injected here.
    """

    def execute_query(self, sql: str) -> dict[str, Any]: ...


class TableInputNodeExecutor:
    """Executes table-input and multi-table-input pipeline nodes.

    This executor handles both node types through a unified `execute` interface
    that dispatches to the appropriate method based on `node_type`. It uses
    dependency injection for the runtime provider — no global state.

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol
            (must have an `execute_query(sql) -> dict` method).
        runtime_config: Workspace runtime configuration dict containing at
            minimum `"database"` and `"schema"` keys for environment defaults.

    Example:
        >>> executor = TableInputNodeExecutor(runtime_provider, runtime_config)
        >>> result = executor.execute(config=node_config, dry_run=False, node_type="table-input")
    """

    def __init__(self, runtime_provider: Any, runtime_config: dict[str, Any]) -> None:
        self.runtime = runtime_provider
        self.defaults = RuntimeDefaults(
            database=runtime_config.get("database", ""),
            schema=runtime_config.get("schema", "PUBLIC"),
        )
        self.builder = TableInputSQLBuilder(self.defaults)

    def execute(
        self, config: dict[str, Any], dry_run: bool = False, *, node_type: str = "table-input"
    ) -> dict[str, Any]:
        """Execute a table-input or multi-table-input node.

        This is the common interface method used by the NODE_EXECUTOR_MAP dispatch.
        It routes to the appropriate handler based on `node_type`.

        Args:
            config: Node configuration dict (fields depend on node_type).
            dry_run: When True and preview_sql is enabled, returns SQL without
                executing against the runtime.
            node_type: The pipeline node type string. Determines which execution
                path to follow. Defaults to "table-input".

        Returns:
            A result dict containing at minimum:
                - sql (str): The generated SQL statement.
                - executed (bool): Whether the SQL was executed against the runtime.
                - query_id (str | None): The runtime query ID if executed, else None.

        Raises:
            ValueError: If the node configuration is invalid (e.g., missing table name,
                no matched tables, unsupported pattern_type).
        """
        if node_type == "multi-table-input":
            return self._execute_multi_table_input(config, dry_run)
        return self._execute_table_input(config, dry_run)

    def _execute_table_input(self, config: dict[str, Any], dry_run: bool) -> dict[str, Any]:
        """Execute a single table-input node.

        Generates a SELECT statement from the node config and either returns
        it for preview or executes it against the runtime.

        Args:
            config: Node config with keys: table, database, schema, columns, preview_sql.
            dry_run: When True and preview_sql is enabled, skip execution.

        Returns:
            {"sql": str, "executed": bool, "query_id": str | None}
        """
        sql = self.builder.build_table_input_sql(config)

        if dry_run and config.get("preview_sql", False):
            return {"sql": sql, "executed": False, "query_id": None}

        result = self.runtime.execute_query(sql)
        return {"sql": sql, "executed": True, "query_id": result.get("query_id")}

    def _execute_multi_table_input(self, config: dict[str, Any], dry_run: bool) -> dict[str, Any]:
        """Execute a multi-table-input node.

        Performs a two-step process:
        1. Runs a discovery query against INFORMATION_SCHEMA to find matching tables.
        2. Generates a UNION ALL SQL across all matched tables.

        Args:
            config: Node config with keys: database, schema, pattern_type, pattern,
                columns, cast_types, add_source_table, preview_sql.
            dry_run: When True and preview_sql is enabled, skip execution of the
                UNION ALL query (discovery still runs to resolve table names).

        Returns:
            {
                "sql": str,
                "executed": bool,
                "query_id": str | None,
                "matched_tables": list[str]
            }
        """
        # Step 1: Discover matching tables
        discovery_sql = self.builder.build_discovery_query(config)
        discovery_result = self.runtime.execute_query(discovery_sql)
        matched_tables = self._extract_table_names(discovery_result)

        # Step 2: Generate UNION ALL SQL
        sql = self.builder.build_multi_table_input_sql(config, matched_tables)

        # Step 3: Execute or return preview
        if dry_run and config.get("preview_sql", False):
            return {
                "sql": sql,
                "executed": False,
                "query_id": None,
                "matched_tables": matched_tables,
            }

        result = self.runtime.execute_query(sql)
        return {
            "sql": sql,
            "executed": True,
            "query_id": result.get("query_id"),
            "matched_tables": matched_tables,
        }

    @staticmethod
    def _extract_table_names(query_result: dict[str, Any]) -> list[str]:
        """Extract table names from an INFORMATION_SCHEMA query result.

        Expects the result dict to contain a "rows" key with a list of
        row tuples/lists where the first element is the table name.

        Args:
            query_result: The result dict from runtime_provider.execute_query().

        Returns:
            A list of table name strings.
        """
        rows = query_result.get("rows", [])
        return [row[0] for row in rows if row]
