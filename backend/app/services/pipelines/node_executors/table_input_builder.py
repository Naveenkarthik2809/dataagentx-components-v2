"""
TableInputSQLBuilder — generates SQL for table-input and multi-table-input nodes.

Pure-function module that takes a node config dict and runtime defaults,
returning the generated SQL string. No side effects, no DB access.

This module is independently testable and follows single-responsibility:
all SQL generation logic for table-input node types lives here.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class RuntimeDefaults:
    """Resolved environment defaults from workspace runtime config.

    Attributes:
        database: Default database name (e.g. from SNOWFLAKE_DATABASE env var).
        schema: Default schema name (e.g. from SNOWFLAKE_SCHEMA env var).
    """

    database: str
    schema: str


class TableInputSQLBuilder:
    """Generates SQL for table-input and multi-table-input pipeline nodes.

    This class encapsulates all SQL generation logic as pure functions.
    It requires a RuntimeDefaults instance for fallback resolution of
    database and schema values when the node config leaves them empty.

    Args:
        runtime_defaults: Resolved environment defaults for database/schema.
    """

    def __init__(self, runtime_defaults: RuntimeDefaults) -> None:
        self.defaults = runtime_defaults

    # ─── Public Resolution Methods ────────────────────────────────────────────

    def resolve_database(self, config_value: str) -> str:
        """Resolve database: use config value if non-empty, else runtime default.

        Args:
            config_value: The user-configured database value (may be empty/whitespace).

        Returns:
            The resolved database name.
        """
        stripped = config_value.strip() if config_value else ""
        return stripped if stripped else self.defaults.database

    def resolve_schema(self, config_value: str) -> str:
        """Resolve schema: use config value if non-empty, else runtime default.

        Args:
            config_value: The user-configured schema value (may be empty/whitespace).

        Returns:
            The resolved schema name.
        """
        stripped = config_value.strip() if config_value else ""
        return stripped if stripped else self.defaults.schema

    # ─── Public SQL Generation Methods ────────────────────────────────────────

    def build_table_input_sql(self, config: dict) -> str:
        """Generate a SELECT statement for a single table-input node.

        Reads the table, database, schema, columns, and time_offset fields from
        the provided config dict, resolving database/schema to runtime defaults
        when the config values are empty.

        Args:
            config: Node configuration dict with keys:
                - table (str): Target table name (required, non-empty).
                - database (str): Database name (optional, falls back to default).
                - schema (str): Schema name (optional, falls back to default).
                - columns (str): Comma-separated column names (optional,
                  empty means SELECT *).
                - time_offset (str): Snowflake Time Travel offset (optional).
                  Can be a negative integer (seconds offset, e.g. "-3600"),
                  a timestamp string, or a statement ID.

        Returns:
            A SQL SELECT statement in the form:
            ``SELECT {columns}\\nFROM {database}.{schema}.{table} [AT(...)]``

        Raises:
            ValueError: If the table name is empty or whitespace-only.
        """
        table = config.get("table", "").strip() if config.get("table") else ""
        if not table:
            raise ValueError("Table name is required for table-input node")

        database = self.resolve_database(config.get("database", ""))
        schema = self.resolve_schema(config.get("schema", ""))
        columns_str = config.get("columns", "")
        time_offset = (config.get("time_offset") or "").strip()

        select_clause = self._build_select_clause(columns_str)
        qualified_ref = self._build_qualified_table_ref(database, schema, table)

        # Build Time Travel clause if time_offset is provided
        time_travel_clause = self._build_time_travel_clause(time_offset)

        return f"SELECT {select_clause}\nFROM {qualified_ref}{time_travel_clause}"

    def build_multi_table_input_sql(
        self, config: dict, matched_tables: list[str]
    ) -> str:
        """Generate a UNION ALL query for a multi-table-input node.

        Builds one SELECT statement per matched table and joins them with
        UNION ALL. Optionally casts all columns to VARCHAR for union
        compatibility and/or appends a literal column identifying the
        source table name.

        Args:
            config: Node configuration dict with keys:
                - database (str): Database name (optional, falls back to default).
                - schema (str): Schema name (optional, falls back to default).
                - columns (str): Comma-separated column names (optional,
                  empty means SELECT *).
                - cast_types (bool): When True, wraps each column in
                  ``CAST(col AS VARCHAR)``.
                - add_source_table (bool): When True, appends a literal
                  ``'{table_name}' AS _source_table`` column to each SELECT.
            matched_tables: List of table names discovered from
                INFORMATION_SCHEMA (e.g. via ``build_discovery_query``).

        Returns:
            A SQL string consisting of SELECT statements joined by
            ``\\nUNION ALL\\n``.

        Raises:
            ValueError: If ``matched_tables`` is empty.
        """
        if not matched_tables:
            raise ValueError(
                f"No tables matched pattern '{config.get('pattern', '')}' "
                f"in schema '{self.resolve_schema(config.get('schema', ''))}'"
            )

        database = self.resolve_database(config.get("database", ""))
        schema = self.resolve_schema(config.get("schema", ""))
        columns_str = config.get("columns", "")
        cast_types = config.get("cast_types", False)
        add_source_table = config.get("add_source_table", False)

        statements: list[str] = []
        for table_name in matched_tables:
            qualified_ref = self._build_qualified_table_ref(database, schema, table_name)
            select_clause = self._build_select_clause(columns_str, cast_types)

            if add_source_table:
                select_clause += f", '{table_name}' AS _source_table"

            statements.append(f"SELECT {select_clause}\nFROM {qualified_ref}")

        return "\nUNION ALL\n".join(statements)

    def build_discovery_query(self, config: dict) -> str:
        """Generate an INFORMATION_SCHEMA query to discover tables matching a pattern.

        Resolves database and schema from the config (falling back to runtime
        defaults), then builds a SELECT against INFORMATION_SCHEMA.TABLES
        filtered by the configured pattern.

        Args:
            config: Node config dict with keys:
                - database (str): Database name (optional, falls back to default).
                - schema (str): Schema name (optional, falls back to default).
                - pattern_type (str): Matching strategy, currently only "like" is supported.
                - pattern (str): The pattern expression (e.g. ``'SALES_%'``).

        Returns:
            SQL query string targeting INFORMATION_SCHEMA.TABLES.

        Raises:
            ValueError: If ``pattern_type`` is not a supported value.
        """
        database = self.resolve_database(config.get("database", ""))
        schema = self.resolve_schema(config.get("schema", ""))
        pattern = config.get("pattern", "").strip()
        pattern_type = config.get("pattern_type", "like")

        if pattern_type == "like":
            return (
                f"SELECT TABLE_NAME FROM {database}.INFORMATION_SCHEMA.TABLES "
                f"WHERE TABLE_SCHEMA = '{schema}' "
                f"AND TABLE_NAME LIKE '{pattern}'"
            )

        raise ValueError(f"Unsupported pattern_type: {pattern_type}")

    # ─── Internal Helpers ─────────────────────────────────────────────────────

    def _build_qualified_table_ref(self, database: str, schema: str, table: str) -> str:
        """Build a fully qualified table reference.

        Args:
            database: Resolved database name.
            schema: Resolved schema name.
            table: Table name.

        Returns:
            Fully qualified reference in the format ``database.schema.table``.
        """
        return f"{database}.{schema}.{table}"

    def _build_time_travel_clause(self, time_offset: str) -> str:
        """Build a runtime-native time travel clause (Snowflake AT(...) syntax)."""
        from app.services.runtimes.providers.snowflake import build_time_travel_clause
        return build_time_travel_clause(time_offset)

    def _build_select_clause(self, columns: str, cast_types: bool = False) -> str:
        """Build the SELECT clause from a comma-separated columns string.

        Args:
            columns: Comma-separated column names (e.g. "col1, col2, col3").
                     If empty or whitespace-only, returns ``*``.
            cast_types: When True, wraps each column in ``CAST(col AS VARCHAR)``.

        Returns:
            The SELECT clause content (without the SELECT keyword).
        """
        stripped = columns.strip() if columns else ""
        if not stripped:
            return "*"

        col_list = [col.strip() for col in stripped.split(",") if col.strip()]

        if not col_list:
            return "*"

        if cast_types:
            return ", ".join(f"CAST({col} AS VARCHAR)" for col in col_list)

        return ", ".join(col_list)
