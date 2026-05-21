"""
TransformationNodeExecutor — executes transformation pipeline nodes.

This executor handles predefined transformation operations configured through
the transform config panel. Transformations include operations like filter,
aggregate, join, pivot, unpivot, sort, deduplicate, etc.

Each transformation type maps to a SQL generation strategy that produces
the appropriate query against the runtime.

Follows the common executor interface pattern (execute method) so it can be
registered in the NODE_EXECUTOR_MAP dispatch and used by the execution engine.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable


@runtime_checkable
class RuntimeProvider(Protocol):
    """Protocol defining the runtime provider interface used by this executor."""

    def execute_query(self, sql: str) -> dict[str, Any]: ...


class TransformationNodeExecutor:
    """Executes transformation nodes by generating and running transform SQL.

    Reads the transformation type and parameters from the node config,
    generates the appropriate SQL, and executes it against the runtime.

    Supported transformation types:
    - filter: WHERE clause filtering
    - aggregate: GROUP BY with aggregate functions
    - join: JOIN between tables
    - sort: ORDER BY clause
    - deduplicate: DISTINCT or ROW_NUMBER deduplication
    - pivot/unpivot: Pivot and unpivot operations
    - custom: Raw SQL transformation

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol.
        runtime_config: Workspace runtime configuration dict.

    Example:
        >>> executor = TransformationNodeExecutor(runtime_provider, runtime_config)
        >>> result = executor.execute(
        ...     config={
        ...         "transform_type": "filter",
        ...         "source_table": "RAW_DB.PUBLIC.ORDERS",
        ...         "conditions": [{"column": "status", "operator": "=", "value": "active"}],
        ...     },
        ...     dry_run=False,
        ... )
    """

    def __init__(self, runtime_provider: Any = None, runtime_config: dict[str, Any] | None = None) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute a transformation node by generating and running transform SQL.

        Args:
            config: Node configuration dict containing:
                - transform_type (str): Type of transformation to apply.
                - source_table (str): Input table/query reference.
                - code (str): Optional raw SQL (for custom transforms or
                  pre-generated transform code from the frontend).
                - Additional fields depend on transform_type.
            dry_run: When True, returns generated SQL without executing.

        Returns:
            A result dict:
                - sql (str): The generated transformation SQL.
                - executed (bool): Whether the SQL was executed.
                - query_id (str | None): The runtime query ID if executed.
                - transform_type (str): The transformation type applied.

        Raises:
            ValueError: If required configuration is missing.
        """
        transform_type = config.get("transform_type", "custom")
        source_table = config.get("source_table", "").strip()
        code = config.get("code", "").strip()

        # If the node has pre-generated code (from frontend template engine),
        # use it directly — this is the most common case
        if code:
            sql = code
        else:
            sql = self._generate_transform_sql(transform_type, source_table, config)

        if dry_run:
            return {
                "sql": sql,
                "executed": False,
                "query_id": None,
                "transform_type": transform_type,
            }

        result = self.runtime.execute_query(sql)
        return {
            "sql": sql,
            "executed": True,
            "query_id": result.get("query_id"),
            "transform_type": transform_type,
        }

    def _generate_transform_sql(
        self, transform_type: str, source_table: str, config: dict[str, Any]
    ) -> str:
        """Generate SQL for the specified transformation type.

        Args:
            transform_type: The type of transformation.
            source_table: The input table reference.
            config: Full node configuration.

        Returns:
            Generated SQL string.

        Raises:
            ValueError: If source_table is required but not provided.
        """
        if transform_type == "filter":
            return self._generate_filter_sql(source_table, config)
        elif transform_type == "aggregate":
            return self._generate_aggregate_sql(source_table, config)
        elif transform_type == "sort":
            return self._generate_sort_sql(source_table, config)
        elif transform_type == "deduplicate":
            return self._generate_deduplicate_sql(source_table, config)
        elif transform_type == "join":
            return self._generate_join_sql(source_table, config)
        else:
            # Custom or unknown: use source_table as passthrough
            if source_table:
                return f"SELECT * FROM {source_table}"
            raise ValueError(
                f"Transformation node requires either 'code' or 'source_table'. "
                f"transform_type='{transform_type}'"
            )

    def _generate_filter_sql(self, source_table: str, config: dict[str, Any]) -> str:
        """Generate a WHERE-clause filter SQL."""
        if not source_table:
            raise ValueError("Filter transformation requires a source_table")

        conditions = config.get("conditions", [])
        if not conditions:
            return f"SELECT * FROM {source_table}"

        where_parts = []
        for cond in conditions:
            col = cond.get("column", "")
            op = cond.get("operator", "=")
            val = cond.get("value", "")
            if col:
                if isinstance(val, str):
                    where_parts.append(f"{col} {op} '{val}'")
                else:
                    where_parts.append(f"{col} {op} {val}")

        where_clause = " AND ".join(where_parts) if where_parts else "1=1"
        return f"SELECT *\nFROM {source_table}\nWHERE {where_clause}"

    def _generate_aggregate_sql(self, source_table: str, config: dict[str, Any]) -> str:
        """Generate a GROUP BY aggregate SQL."""
        if not source_table:
            raise ValueError("Aggregate transformation requires a source_table")

        group_by = config.get("group_by", [])
        aggregations = config.get("aggregations", [])

        select_parts = list(group_by)
        for agg in aggregations:
            func = agg.get("function", "COUNT")
            col = agg.get("column", "*")
            alias = agg.get("alias", f"{func.lower()}_{col}")
            select_parts.append(f"{func}({col}) AS {alias}")

        select_clause = ", ".join(select_parts) if select_parts else "*"
        sql = f"SELECT {select_clause}\nFROM {source_table}"

        if group_by:
            sql += f"\nGROUP BY {', '.join(group_by)}"

        return sql

    def _generate_sort_sql(self, source_table: str, config: dict[str, Any]) -> str:
        """Generate an ORDER BY sort SQL."""
        if not source_table:
            raise ValueError("Sort transformation requires a source_table")

        order_by = config.get("order_by", [])
        if not order_by:
            return f"SELECT * FROM {source_table}"

        order_parts = []
        for item in order_by:
            col = item.get("column", "")
            direction = item.get("direction", "ASC").upper()
            if col:
                order_parts.append(f"{col} {direction}")

        order_clause = ", ".join(order_parts)
        return f"SELECT *\nFROM {source_table}\nORDER BY {order_clause}"

    def _generate_deduplicate_sql(self, source_table: str, config: dict[str, Any]) -> str:
        """Generate a deduplication SQL using DISTINCT or ROW_NUMBER."""
        if not source_table:
            raise ValueError("Deduplicate transformation requires a source_table")

        dedup_columns = config.get("dedup_columns", [])
        if not dedup_columns:
            return f"SELECT DISTINCT * FROM {source_table}"

        # Use ROW_NUMBER for targeted deduplication
        partition_cols = ", ".join(dedup_columns)
        order_col = config.get("order_column", dedup_columns[0])
        order_dir = config.get("order_direction", "DESC")

        return (
            f"SELECT * FROM (\n"
            f"  SELECT *, ROW_NUMBER() OVER (\n"
            f"    PARTITION BY {partition_cols}\n"
            f"    ORDER BY {order_col} {order_dir}\n"
            f"  ) AS _rn\n"
            f"  FROM {source_table}\n"
            f") WHERE _rn = 1"
        )

    def _generate_join_sql(self, source_table: str, config: dict[str, Any]) -> str:
        """Generate a JOIN SQL."""
        if not source_table:
            raise ValueError("Join transformation requires a source_table")

        join_table = config.get("join_table", "")
        join_type = config.get("join_type", "INNER").upper()
        join_conditions = config.get("join_conditions", [])

        if not join_table:
            raise ValueError("Join transformation requires a join_table")

        on_parts = []
        for cond in join_conditions:
            left_col = cond.get("left_column", "")
            right_col = cond.get("right_column", "")
            if left_col and right_col:
                on_parts.append(f"a.{left_col} = b.{right_col}")

        on_clause = " AND ".join(on_parts) if on_parts else "1=1"

        return (
            f"SELECT *\n"
            f"FROM {source_table} a\n"
            f"{join_type} JOIN {join_table} b\n"
            f"  ON {on_clause}"
        )
