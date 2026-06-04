"""
Business Rule SQL Parser — converts arbitrary SQL into BusinessRulesConfig.

Supports any SQL dialect handled by sqlglot (PostgreSQL, Snowflake, MySQL, etc.).
Returns a structured parse result with status, extracted config, and diagnostics.
This module is pure-function / side-effect-free and has no FastAPI dependency.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Any, Literal

import sqlglot
import sqlglot.expressions as exp


# ── Result types ──────────────────────────────────────────────────────────────

ParseStatus = Literal["ok", "partial", "unparseable"]


@dataclass
class BusinessRuleParseResult:
    status: ParseStatus
    config: dict[str, Any]
    parsed_count: int
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


# ── Operator mapping ──────────────────────────────────────────────────────────

def _map_operator(node: exp.Expression) -> tuple[str, str] | None:
    """
    Map a sqlglot binary/unary expression to (operator_key, value_string).
    Returns None if the expression type is unrecognised.
    """
    if isinstance(node, exp.EQ):
        return "eq", _extract_value(node.right)
    if isinstance(node, exp.NEQ):
        return "neq", _extract_value(node.right)
    if isinstance(node, exp.GT):
        return "gt", _extract_value(node.right)
    if isinstance(node, exp.LT):
        return "lt", _extract_value(node.right)
    if isinstance(node, exp.GTE):
        return "gte", _extract_value(node.right)
    if isinstance(node, exp.LTE):
        return "lte", _extract_value(node.right)
    if isinstance(node, exp.Is):
        right = node.right
        if isinstance(right, exp.Null):
            return "is_null", ""
        return None
    if isinstance(node, exp.Not):
        inner = node.this
        if isinstance(inner, exp.Is) and isinstance(inner.right, exp.Null):
            return "is_not_null", ""
        if isinstance(inner, exp.Like):
            pattern = _extract_value(inner.expression)
            return _classify_like_pattern(pattern, negate=True)
        if isinstance(inner, exp.In):
            values = _extract_in_values(inner)
            return "not_in", values
        return None
    if isinstance(node, exp.Like) or isinstance(node, exp.ILike):
        pattern = _extract_value(node.expression)
        return _classify_like_pattern(pattern, negate=False)
    if isinstance(node, exp.In):
        values = _extract_in_values(node)
        return "in", values
    if isinstance(node, exp.Between):
        low = _extract_value(node.args.get("low"))
        high = _extract_value(node.args.get("high"))
        return "between", f"{low} AND {high}"
    # RLIKE / REGEXP_LIKE
    if isinstance(node, (exp.RegexpLike, exp.RegexpILike)):
        pattern = _extract_value(node.args.get("expression") or node.args.get("pattern"))
        return "regex", pattern
    return None


def _classify_like_pattern(pattern: str, *, negate: bool) -> tuple[str, str]:
    """Classify LIKE '%val%', 'val%', '%val' → contains/starts_with/ends_with."""
    starts = pattern.startswith("%")
    ends = pattern.endswith("%")
    val = pattern.strip("%")
    if starts and ends:
        return ("not_contains" if negate else "contains"), val
    if starts:
        return ("not_contains" if negate else "ends_with"), val
    if ends:
        return ("not_contains" if negate else "starts_with"), val
    return ("neq" if negate else "eq"), val


def _extract_value(node: exp.Expression | None) -> str:
    if node is None:
        return ""
    if isinstance(node, exp.Literal):
        return node.this
    if isinstance(node, exp.Column):
        return node.name
    return node.sql(dialect="postgres")


def _extract_in_values(node: exp.In) -> str:
    expressions = node.args.get("expressions") or []
    return ", ".join(_extract_value(e) for e in expressions)


# ── Column extraction ─────────────────────────────────────────────────────────

def _extract_column(node: exp.Expression) -> str | None:
    """Pull the column name from the left side of a binary expression."""
    # NOT (col IS NULL / col IN ... / col LIKE ...) — must unwrap the inner node first
    if isinstance(node, exp.Not):
        inner = node.this
        left = getattr(inner, "this", None)
    else:
        left = getattr(node, "this", None)
    if isinstance(left, exp.Column):
        return left.name
    return None


# ── Condition tree walker ─────────────────────────────────────────────────────

def _walk_condition(
    node: exp.Expression,
    warnings: list[str],
) -> dict[str, Any] | None:
    """
    Recursively convert a sqlglot expression node into a BusinessRule dict.
    Returns None (and appends a warning) when a node cannot be mapped.
    """
    if isinstance(node, exp.And):
        left = _walk_condition(node.left, warnings)
        right = _walk_condition(node.right, warnings)
        children = [c for c in [left, right] if c is not None]
        if not children:
            return None
        if len(children) == 1:
            return children[0]
        return {
            "id": _gen_id(),
            "type": "group",
            "combinator": "and",
            "children": children,
        }

    if isinstance(node, exp.Or):
        left = _walk_condition(node.left, warnings)
        right = _walk_condition(node.right, warnings)
        children = [c for c in [left, right] if c is not None]
        if not children:
            return None
        if len(children) == 1:
            return children[0]
        return {
            "id": _gen_id(),
            "type": "group",
            "combinator": "or",
            "children": children,
        }

    column = _extract_column(node)
    if column is None:
        warnings.append(f"Unrecognised condition (no column found): {node.sql()[:80]}")
        return None

    mapped = _map_operator(node)
    if mapped is None:
        warnings.append(f"Unsupported operator in: {node.sql()[:80]}")
        return None

    operator, value = mapped
    return {
        "id": _gen_id(),
        "type": "rule",
        "column": column,
        "operator": operator,
        "value": value,
    }


def _gen_id() -> str:
    return f"r-{uuid.uuid4().hex[:8]}"


def _count_leaf_rules(rule: dict[str, Any]) -> int:
    if rule.get("type") == "rule":
        return 1
    return sum(_count_leaf_rules(c) for c in rule.get("children", []))


# ── Detect mode ───────────────────────────────────────────────────────────────

def _has_case_pass_fail(statement: exp.Expression) -> bool:
    """Return True if SELECT contains CASE WHEN … THEN 'pass'/'fail' … END."""
    for case_node in statement.find_all(exp.Case):
        for when in case_node.args.get("ifs", []):
            then_val = when.args.get("true")
            if isinstance(then_val, exp.Literal) and then_val.this.lower() in ("pass", "fail"):
                return True
    return False


# ── Flag-mode extractor ───────────────────────────────────────────────────────

def _parse_flag_mode(
    statement: exp.Select,
    warnings: list[str],
    errors: list[str],
) -> tuple[list[dict], str]:
    """
    Extract rules from CASE WHEN … THEN 'pass' ELSE 'fail' END AS alias expressions.
    Returns (rules_list, output_column).
    """
    rules: list[dict] = []
    output_column = "rule_result"
    first_alias = True

    for sel in statement.selects:
        alias = None
        expr = sel
        if isinstance(sel, exp.Alias):
            alias = sel.alias
            expr = sel.this

        if not isinstance(expr, exp.Case):
            continue

        ifs = expr.args.get("ifs", [])
        if not ifs:
            continue

        # Confirm it's a pass/fail CASE
        then_val = ifs[0].args.get("true")
        if not (isinstance(then_val, exp.Literal) and then_val.this.lower() in ("pass", "fail")):
            continue

        if first_alias and alias:
            output_column = alias
            first_alias = False

        # Each WHEN clause is a separate rule condition
        for when_clause in ifs:
            condition_node = when_clause.args.get("this")
            if condition_node is None:
                continue
            rule = _walk_condition(condition_node, warnings)
            if rule is not None:
                if alias:
                    rule["name"] = alias
                    rule["outputColumn"] = alias
                rule["failAction"] = "flag"
                rules.append(rule)

    return rules, output_column


# ── Reject-mode extractor ─────────────────────────────────────────────────────

def _parse_reject_mode(
    statement: exp.Select,
    warnings: list[str],
    errors: list[str],
) -> tuple[list[dict], str, str]:
    """
    Extract rules from WHERE clause.
    Returns (rules_list, combinator, output_column).
    """
    where = statement.args.get("where")
    if where is None:
        errors.append("REJECT mode detected but WHERE clause is missing.")
        return [], "and", "rule_result"

    condition_node = where.this
    root = _walk_condition(condition_node, warnings)
    if root is None:
        errors.append("Could not parse WHERE clause conditions.")
        return [], "and", "rule_result"

    def _tag_reject(rule: dict[str, Any]) -> dict[str, Any]:
        rule["failAction"] = "reject"
        for child in rule.get("children", []):
            _tag_reject(child)
        return rule

    if root.get("type") == "group":
        children = [_tag_reject(c) for c in root.get("children", [])]
        return children, root.get("combinator", "and"), "rule_result"

    return [_tag_reject(root)], "and", "rule_result"


# ── Public API ────────────────────────────────────────────────────────────────

def parse_sql_to_business_rules(
    sql: str,
    dialect: str = "postgres",
) -> BusinessRuleParseResult:
    """
    Parse arbitrary SQL into a partial BusinessRulesConfig dict.

    Supports:
    - FLAG mode: SELECT *, CASE WHEN <cond> THEN 'pass' ELSE 'fail' END AS col FROM t
    - REJECT mode: SELECT * FROM t WHERE <conditions>
    - Any combination / superset of the above

    Args:
        sql:     Raw SQL string (any dialect).
        dialect: sqlglot dialect hint (default: "postgres").

    Returns:
        BusinessRuleParseResult with status, config, and diagnostics.
    """
    sql = sql.strip()
    if not sql:
        return BusinessRuleParseResult(
            status="unparseable",
            config={},
            parsed_count=0,
            errors=["Empty SQL — nothing to parse."],
        )

    warnings: list[str] = []
    errors: list[str] = []

    # ── Parse SQL ──
    try:
        statement = sqlglot.parse_one(sql, read=dialect)
    except Exception as exc:
        return BusinessRuleParseResult(
            status="unparseable",
            config={},
            parsed_count=0,
            errors=[f"SQL syntax error: {exc}"],
        )

    if not isinstance(statement, exp.Select):
        return BusinessRuleParseResult(
            status="unparseable",
            config={},
            parsed_count=0,
            errors=["Only SELECT statements are supported for Visual sync."],
        )

    # ── Detect mode ──
    has_case = _has_case_pass_fail(statement)
    has_where = statement.args.get("where") is not None
    fail_action = "flag" if has_case else "reject"

    # ── Extract rules ──
    if has_case:
        rules, output_column = _parse_flag_mode(statement, warnings, errors)
        combinator = "and"
    else:
        rules, combinator, output_column = _parse_reject_mode(statement, warnings, errors)
        output_column = "rule_result"

    # ── Determine status ──
    if not rules and errors:
        status: ParseStatus = "unparseable"
    elif warnings:
        status = "partial"
    else:
        status = "ok"

    parsed_count = sum(_count_leaf_rules(r) for r in rules)

    config: dict[str, Any] = {
        "rules": rules,
        "combinator": combinator,
        "failAction": fail_action,
        "outputColumn": output_column,
    }

    return BusinessRuleParseResult(
        status=status,
        config=config,
        parsed_count=parsed_count,
        warnings=warnings,
        errors=errors,
    )
