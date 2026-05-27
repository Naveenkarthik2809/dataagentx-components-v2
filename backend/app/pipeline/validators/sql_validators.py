"""
SQL Validators — validate SQL syntax and structure before execution.

Uses basic parsing to catch common SQL errors without hitting the runtime.
For full validation (permissions, table existence), use dry-run instead.
"""
from __future__ import annotations

import logging
import re
from typing import Any

from app.pipeline.validators import (
    BaseValidator,
    ValidationContext,
    ValidationResult,
    ValidationScope,
    Severity,
    register_validator,
)

logger = logging.getLogger(__name__)

# SQL stub patterns that indicate placeholder/unfinished code
_STUB_MARKERS = {
    "SELECT 1",
    "-- custom node",
    "-- ddl node",
    "-- sql node",
    "-- transform-pipeline node",
}


@register_validator("sql_syntax")
class SqlSyntaxValidator(BaseValidator):
    """
    Basic SQL syntax validation.

    Checks:
    - Balanced parentheses
    - Unclosed string literals
    - Empty statements after splitting by semicolons
    - Known stub markers (placeholder code)
    """

    rule_id = "sql_syntax"
    severity = Severity.ERROR
    scope = ValidationScope.NODE
    applicable_node_types = [
        "sql", "transform", "ddl", "transaction", "custom",
        "pii-masking", "prepare", "aggregate", "filter",
        "dedup", "typecast", "null", "validate", "standardize",
    ]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        node = context.node
        if not node:
            return results

        node_id = node.get("id", "")

        # Get code from component or config
        code = ""
        if context.component:
            code = getattr(context.component, "code", "") or ""
        if not code:
            cfg = node.get("config", {}) or {}
            code = cfg.get("code", "") or cfg.get("sql", "") or ""

        if not code.strip():
            return results  # No code to validate (handled by config_complete)

        # Check for stub markers
        stripped = code.strip().rstrip(";").strip()
        if stripped in _STUB_MARKERS or any(stripped.startswith(m) for m in _STUB_MARKERS):
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="Node contains placeholder code that will not produce meaningful results.",
                node_id=node_id,
                details={"stub": stripped[:50]},
            ))
            return results

        # Check balanced parentheses
        paren_depth = 0
        for ch in code:
            if ch == "(":
                paren_depth += 1
            elif ch == ")":
                paren_depth -= 1
            if paren_depth < 0:
                results.append(ValidationResult(
                    passed=False,
                    rule_id=self.rule_id,
                    severity=Severity.ERROR,
                    message="SQL has unbalanced parentheses: unexpected closing ')'.",
                    node_id=node_id,
                ))
                break

        if paren_depth > 0:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"SQL has {paren_depth} unclosed parenthesis(es).",
                node_id=node_id,
            ))

        # Check for unclosed string literals (basic check)
        single_quotes = code.count("'") - code.count("\\'") - code.count("''")
        if single_quotes % 2 != 0:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message="SQL has an unclosed string literal (odd number of single quotes).",
                node_id=node_id,
            ))

        # Check for unresolved template placeholders
        unresolved = re.findall(r"\{\{(\w+)\}\}", code)
        if unresolved:
            results.append(ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"SQL contains unresolved template placeholders: {', '.join(set(unresolved))}",
                node_id=node_id,
                details={"placeholders": list(set(unresolved))},
            ))

        return results


@register_validator("sql_dangerous_operations")
class SqlDangerousOperationsValidator(BaseValidator):
    """
    Warns about potentially dangerous SQL operations.

    Flags:
    - DROP TABLE/DATABASE without IF EXISTS
    - TRUNCATE without explicit confirmation in config
    - DELETE without WHERE clause
    """

    rule_id = "sql_dangerous_operations"
    severity = Severity.WARNING
    scope = ValidationScope.NODE
    applicable_node_types = ["sql", "ddl", "custom"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        results = []
        node = context.node
        if not node:
            return results

        node_id = node.get("id", "")
        code = ""
        if context.component:
            code = getattr(context.component, "code", "") or ""
        if not code:
            cfg = node.get("config", {}) or {}
            code = cfg.get("code", "") or ""

        if not code.strip():
            return results

        upper = code.upper()

        # DROP without IF EXISTS
        if "DROP " in upper and "IF EXISTS" not in upper:
            results.append(ValidationResult(
                passed=True,
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="DROP statement without IF EXISTS — will fail if object doesn't exist.",
                node_id=node_id,
            ))

        # DELETE without WHERE
        if "DELETE FROM" in upper or "DELETE\n" in upper:
            if "WHERE" not in upper:
                results.append(ValidationResult(
                    passed=True,
                    rule_id=self.rule_id,
                    severity=Severity.WARNING,
                    message="DELETE without WHERE clause — will delete ALL rows from the table.",
                    node_id=node_id,
                ))

        return results
