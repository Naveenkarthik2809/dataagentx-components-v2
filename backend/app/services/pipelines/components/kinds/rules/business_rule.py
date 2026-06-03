# backend/app/services/pipelines/components/kinds/rules/business_rule.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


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

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        # Support both frontend BusinessRulesConfig format and legacy flat ruleSet array
        # Frontend format: ruleSet = {rules: [...], combinator, failAction, outputColumn, ...}
        # Legacy format: ruleSet = [{field, operator, value}, ...]
        raw_rule_set = config.get("rule_set") or config.get("ruleSet") or config.get("ruleconfig") or {}

        # Extract rules and metadata from BusinessRulesConfig format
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

        if not rules:
            return {
                "rule_expressions": f"CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS {output_column}",
                "where_clause": "",
            }

        # Flatten rules tree into individual rule conditions
        flat_rules = self._flatten_rules(rules)

        if not flat_rules:
            return {
                "rule_expressions": f"CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS {output_column}",
                "where_clause": "",
            }

        conditions = []
        for rule in flat_rules:
            field = rule.get("field") or rule.get("column", "")
            operator = rule.get("operator", "eq")
            value = rule.get("value", "")
            if not field:
                continue
            col = self.column_ref(field, language)
            val = self.literal(value, language)
            conditions.append(self.comparison(col, operator, val, language))

        if not conditions:
            return {
                "rule_expressions": f"CASE WHEN 1=1 THEN 'pass' ELSE 'fail' END AS {output_column}",
                "where_clause": "",
            }

        # Combine all conditions into a single CASE expression named after output_column
        joined = f" {combinator} ".join(conditions)
        rule_expressions = f"CASE WHEN {joined} THEN 'pass' ELSE 'fail' END AS {output_column}"

        where_clause = f"WHERE {joined}" if fail_action == "reject" else ""

        return {
            "rule_expressions": rule_expressions,
            "where_clause": where_clause,
        }

    def _flatten_rules(self, rules: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Flatten a potentially nested rules tree into a flat list of rule dicts."""
        flat: list[dict[str, Any]] = []
        for rule in rules:
            rule_type = rule.get("type", "rule")
            if rule_type == "rule":
                flat.append(rule)
            elif rule_type == "group":
                children = rule.get("children", [])
                if children:
                    flat.extend(self._flatten_rules(children))
        return flat

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        templates = self.get_templates()
        placeholders = self.build_placeholders(config, language)
        return self.interpolate_template(templates[language], placeholders)

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        import re

        config: dict[str, Any] = {"ruleSet": [], "failAction": "reject"}
        if "WHERE" in code:
            config["failAction"] = "reject"
        elif "business_rule_" in code and "WHERE" not in code:
            config["failAction"] = "flag"

        case_matches = re.findall(r"CASE WHEN (.+?) THEN", code)
        for match in case_matches:
            config["ruleSet"].append({"_raw_expression": match.strip()})

        return config
