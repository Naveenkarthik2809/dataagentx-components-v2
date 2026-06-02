"""
CTE Chain Assembler — builds SQL CTE chains from a list of transform steps.

Supports:
- Single-statement nodes (most transform nodes)
- Multi-statement nodes (e.g., BusinessRule batches, staged transforms)
  Each statement becomes its own CTE in the chain.

The assembler is source-table-reference agnostic: it replaces
`source_data` (the canonical placeholder) and any explicit source table ref
with the appropriate CTE alias at each stage.
"""

from __future__ import annotations

import re
from typing import Sequence

# ── Public API ────────────────────────────────────────────────────────────────


def build_cte_chain(
    sql_steps: list[dict],
    source_table_ref: str,
    select_cols: str = "*",
    order_by: str = "",
    cte_prefix: str = "__cte",
) -> tuple[str, str]:
    """
    Wrap sql_steps into a WITH ... CTE chain.

    Each step dict must contain a "code" key. If a step's code contains
    multiple SQL statements (separated by batch dividers or semicolons),
    they are expanded into individual CTEs so every statement executes.

    Args:
        sql_steps:        Ordered list of dicts; each must have a "code" key.
        source_table_ref: Fully-qualified source table (e.g. "DB"."SCHEMA"."TABLE").
        select_cols:      Columns for the final SELECT (default "*").
        order_by:         ORDER BY clause content (without the keyword).
        cte_prefix:       Name prefix for generated CTEs.

    Returns:
        Tuple of (cte_block, final_select).
        cte_block is "" when sql_steps is empty.
    """
    order_clause = f" ORDER BY {order_by}" if order_by else ""

    if not sql_steps:
        return "", f"SELECT {select_cols} FROM {source_table_ref}{order_clause}"

    # Expand multi-statement steps into individual SQL statements
    expanded: list[str] = []
    for step in sql_steps:
        raw = (step.get("code") or "").strip()
        if not raw:
            continue
        statements = split_statements(raw)
        expanded.extend(statements)

    if not expanded:
        return "", f"SELECT {select_cols} FROM {source_table_ref}{order_clause}"

    # Build CTE parts — each statement references the previous CTE
    cte_parts: list[str] = []
    for i, sql in enumerate(expanded):
        sql = sql.rstrip(";").strip()
        if not sql:
            continue

        cte_name = f"{cte_prefix}_{len(cte_parts)}"

        if not cte_parts:
            # First CTE: replace canonical placeholder and explicit source ref
            sql = _replace_source_ref(sql, "source_data", source_table_ref)
        else:
            # Subsequent CTEs: point to the previous CTE
            prev_cte = f"{cte_prefix}_{len(cte_parts) - 1}"
            sql = _replace_source_ref(sql, "source_data", prev_cte)
            sql = _replace_source_ref(sql, source_table_ref, prev_cte)

        cte_parts.append(f"{cte_name} AS (\n  {sql}\n)")

    if not cte_parts:
        return "", f"SELECT {select_cols} FROM {source_table_ref}{order_clause}"

    last_cte = f"{cte_prefix}_{len(cte_parts) - 1}"
    cte_block = "WITH " + ",\n".join(cte_parts)
    final_select = f"SELECT {select_cols} FROM {last_cte}{order_clause}"

    return cte_block, final_select


# ── Statement Splitting ───────────────────────────────────────────────────────

# Matches batch divider blocks: lines of === or --- with an optional label line
_BATCH_DIVIDER_RE = re.compile(
    r"""
    (?:\r?\n)                       # newline before divider
    \s*--\s*[=\-]{4,}\s*            # line of ==== or ----
    (?:\r?\n\s*--[^\n]*)*           # optional label lines (-- Batch N of M ...)
    \s*\r?\n\s*--\s*[=\-]{4,}\s*   # closing line of ==== or ----
    (?:\r?\n)                       # newline after divider
    """,
    re.VERBOSE,
)

# Detects a top-level SELECT at the start of a line (not inside a subquery)
_TOP_LEVEL_SELECT_RE = re.compile(r"(?:^|\n)\s*SELECT\s", re.IGNORECASE)


def split_statements(raw: str) -> list[str]:
    """
    Split multi-statement SQL into individual executable statements.

    Handles:
    1. Batch dividers (lines of ==== or ---- with optional labels)
    2. Semicolons followed by a new top-level SELECT

    Returns at least one non-empty statement (the original) if no split occurs.
    """
    # Strategy 1: Split on batch dividers (BusinessRule, staged transforms, etc.)
    if _BATCH_DIVIDER_RE.search(raw):
        parts = _BATCH_DIVIDER_RE.split(raw)
        statements = [p.strip() for p in parts if _is_executable_sql(p)]
        if len(statements) > 1:
            return statements

    # Strategy 2: Split on semicolons between top-level SELECT statements
    select_count = len(_TOP_LEVEL_SELECT_RE.findall(raw))
    if select_count > 1:
        parts = re.split(r";\s*\n\s*(?=SELECT\s)", raw, flags=re.IGNORECASE)
        statements = [p.strip() for p in parts if _is_executable_sql(p)]
        if len(statements) > 1:
            return statements

    # No splitting — single statement
    return [raw]


# ── Helpers ───────────────────────────────────────────────────────────────────


def _is_executable_sql(text: str) -> bool:
    """Return True if text contains a meaningful SQL statement (not just comments)."""
    if not text or not text.strip():
        return False
    # Strip single-line comments
    no_comments = re.sub(r"--[^\n]*", "", text).strip()
    return bool(
        re.search(
            r"\b(SELECT|INSERT|UPDATE|DELETE|MERGE|CREATE|WITH)\b",
            no_comments,
            re.IGNORECASE,
        )
    )


def _replace_source_ref(sql: str, old_ref: str, new_ref: str) -> str:
    """
    Replace a table reference in SQL, handling both quoted and unquoted forms.

    Uses word-boundary matching for unquoted refs to avoid partial replacements
    (e.g., "source_data_v2" won't be affected when replacing "source_data").
    """
    if not old_ref or old_ref == new_ref:
        return sql

    # If the old ref is already quoted or contains dots, do a literal replace
    if '"' in old_ref or "." in old_ref:
        return sql.replace(old_ref, new_ref)

    # Unquoted identifier — use word-boundary replacement
    pattern = re.compile(r"\b" + re.escape(old_ref) + r"\b", re.IGNORECASE)
    return pattern.sub(new_ref, sql)
