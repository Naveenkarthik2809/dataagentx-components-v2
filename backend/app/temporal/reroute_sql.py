"""
Reroute SQL WHERE clause builders.

Pure string manipulation — ZERO external dependencies.
Safe to import in both Temporal activities and workflows (sandboxed).
"""

from typing import Any


def operand_to_sql(operand: dict[str, Any]) -> str:
    """Convert a condition operand to a SQL expression string."""
    op_type = operand.get("type", "value")
    value = operand.get("value", "")

    if op_type == "column":
        if not value:
            return ""
        return f'"{value}"'
    elif op_type == "value":
        if not value and value != 0:
            return ""
        try:
            float(value)
            return str(value)
        except (ValueError, TypeError):
            escaped = str(value).replace("'", "''")
            return f"'{escaped}'"
    elif op_type in ("function", "custom_code"):
        return value if value else ""
    elif op_type == "cast":
        cast_type = operand.get("cast_type", "")
        source = operand.get("source_operand", {})
        source_sql = operand_to_sql(source)
        if source_sql and cast_type:
            return f"CAST({source_sql} AS {cast_type})"
        return source_sql
    return value if value else ""


def build_sql_where(conditions: list[dict[str, Any]], combinator: str = "and") -> str:
    """Build a SQL WHERE clause from condition expressions."""
    if not conditions:
        return ""

    clause_parts = []
    for cond in conditions:
        if cond.get("type") == "group":
            children = cond.get("children", [])
            group_combinator = cond.get("combinator", "and")
            group_sql = build_sql_where(children, group_combinator)
            if group_sql:
                clause_parts.append(f"({group_sql})")
            continue

        left = cond.get("left_operand", {})
        operator = cond.get("operator", "eq")
        right = cond.get("right_operand") or {}

        left_sql = operand_to_sql(left)
        if not left_sql:
            continue

        if operator == "is_null":
            clause_parts.append(f"{left_sql} IS NULL")
            continue
        if operator == "is_not_null":
            clause_parts.append(f"{left_sql} IS NOT NULL")
            continue

        right_sql = operand_to_sql(right)
        if not right_sql:
            continue

        op_map = {
            "eq": "=", "neq": "!=", "gt": ">", "lt": "<",
            "gte": ">=", "lte": "<=", "contains": "LIKE", "in": "IN",
        }

        if operator == "contains":
            clause_parts.append(f"{left_sql} LIKE '%' || {right_sql} || '%'")
        elif operator == "in":
            clause_parts.append(f"{left_sql} IN ({right_sql})")
        else:
            sql_op = op_map.get(operator, "=")
            clause_parts.append(f"{left_sql} {sql_op} {right_sql}")

    if not clause_parts:
        return ""

    joiner = " AND " if combinator == "and" else " OR "
    return joiner.join(clause_parts)


def build_else_sql_where(negate_branches: list[dict[str, Any]]) -> str:
    """Build the Else branch WHERE clause by negating all other branch conditions."""
    negations = []
    for branch_cond in negate_branches:
        conditions = branch_cond.get("conditions", [])
        combinator = branch_cond.get("combinator", "and")
        branch_sql = build_sql_where(conditions, combinator)
        if branch_sql:
            negations.append(f"NOT ({branch_sql})")
    if not negations:
        return "1=1"
    return " AND ".join(negations)
