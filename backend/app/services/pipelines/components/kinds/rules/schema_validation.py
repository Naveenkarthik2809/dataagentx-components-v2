# backend/app/services/pipelines/components/kinds/rules/schema_validation.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("rules:schema-validation")
class SchemaValidationComponent(BasePipelineComponent):
    """Schema Validation — evaluates schema conformance conditions and applies fail actions."""

    def get_component_type(self) -> str:
        return "rules:schema-validation"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "rules"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Schema Validation"

    def get_description(self) -> str:
        return "Validate data against schema rules and reject or flag rows that fail"

    def get_icon(self) -> str:
        return "schema-validation"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "ruleSet",
                    "type": "array",
                    "required": True,
                    "label": "Rule Set",
                    "description": "List of schema validation rules with field, operator, and value",
                },
                {
                    "name": "failAction",
                    "type": "string",
                    "required": True,
                    "default": "reject",
                    "label": "Fail Action",
                    "options": ["reject", "flag", "quarantine"],
                    "description": "Action to take when a rule fails",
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
        rule_set = config.get("ruleSet", [])
        fail_action = config.get("failAction", "reject")

        if not rule_set:
            return {
                "rule_expressions": "TRUE AS schema_validation_passed",
                "where_clause": "",
            }

        case_parts = []
        conditions = []
        for i, rule in enumerate(rule_set):
            field = rule.get("field", "")
            operator = rule.get("operator", "eq")
            value = rule.get("value", "")

            col = self.column_ref(field, language)
            val = self.literal(value, language)
            condition = self.comparison(col, operator, val, language)
            conditions.append(condition)

            alias = f"schema_validation_{i + 1}_passed"
            case_expr = self.case_when(condition, "'pass'", "'fail'", alias, language)
            case_parts.append(f"  {case_expr}")

        rule_expressions = ",\n".join(case_parts)

        if fail_action == "reject":
            combined = " AND ".join(conditions)
            where_clause = f"WHERE {combined}"
        else:
            where_clause = ""

        return {
            "rule_expressions": rule_expressions,
            "where_clause": where_clause,
        }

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
        elif "schema_validation_" in code and "WHERE" not in code:
            config["failAction"] = "flag"

        case_matches = re.findall(r"CASE WHEN (.+?) THEN", code)
        for match in case_matches:
            config["ruleSet"].append({"_raw_expression": match.strip()})

        return config
