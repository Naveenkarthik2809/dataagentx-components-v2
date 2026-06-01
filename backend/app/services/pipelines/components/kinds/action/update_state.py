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
                {"name": "variableName", "type": "text", "label": "Variable Name", "description": "Name of the state variable to update", "validation": {"required": True}, "order": 1},
                {"name": "newValueExpression", "type": "textarea", "label": "New Value Expression", "description": "Expression for the new value", "validation": {"required": True}, "order": 2},
                {"name": "valueType", "type": "select", "label": "Value Type", "description": "Data type of the value", "options": [{"label": "String", "value": "string"}, {"label": "Number", "value": "number"}, {"label": "Boolean", "value": "boolean"}, {"label": "Expression", "value": "expression"}], "defaultValue": "string", "validation": {"required": True}, "order": 3},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "update-state", "variableName": "", "newValueExpression": "", "valueType": "string"}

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
            "sql": "-- Update State: {{variableName}}\nSET {{variableName}} = {{newValueExpression}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        new_value = config.get("newValueExpression", "")
        value_type = config.get("valueType", "string")
        return {
            "variableName": config.get("variableName", ""),
            "newValueExpression": new_value if value_type == "expression" else f"'{new_value}'" if isinstance(new_value, str) and new_value else str(new_value),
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
            config["variableName"] = match.group(1)
            config["newValueExpression"] = match.group(2).strip("'")
        return config
