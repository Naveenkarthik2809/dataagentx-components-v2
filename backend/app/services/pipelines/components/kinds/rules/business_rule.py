# backend/app/services/pipelines/components/kinds/rules/business_rule.py
"""
Business Rule component — SQL generation, config parsing, and SQL-to-config
reverse parsing all live here so the feature is self-contained.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Any, Literal

import sqlglot
import sqlglot.expressions as exp

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


# ── Parse result types ────────────────────────────────────────────────────────

ParseStatus = Literal["ok", "partial", "unparseable"]


@dataclass
class BusinessRuleParseResult:
    """Structured result returned by parse_sql_to_business_rules."""

    status: ParseStatus
    config: dict[str, Any]
    parsed_count: int
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


# ── SQL → BusinessRulesConfig parser ─────────────────────────────────────────
# Pure functions; no side effects; no FastAPI dependency.

def _gen_id() -> str:
    return f"r-{uuid.uuid4().hex[:8]}"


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


def _classify_like_pattern(pattern: str, *, negate: bool) -> tuple[str, str]:
    """LIKE '%val%' → contains/starts_with/ends_with (negated variants too)."""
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


def _map_operator(node: exp.Expression) -> tuple[str, str] | None:
    """Map a sqlglot expression to (operator_key, value_string). None = unrecognised."""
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
        if isinstance(node.right, exp.Null):
            return "is_null", ""
        return None
    if isinstance(node, exp.Not):
        inner = node.this
        if isinstance(inner, exp.Is) and isinstance(inner.right, exp.Null):
            return "is_not_null", ""
        if isinstance(inner, exp.Like):
            return _classify_like_pattern(_extract_value(inner.expression), negate=True)
        if isinstance(inner, exp.In):
            return "not_in", _extract_in_values(inner)
        return None
    if isinstance(node, (exp.Like, exp.ILike)):
        return _classify_like_pattern(_extract_value(node.expression), negate=False)
    if isinstance(node, exp.In):
        return "in", _extract_in_values(node)
    if isinstance(node, exp.Between):
        low = _extract_value(node.args.get("low"))
        high = _extract_value(node.args.get("high"))
        return "between", f"{low} AND {high}"
    if isinstance(node, (exp.RegexpLike, exp.RegexpILike)):
        pattern = _extract_value(node.args.get("expression") or node.args.get("pattern"))
        return "regex", pattern
    return None


def _extract_column(node: exp.Expression) -> str | None:
    """Pull the column name from a condition expression.

    Handles:
    - Simple binary:  "id" > 1000  (node.this is Column)
    - Function-wrapped: LENGTH("name") >= 2  (Column inside function args)
    - NOT expressions: NOT "x" IS NULL  (Column inside inner expr)
    - Modulo/math:  "id" % 2 = 0  (Column inside left-hand math expr)
    """
    # For NOT, descend into the inner expression
    if isinstance(node, exp.Not):
        inner = node.this
        # NOT col IS NULL  →  inner is Is(this=Column, ...)
        # NOT col LIKE ... →  inner is Like(this=Column, ...)
        # NOT col IN (...)  → inner is In(this=Column, ...)
        col = _find_first_column(inner)
        return col

    # For binary expressions (EQ, GT, LT, GTE, LTE, NEQ, Like, etc.)
    # check left-hand side first, then fall back to full subtree search
    left = getattr(node, "this", None)
    if isinstance(left, exp.Column):
        # Guard against unquoted date-part keywords parsed as Column
        ident = left.this
        if isinstance(ident, exp.Identifier) and not ident.quoted:
            if ident.name.lower() in _DATE_PART_KEYWORDS:
                # Skip this pseudo-column and search deeper in the whole node
                col = _find_first_column(node)
                return col
        return left.name

    # Left side might be a function call or math expression wrapping a column
    col = _find_first_column(left) if left is not None else None
    if col:
        return col

    # For In/Between/Is nodes, the target is in node.this
    if isinstance(node, (exp.In, exp.Between, exp.Is)):
        target = node.this
        if isinstance(target, exp.Column):
            return target.name
        return _find_first_column(target)

    return None


def _find_first_column(node: exp.Expression | None) -> str | None:
    """Recursively find the first real Column node in an expression subtree.

    Skips unquoted identifiers that are date-part keywords (year, month, day, etc.)
    which sqlglot may parse as Column nodes inside functions like DATEDIFF.
    """
    if node is None:
        return None
    if isinstance(node, exp.Column):
        # Skip unquoted date-part keywords that masquerade as columns
        ident = node.this
        if isinstance(ident, exp.Identifier) and not ident.quoted:
            name_lower = ident.name.lower()
            if name_lower in _DATE_PART_KEYWORDS:
                return None
        return node.name
    # Search children depth-first
    for child in node.iter_expressions():
        result = _find_first_column(child)
        if result:
            return result
    return None


# Date-part keywords that sqlglot may parse as Column nodes inside DATEDIFF etc.
_DATE_PART_KEYWORDS = frozenset({
    "year", "month", "day", "hour", "minute", "second",
    "quarter", "week", "dayofweek", "dayofyear",
    "microsecond", "millisecond", "nanosecond",
    "epoch", "dow", "doy", "yy", "mm", "dd", "hh", "mi", "ss",
})


def _walk_condition(node: exp.Expression, warnings: list[str], write_dialect: str = "snowflake") -> dict[str, Any] | None:
    """Recursively convert a sqlglot expression node into a BusinessRule dict."""
    # Unwrap parentheses
    if isinstance(node, exp.Paren):
        return _walk_condition(node.this, warnings, write_dialect)

    if isinstance(node, exp.And):
        children = [c for c in [
            _walk_condition(node.left, warnings, write_dialect),
            _walk_condition(node.right, warnings, write_dialect),
        ] if c is not None]
        if not children:
            return None
        if len(children) == 1:
            return children[0]
        return {"id": _gen_id(), "type": "group", "combinator": "and", "children": children}

    if isinstance(node, exp.Or):
        children = [c for c in [
            _walk_condition(node.left, warnings, write_dialect),
            _walk_condition(node.right, warnings, write_dialect),
        ] if c is not None]
        if not children:
            return None
        if len(children) == 1:
            return children[0]
        return {"id": _gen_id(), "type": "group", "combinator": "or", "children": children}

    column = _extract_column(node)
    if column is None:
        warnings.append(f"Unrecognised condition (no column found): {node.sql()[:80]}")
        return None

    mapped = _map_operator(node)
    if mapped is None:
        warnings.append(f"Unsupported operator in: {node.sql()[:80]}")
        return None

    operator, value = mapped

    # Determine if this is a "complex" condition (function-wrapped, multi-column, etc.)
    # that can't be faithfully reconstructed from just column+operator+value.
    # If so, preserve the raw SQL so code generation can emit the exact expression.
    raw_sql = None
    if _is_complex_condition(node):
        raw_sql = node.sql(dialect=write_dialect)

    rule: dict[str, Any] = {
        "id": _gen_id(), "type": "rule",
        "column": column, "operator": operator, "value": value,
    }
    if raw_sql:
        rule["rawSql"] = raw_sql
    return rule


def _count_leaf_rules(rule: dict[str, Any]) -> int:
    if rule.get("type") == "rule":
        return 1
    return sum(_count_leaf_rules(c) for c in rule.get("children", []))


def _is_complex_condition(node: exp.Expression) -> bool:
    """Return True if the condition uses functions, casts, or math on the column,
    OR if the right-hand value is not a simple literal (e.g. CURRENT_DATE, functions).

    Simple conditions like "col" > 1000, "col" IS NULL, "col" LIKE '%x%' are NOT complex.
    Complex conditions like LENGTH("col") > 5, DATEDIFF(year, "col", ...) >= 18,
    "col" <= CURRENT_DATE, "col" = INITCAP("col") ARE complex.
    RLIKE/REGEXP_LIKE is always complex (regex escaping is fragile).
    """
    # RLIKE/REGEXP_LIKE is always complex — regex patterns have escaping that
    # doesn't survive a round-trip through plain string storage
    if isinstance(node, (exp.RegexpLike, exp.RegexpILike)):
        return True

    if isinstance(node, exp.Not):
        inner = node.this
        # NOT col IS NULL → simple; NOT col LIKE ... → simple
        if isinstance(inner, (exp.RegexpLike, exp.RegexpILike)):
            return True
        left = getattr(inner, "this", None)
        if isinstance(left, exp.Column):
            return False
        return True

    left = getattr(node, "this", None)
    if left is None:
        return True

    # Check left side
    left_is_simple = False
    if isinstance(left, exp.Column):
        # But check if it's a date-part keyword masquerading as column
        ident = left.this
        if isinstance(ident, exp.Identifier) and not ident.quoted:
            if ident.name.lower() in _DATE_PART_KEYWORDS:
                return True
        left_is_simple = True
    else:
        # Function call, Cast, arithmetic, etc. on the left = complex
        return True

    # Left is a simple column — now check right side.
    # If the right-hand value is a function, column ref, or expression (not a plain Literal),
    # mark as complex to avoid mis-quoting things like CURRENT_DATE, INITCAP("col"), etc.
    right = getattr(node, "expression", None) or getattr(node, "right", None)
    if right is not None and not isinstance(right, exp.Literal):
        # The right side is not a plain literal — it's a function, column, or expression
        # This would not survive a round-trip through simple value quoting
        return True

    return False


def _has_case_pass_fail(statement: exp.Expression) -> bool:
    for case_node in statement.find_all(exp.Case):
        for when in case_node.args.get("ifs", []):
            then_val = when.args.get("true")
            if isinstance(then_val, exp.Literal) and then_val.this.lower() in ("pass", "fail"):
                return True
    return False


def _parse_flag_mode(
    statement: exp.Select,
    warnings: list[str],
    errors: list[str],
    write_dialect: str = "snowflake",
) -> tuple[list[dict], str]:
    """Extract rules from CASE WHEN … THEN 'pass'/'fail' END AS alias columns."""
    rules: list[dict] = []
    output_column = "rule_result"
    first_alias = True

    for sel in statement.selects:
        alias, expr = (sel.alias, sel.this) if isinstance(sel, exp.Alias) else (None, sel)
        if not isinstance(expr, exp.Case):
            continue
        ifs = expr.args.get("ifs", [])
        if not ifs:
            continue
        then_val = ifs[0].args.get("true")
        if not (isinstance(then_val, exp.Literal) and then_val.this.lower() in ("pass", "fail")):
            continue
        if first_alias and alias:
            output_column = alias
            first_alias = False
        for when_clause in ifs:
            condition_node = when_clause.args.get("this")
            if condition_node is None:
                continue
            rule = _walk_condition(condition_node, warnings, write_dialect)
            if rule is not None:
                if alias:
                    rule["name"] = alias
                    rule["outputColumn"] = alias
                rule["failAction"] = "flag"
                rules.append(rule)

    return rules, output_column


def _parse_reject_mode(
    statement: exp.Select,
    warnings: list[str],
    errors: list[str],
    write_dialect: str = "snowflake",
) -> tuple[list[dict], str, str]:
    """Extract rules from the WHERE clause."""
    where = statement.args.get("where")
    if where is None:
        errors.append("REJECT mode detected but WHERE clause is missing.")
        return [], "and", "rule_result"

    root = _walk_condition(where.this, warnings, write_dialect)
    if root is None:
        errors.append("Could not parse WHERE clause conditions.")
        return [], "and", "rule_result"

    def _tag_reject(rule: dict[str, Any]) -> dict[str, Any]:
        rule["failAction"] = "reject"
        for child in rule.get("children", []):
            _tag_reject(child)
        return rule

    if root.get("type") == "group":
        return [_tag_reject(c) for c in root.get("children", [])], root.get("combinator", "and"), "rule_result"

    return [_tag_reject(root)], "and", "rule_result"


def parse_sql_to_business_rules(
    sql: str,
    dialect: str = "postgres",
) -> BusinessRuleParseResult:
    """
    Parse arbitrary SQL (any dialect) into a partial BusinessRulesConfig dict.

    Supports:
    - FLAG mode:   SELECT *, CASE WHEN <cond> THEN 'pass' ELSE 'fail' END AS col FROM t
    - REJECT mode: SELECT * FROM t WHERE <conditions>

    Returns a BusinessRuleParseResult with status ("ok" | "partial" | "unparseable"),
    the extracted config, parsed_count, warnings, and errors.
    """
    sql = sql.strip()
    if not sql:
        return BusinessRuleParseResult(
            status="unparseable", config={}, parsed_count=0,
            errors=["Empty SQL — nothing to parse."],
        )

    warnings: list[str] = []
    errors: list[str] = []

    # Use snowflake as the read dialect for best Snowflake SQL compatibility.
    # Fall back to the provided dialect if snowflake parse fails.
    read_dialect = "snowflake"
    try:
        statement = sqlglot.parse_one(sql, read=read_dialect)
    except Exception:
        try:
            statement = sqlglot.parse_one(sql, read=dialect)
            read_dialect = dialect
        except Exception as exc:
            return BusinessRuleParseResult(
                status="unparseable", config={}, parsed_count=0,
                errors=[f"SQL syntax error: {exc}"],
            )

    if not isinstance(statement, exp.Select):
        return BusinessRuleParseResult(
            status="unparseable", config={}, parsed_count=0,
            errors=["Only SELECT statements are supported for Visual sync."],
        )

    # Always write rawSql in snowflake dialect since that's the execution target
    write_dialect = "snowflake"

    has_case = _has_case_pass_fail(statement)
    fail_action = "flag" if has_case else "reject"

    if has_case:
        rules, output_column = _parse_flag_mode(statement, warnings, errors, write_dialect)
        combinator = "and"
    else:
        rules, combinator, output_column = _parse_reject_mode(statement, warnings, errors, write_dialect)
        output_column = "rule_result"

    if not rules and errors:
        status: ParseStatus = "unparseable"
    elif warnings:
        status = "partial"
    else:
        status = "ok"

    return BusinessRuleParseResult(
        status=status,
        config={
            "rules": rules,
            "combinator": combinator,
            "failAction": fail_action,
            "outputColumn": output_column,
        },
        parsed_count=sum(_count_leaf_rules(r) for r in rules),
        warnings=warnings,
        errors=errors,
    )


# ── Pipeline Component ────────────────────────────────────────────────────────

@register_component("rules:business-rule")
class BusinessRuleComponent(BasePipelineComponent):
    """Business Rule — evaluates business logic conditions and applies fail actions."""

    def get_component_type(self) -> str:
        return "rules:business-rule"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "rules"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Business Rule"

    def get_description(self) -> str:
        return "Evaluate business logic rules and reject or flag rows that fail"

    def get_icon(self) -> str:
        return "business-rule"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "ruleSet",
                    "type": "array",
                    "required": True,
                    "label": "Rule Set",
                    "description": "List of business rules with field, operator, and value",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"ruleSet": [], "failAction": "reject"}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "SELECT *,\n{{rule_expressions}}\nFROM source_data\n{{where_clause}};",
        }

    # ── Config → SQL (code generation) ───────────────────────────────────────

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        """Build SQL template placeholders from a BusinessRulesConfig dict.

        Generates per-rule CASE WHEN expressions for flag mode, and a combined
        WHERE clause for reject mode. This produces SQL that round-trips cleanly
        through the parser (code → visual → code).

        Supports:
        - Frontend format: ruleSet = {rules, combinator, failAction, outputColumn, ...}
        - Legacy flat format: ruleSet = [{field, operator, value}, ...]
        """
        raw_rule_set = config.get("rule_set") or config.get("ruleSet") or config.get("ruleconfig") or {}

        if isinstance(raw_rule_set, dict):
            rules = raw_rule_set.get("rules", [])
            fail_action = raw_rule_set.get("failAction", config.get("fail_action", "flag"))
            output_column = raw_rule_set.get("outputColumn") or config.get("outputColumn") or "rule_result"
            combinator = (raw_rule_set.get("combinator") or "and").upper()
        elif isinstance(raw_rule_set, list):
            rules = raw_rule_set
            fail_action = config.get("fail_action") or config.get("failAction", "flag")
            output_column = config.get("outputColumn") or "rule_result"
            combinator = "AND"
        else:
            rules = []
            fail_action = config.get("fail_action") or config.get("failAction", "flag")
            output_column = config.get("outputColumn") or "rule_result"
            combinator = "AND"

        _empty = {
            "rule_expressions": "",
            "where_clause": "",
        }

        if not rules:
            return _empty

        # Separate rules by their fail action
        flag_rules: list[dict[str, Any]] = []
        reject_rules: list[dict[str, Any]] = []

        for rule in rules:
            rule_action = rule.get("failAction", fail_action)
            if rule_action == "reject":
                reject_rules.append(rule)
            else:
                flag_rules.append(rule)

        # Generate per-rule CASE WHEN expressions for flag rules
        case_expressions: list[str] = []
        for rule in flag_rules:
            condition = self._rule_to_condition(rule, language, combinator)
            alias = rule.get("outputColumn") or rule.get("name") or output_column
            if condition:
                case_expressions.append(
                    f"  CASE WHEN ({condition}) THEN 'pass' ELSE 'fail' END AS \"{alias}\""
                )

        # Generate WHERE clause for reject rules
        where_clause = ""
        if reject_rules:
            reject_conditions = []
            for rule in reject_rules:
                cond = self._rule_to_condition(rule, language, combinator)
                if cond:
                    reject_conditions.append(cond)
            if reject_conditions:
                where_clause = f"WHERE {f' {combinator} '.join(reject_conditions)}"

        rule_expressions = ",\n".join(case_expressions) if case_expressions else _empty["rule_expressions"]

        return {
            "rule_expressions": rule_expressions,
            "where_clause": where_clause,
        }

    def _rule_to_condition(self, rule: dict[str, Any], language: str, combinator: str = "AND") -> str:
        """Convert a single rule or group into a SQL condition string."""
        rule_type = rule.get("type", "rule")

        if rule_type == "group":
            children = rule.get("children", [])
            group_combinator = (rule.get("combinator") or "and").upper()
            child_conditions = []
            for child in children:
                cond = self._rule_to_condition(child, language, group_combinator)
                if cond:
                    child_conditions.append(cond)
            if not child_conditions:
                return ""
            return f"({f' {group_combinator} '.join(child_conditions)})"

        # If the rule has rawSql preserved (complex expression), use it directly
        raw_sql = rule.get("rawSql") or rule.get("raw_sql")
        if raw_sql:
            return raw_sql

        # Leaf rule — build simple comparison
        field_name = rule.get("field") or rule.get("column", "")
        operator = rule.get("operator", "eq")
        value = rule.get("value", "")
        if not field_name:
            return ""
        col = self.column_ref(field_name, language)
        return self._build_comparison_sql(col, operator, value)

    def _build_comparison_sql(self, col: str, operator: str, value: str) -> str:
        """Generate a SQL comparison expression with full operator support."""
        # For IN/NOT IN, wrap individual values in quotes if not numeric
        in_vals = value
        if operator in ("in", "not_in") and value:
            parts = [v.strip() for v in value.split(",") if v.strip()]
            in_vals = ", ".join(
                v if v.replace(".", "", 1).lstrip("-").isdigit() else f"'{v}'"
                for v in parts
            )

        op_map = {
            "eq": f"{col} = {self._sql_val(value)}",
            "neq": f"{col} != {self._sql_val(value)}",
            "gt": f"{col} > {self._sql_val(value)}",
            "lt": f"{col} < {self._sql_val(value)}",
            "gte": f"{col} >= {self._sql_val(value)}",
            "lte": f"{col} <= {self._sql_val(value)}",
            "contains": f"{col} LIKE '%{value}%'",
            "not_contains": f"{col} NOT LIKE '%{value}%'",
            "starts_with": f"{col} LIKE '{value}%'",
            "ends_with": f"{col} LIKE '%{value}'",
            "in": f"{col} IN ({in_vals})",
            "not_in": f"{col} NOT IN ({in_vals})",
            "is_null": f"{col} IS NULL",
            "is_not_null": f"{col} IS NOT NULL",
            "between": f"{col} BETWEEN {value}",
            "regex": f"{col} RLIKE '{value}'",
        }
        return op_map.get(operator, f"{col} = {self._sql_val(value)}")

    @staticmethod
    def _sql_val(value: str) -> str:
        """Wrap value in quotes if non-numeric, leave numbers bare."""
        if not value:
            return "''"
        if value.replace(".", "", 1).lstrip("-").isdigit():
            return value
        return f"'{value}'"

    def _flatten_rules(self, rules: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Flatten a nested rules tree into a flat list of leaf rule dicts."""
        flat: list[dict[str, Any]] = []
        for rule in rules:
            if rule.get("type", "rule") == "rule":
                flat.append(rule)
            elif rule.get("type") == "group":
                flat.extend(self._flatten_rules(rule.get("children", [])))
        return flat

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        placeholders = self.build_placeholders(config, language)
        # No rules — return empty string instead of a skeleton query
        if not placeholders.get("rule_expressions") and not placeholders.get("where_clause"):
            return ""
        return self.interpolate_template(self.get_templates()[language], placeholders)

    # ── SQL → Config (reverse parsing) ───────────────────────────────────────

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        """Parse SQL back into a BusinessRulesConfig dict using the sqlglot parser."""
        result = parse_sql_to_business_rules(code, dialect="postgres")
        if result.status == "unparseable" or not result.config:
            return {"ruleSet": [], "failAction": "reject"}
        return {
            "ruleSet": result.config,
            "failAction": result.config.get("failAction", "reject"),
        }


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False, "produces_table_ref": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute business rules. Runtime-agnostic.

        - table_ref input: generates SQL from config, creates staging table on runtime
        - parquet input: generates SQL, creates staging table via provider

        The SQL is generated by config_to_code("sql") which produces dialect-aware SQL.
        The provider handles execution and staging.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import logging
        import time

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        if not context.input_artifacts:
            return ComponentResult.failed("Business Rule requires input artifacts")

        input_artifact = context.input_artifacts[0]
        is_table_ref = input_artifact.startswith("table_ref::")

        # Generate SQL from business rule config
        try:
            sql_code = self.config_to_code(config, "sql").strip().rstrip(";")
        except Exception as e:
            return ComponentResult.failed(f"Failed to generate business rule SQL: {e}")

        if not sql_code:
            # No rules configured — pass through
            return ComponentResult.success(
                output_artifacts=[input_artifact],
                metrics={"mode": "pass_through", "reason": "no_rules"},
            )

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Resolve source reference
        if is_table_ref:
            source_ref = input_artifact.replace("table_ref::", "")
            if not source_ref.startswith("(") and not source_ref.startswith('"'):
                source_ref = provider.quote_identifier(source_ref)
        else:
            # Parquet path — stage it first, then use the stage as source
            import os
            if not os.path.exists(input_artifact):
                return ComponentResult.failed(f"Input not found: {input_artifact}")

            stage_name = context.stage_name or f"pipeline_{context.pipeline_id[:8]}_stage"
            try:
                provider.ensure_staging_area(stage_name)
                provider.stage_file(local_path=input_artifact, stage_name=stage_name, overwrite=True)
            except Exception as e:
                return ComponentResult.failed(f"Failed to stage input: {e}")

            # Load into a temp source table first
            safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
            source_staging = f"__src_{context.run_id.replace('-', '')[:8]}_{safe_node}"
            try:
                # Create temp table from staged parquet
                if not stage_name.startswith("@"):
                    stage_ref = f"@{stage_name}"
                else:
                    stage_ref = stage_name
                load_sql = (
                    f"SELECT * FROM {stage_ref} "
                    f"(FILE_FORMAT => (TYPE => 'PARQUET'))"
                )
                provider.create_staging_table(source_staging, load_sql)
                source_ref = provider.quote_identifier(source_staging)
            except Exception as e:
                return ComponentResult.failed(f"Failed to create source staging: {e}")

        # Replace source_data placeholder with actual source
        sql_code = sql_code.replace("source_data", source_ref)

        # Create staging table with business rule result
        safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
        staging_name = f"__stage_{context.run_id.replace('-', '')[:8]}_{safe_node}"

        try:
            result = provider.create_staging_table(staging_name, sql_code)
            row_count = result.get("row_count", 0)
            qualified_staging = result.get("table_name", staging_name)
        except Exception as e:
            return ComponentResult.failed(f"Business Rule execution failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[business-rule] node=%s — %d rows after rules in %dms",
            node_id[:8], row_count, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[f"table_ref::{qualified_staging}"],
            metrics={
                "row_count": row_count,
                "duration_ms": duration_ms,
                "mode": "runtime_staging",
            },
        )
