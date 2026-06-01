# backend/app/services/pipelines/components/kinds/action/update_state.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:update-state")
class UpdateStateComponent(BasePipelineComponent):
    """Update State — updates pipeline state variables during execution."""

    def get_component_type(self) -> str:
        return "custom:update-state"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Update State"

    def get_description(self) -> str:
        return "Update pipeline state variables during execution"

    def get_icon(self) -> str:
        return "update-state"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "update-state", "label": "Action"},
                {"name": "variable_name", "type": "string", "required": True, "default": "", "label": "Variable Name"},
                {"name": "variable_value", "type": "string", "required": False, "default": "", "label": "Variable Value"},
                {"name": "expression", "type": "string", "required": False, "default": "", "label": "Expression"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "update-state", "variable_name": "", "variable_value": "", "expression": ""}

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
            "sql": "-- Update State: {{variable_name}}\nSET {{variable_name}} = {{variable_value}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        value = config.get("variable_value", "")
        expression = config.get("expression", "")
        return {
            "variable_name": config.get("variable_name", ""),
            "variable_value": expression if expression else f"'{value}'" if isinstance(value, str) and value else str(value),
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

        config: dict[str, Any] = {"action": "update-state"}
        match = re.search(r"SET\s+(\w+)\s*=\s*(.+);", code)
        if match:
            config["variable_name"] = match.group(1)
            config["variable_value"] = match.group(2).strip("'")
        return config
