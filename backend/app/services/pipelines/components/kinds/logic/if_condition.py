# backend/app/services/pipelines/components/kinds/logic/if_condition.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:if")
class IfConditionComponent(BasePipelineComponent):
    """IF condition — generates conditional expression using logic_condition from config."""

    def get_component_type(self) -> str:
        return "logic:if"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "If Condition"

    def get_description(self) -> str:
        return "Conditional branch — evaluates a logic condition to determine execution path"

    def get_icon(self) -> str:
        return "if-condition"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "logic_condition",
                    "type": "object",
                    "required": True,
                    "label": "Logic Condition",
                    "description": "Rule tree with combinator and rules array",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "logic_condition": {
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
            "sql": "-- IF: {{condition_expr}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        logic_condition = config.get("logic_condition", {})
        rules = logic_condition.get("rules", [])
        combinator = logic_condition.get("combinator", "AND")

        if rules:
            condition_expr = self.build_condition(rules, combinator, language)
        else:
            condition_expr = "TRUE"

        return {
            "condition_expr": condition_expr,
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

        config: dict[str, Any] = {}
        match = re.search(r"-- IF: (.+)", code)
        if match:
            condition_str = match.group(1).strip()
            config["logic_condition"] = {
                "combinator": "AND",
                "rules": [],
                "_raw_expression": condition_str,
            }
        return config
