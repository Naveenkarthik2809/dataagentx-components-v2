# backend/app/services/pipelines/components/kinds/logic/fixed_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:fixed-iterator")
class FixedIteratorComponent(BasePipelineComponent):
    """Fixed Iterator — iterates over a fixed list of values."""

    def get_component_type(self) -> str:
        return "logic:fixed-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Fixed Iterator"

    def get_description(self) -> str:
        return "Iterate over a fixed list of values"

    def get_icon(self) -> str:
        return "fixed-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "valuesList",
                    "type": "textarea",
                    "label": "Values List",
                    "description": "One value per line to iterate over",
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "variableName",
                    "type": "text",
                    "label": "Variable Name",
                    "description": "Variable name for the current value",
                    "defaultValue": "current_value",
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "trimValues",
                    "type": "boolean",
                    "label": "Trim Values",
                    "description": "Trim whitespace from each value",
                    "defaultValue": True,
                    "order": 3,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "valuesList": "",
            "variableName": "current_value",
            "trimValues": True,
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Fixed Iterator: var='{{variableName}}', trimValues={{trimValues}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "valuesList": config.get("valuesList", ""),
            "variableName": config.get("variableName", "current_value"),
            "trimValues": str(config.get("trimValues", True)),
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
        var_match = re.search(r"var='([^']*)'", code)
        if var_match:
            config["variableName"] = var_match.group(1)
        trim_match = re.search(r"trimValues=(True|False)", code)
        if trim_match:
            config["trimValues"] = trim_match.group(1) == "True"
        return config
