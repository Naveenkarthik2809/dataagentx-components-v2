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
    """Pull the column name from the left side of a binary/unary expression."""
    if isinstance(node, exp.Not):
        left = getattr(node.this, "this", None)
    else:
        left = getattr(node, "this", None)
    return left.name if isinstance(left, exp.Column) else None


def _walk_condition(node: exp.Expression, warnings: list[str]) -> dict[str, Any] | None:
    """Recursively convert a sqlglot expression node into a BusinessRule dict."""
    if isinstance(node, exp.And):
        children = [c for c in [
            _walk_condition(node.left, warnings),
            _walk_condition(node.right, warnings),
        ] if c is not None]
        if not children:
            return None
        if len(children) == 1:
            return children[0]
        return {"id": _gen_id(), "type": "group", "combinator": "and", "children": children}

    if isinstance(node, exp.Or):
        children = [c for c in [
            _walk_condition(node.left, warnings),
            _walk_condition(node.right, warnings),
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
    return {"id": _gen_id(), "type": "rule", "column": column, "operator": operator, "value": value}


def _count_leaf_rules(rule: dict[str, Any]) -> int:
    if rule.get("type") == "rule":
        return 1
    return sum(_count_leaf_rules(c) for c in rule.get("children", []))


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
            rule = _walk_condition(condition_node, warnings)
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
) -> tuple[list[dict], str, str]:
    """Extract rules from the WHERE clause."""
    where = statement.args.get("where")
    if where is None:
        errors.append("REJECT mode detected but WHERE clause is missing.")
        return [], "and", "rule_result"

    root = _walk_condition(where.this, warnings)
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

    try:
        statement = sqlglot.parse_one(sql, read=dialect)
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

    has_case = _has_case_pass_fail(statement)
    fail_action = "flag" if has_case else "reject"

    if has_case:
        rules, output_column = _parse_flag_mode(statement, warnings, errors)
        combinator = "and"
    else:
        rules, combinator, output_column = _parse_reject_mode(statement, warnings, errors)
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
            "sql": "SELECT *,\n  {{rule_expressions}}\nFROM source_data\n{{where_clause}};",
        }

    # ── Config → SQL (code generation) ───────────────────────────────────────

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        """Build SQL template placeholders from a BusinessRulesConfig dict.

        Supports:
        - Frontend format: ruleSet = {rules, combinator, failAction, outputColumn, ...}
        - Legacy flat format: ruleSet = [{field, operator, value}, ...]
        """
        raw_rule_set = config.get("rule_set") or config.get("ruleSet") or config.get("ruleconfig") or {}

        if isinstance(raw_rule_set, dict):
            rules = raw_rule_set.get("rules", [])
            fail_action = raw_rule_set.get("failAction", config.get("fail_action", "reject"))
            output_column = raw_rule_set.get("outputColumn") or config.get("outputColumn") or "rule_result"
            combinator = (raw_rule_set.get("combinator") or "and").upper()
        elif isinstance(raw_rule_set, list):
            rules = raw_rule_set
            fail_action = config.get("fail_action") or config.get("failAction", "reject")
            output_column = config.get("outputColumn") or "rule_result"
            combinator = "AND"
        else:
            rules = []
            fail_action = config.get("fail_action") or config.get("failAction", "reject")
            output_column = config.get("outputColumn") or "rule_result"
            combinator = "AND"

        _empty = {
            "rule_expressions": f"CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS {output_column}",
            "where_clause": "",
        }

        flat_rules = self._flatten_rules(rules)
        if not flat_rules:
            return _empty

        conditions = []
        for rule in flat_rules:
            field_name = rule.get("field") or rule.get("column", "")
            operator = rule.get("operator", "eq")
            value = rule.get("value", "")
            if not field_name:
                continue
            col = self.column_ref(field_name, language)
            val = self.literal(value, language)
            conditions.append(self.comparison(col, operator, val, language))

        if not conditions:
            return _empty

        joined = f" {combinator} ".join(conditions)
        return {
            "rule_expressions": f"CASE WHEN {joined} THEN 'pass' ELSE 'fail' END AS {output_column}",
            "where_clause": f"WHERE {joined}" if fail_action == "reject" else "",
        }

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
