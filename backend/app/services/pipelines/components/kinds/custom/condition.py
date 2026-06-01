# backend/app/services/pipelines/components/kinds/custom/condition.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:condition")
class ConditionComponent(BasePipelineComponent):
    """Custom condition — evaluates a conditional expression for branching logic."""

    def get_component_type(self) -> str:
        return "custom:condition"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Condition"

    def get_description(self) -> str:
        return "Evaluate a conditional expression for pipeline branching"

    def get_icon(self) -> str:
        return "condition"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "condition_expression",
                    "type": "object",
                    "required": True,
                    "label": "Condition Expression",
                    "description": "Rule tree with combinator and rules array",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "condition_expression": {
                "combinator": "AND",
                "rules": [],
            }
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=2,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- CONDITION: {{condition_expr}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        condition = config.get("condition_expression", {})
        rules = condition.get("rules", [])
        combinator = condition.get("combinator", "AND")

        if rules:
            condition_expr = self.build_condition(rules, combinator, language)
        else:
            condition_expr = "TRUE"

        return {"condition_expr": condition_expr}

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
        config: dict[str, Any] = {}
        match = re.search(r"-- CONDITION: (.+)", code)
        if match:
            condition_str = match.group(1).strip()
            config["condition_expression"] = {
                "combinator": "AND",
                "rules": [],
                "_raw_expression": condition_str,
            }
        return config
