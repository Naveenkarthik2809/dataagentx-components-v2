# backend/app/services/pipelines/components/kinds/action/assert_state_variables.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:assert-state-variables")
class AssertStateVariablesComponent(BasePipelineComponent):
    """Assert State Variables — validates pipeline state variables meet expected conditions."""

    def get_component_type(self) -> str:
        return "action:assert-state-variables"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Assert State Variables"

    def get_description(self) -> str:
        return "Validate that pipeline state variables meet expected conditions"

    def get_icon(self) -> str:
        return "assert-state-variables"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "variableName", "type": "text", "label": "Variable Name", "description": "Name of the variable to assert", "validation": {"required": True}, "order": 1},
                {"name": "expectedValue", "type": "text", "label": "Expected Value", "description": "Expected value of the variable", "validation": {"required": True}, "order": 2},
                {"name": "comparisonOperator", "type": "select", "label": "Comparison Operator", "description": "How to compare the variable value", "options": [{"label": "Equals", "value": "equals"}, {"label": "Not Equals", "value": "not-equals"}, {"label": "Greater Than", "value": "greater-than"}, {"label": "Less Than", "value": "less-than"}, {"label": "Contains", "value": "contains"}], "defaultValue": "equals", "validation": {"required": True}, "order": 3},
                {"name": "failMessage", "type": "text", "label": "Fail Message", "description": "Message to display when assertion fails", "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "assert-state-variables",
            "variableName": "",
            "expectedValue": "",
            "comparisonOperator": "equals",
            "failMessage": "",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Assert State Variables\n-- ASSERT {{variableName}} {{comparisonOperator}} '{{expectedValue}}'",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "variableName": config.get("variableName", ""),
            "expectedValue": config.get("expectedValue", ""),
            "comparisonOperator": config.get("comparisonOperator", "equals"),
            "failMessage": config.get("failMessage", ""),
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

        config: dict[str, Any] = {"action": "assert-state-variables"}
        match = re.search(r"ASSERT (\S+)\s*(\S+)\s*'([^']*)'", code)
        if match:
            config["variableName"] = match.group(1)
            config["comparisonOperator"] = match.group(2)
            config["expectedValue"] = match.group(3)
        return config
