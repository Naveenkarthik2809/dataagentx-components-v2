"""
Pre-filter application utilities for reroute downstream nodes.

When a component is downstream of a reroute node, the orchestrator attaches
a `pre_filter` to the execution context. Components should call
`apply_pre_filter()` after reading their input to filter records before
processing.

Usage in a component's execute() method:
    from app.pipeline.pre_filter import apply_pre_filter_parquet, apply_pre_filter_sql

    # Parquet path:
    df = pl.read_parquet(input_path)
    df = apply_pre_filter_parquet(df, context.pre_filter)

    # SQL/runtime path:
    source_ref = apply_pre_filter_sql(source_ref, context.pre_filter)
"""

from __future__ import annotations

import logging
from typing import Any, Optional

logger = logging.getLogger(__name__)


def apply_pre_filter_parquet(df: "pl.DataFrame", pre_filter: Optional[dict[str, Any]]) -> "pl.DataFrame":
    """
    Apply a reroute pre_filter to a Polars DataFrame.

    If pre_filter is None or has no conditions, returns df unchanged.
    """
    if not pre_filter:
        return df

    from app.services.pipelines.components.kinds.logic.reroute import RerouteComponent

    is_else = pre_filter.get("is_else", False)
    negate_branches = pre_filter.get("negate_branches", [])
    conditions = pre_filter.get("conditions", [])
    combinator = pre_filter.get("combinator", "and")

    try:
        if is_else and negate_branches:
            polars_filter = RerouteComponent.build_polars_else_filter(negate_branches)
        elif conditions:
            polars_filter = RerouteComponent.build_polars_filter(conditions, combinator)
        else:
            polars_filter = None

        if polars_filter is not None:
            original_count = len(df)
            df = df.filter(polars_filter)
            filtered_count = len(df)
            logger.info(
                "[pre_filter] Applied reroute filter (branch=%s): %d → %d rows",
                pre_filter.get("branch_label", "?"),
                original_count,
                filtered_count,
            )
    except Exception as e:
        logger.warning(
            "[pre_filter] Failed to apply Polars filter, passing all data: %s", e
        )

    return df


def apply_pre_filter_sql(source_ref: str, pre_filter: Optional[dict[str, Any]]) -> str:
    """
    Apply a reroute pre_filter to a SQL source reference by wrapping it
    in a subquery with a WHERE clause.

    If pre_filter is None or has no SQL WHERE, returns source_ref unchanged.

    Example:
        Input:  '"my_schema"."my_table"'
        Output: '(SELECT * FROM "my_schema"."my_table" WHERE gender = \'M\')'
    """
    if not pre_filter:
        return source_ref

    sql_where = pre_filter.get("sql_where", "")
    if not sql_where:
        return source_ref

    logger.info(
        "[pre_filter] Applying SQL pre-filter (branch=%s): WHERE %s",
        pre_filter.get("branch_label", "?"),
        sql_where[:100],
    )

    # Wrap the source in a subquery with the WHERE clause
    return f"(SELECT * FROM {source_ref} WHERE {sql_where})"
