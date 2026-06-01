"""
Build SQL CTE chains from a list of transform steps.

Extracted from TemporalPipelineService — two near-identical blocks existed
(bridge path with __step_ prefix, transform path with __transform_ prefix).
"""

from __future__ import annotations


def build_cte_chain(
    sql_steps: list[dict],
    source_table_ref: str,
    select_cols: str = "*",
    order_by: str = "",
    cte_prefix: str = "__cte",
) -> tuple[str, str]:
    """
    Wrap sql_steps into a CTE chain.

    Args:
        sql_steps:        List of dicts with at least a "code" key.
        source_table_ref: The table reference replaced by __cte_0 in the first step.
        select_cols:      Column list for the final SELECT (default "*").
        order_by:         Optional ORDER BY clause (without the "ORDER BY" keyword).
        cte_prefix:       Name prefix for generated CTEs (e.g. "__step", "__transform").

    Returns:
        (cte_block, final_select) — cte_block is "" when sql_steps is empty.
    """
    order_clause = f" ORDER BY {order_by}" if order_by else ""

    if not sql_steps:
        return "", f"SELECT {select_cols} FROM {source_table_ref}{order_clause}"

    cte_parts: list[str] = []
    for i, step in enumerate(sql_steps):
        sql = step["code"].rstrip(";").strip()
        cte_name = f"{cte_prefix}_{i}"
        if i > 0:
            sql = sql.replace(source_table_ref, f"{cte_prefix}_{i - 1}")
        cte_parts.append(f"{cte_name} AS (\n  {sql}\n)")

    last_cte = f"{cte_prefix}_{len(cte_parts) - 1}"
    cte_block = "WITH " + ",\n".join(cte_parts)
    final_select = f"SELECT {select_cols} FROM {last_cte}{order_clause}"

    return cte_block, final_select
