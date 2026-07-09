# backend/app/services/pipelines/components/kinds/custom/dynamic_input.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:dynamic-input")
class DynamicInputComponent(BasePipelineComponent):
    """Custom dynamic input — provides runtime-configurable input parameters."""

    def get_component_type(self) -> str:
        return "custom:dynamic-input"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Dynamic Input"

    def get_description(self) -> str:
        return "Provide runtime-configurable input parameters for pipeline execution"

    def get_icon(self) -> str:
        return "dynamic-input"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "input_name",
                    "type": "string",
                    "required": True,
                    "label": "Input Name",
                },
                {
                    "name": "input_type",
                    "type": "string",
                    "required": True,
                    "label": "Input Type",
                    "options": ["string", "integer", "boolean", "date"],
                    "default": "string",
                },
                {
                    "name": "default_value",
                    "type": "string",
                    "required": False,
                    "label": "Default Value",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"input_name": "", "input_type": "string", "default_value": ""}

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
            "sql": "-- DYNAMIC INPUT: {{input_name}} ({{input_type}}) DEFAULT {{default_value}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "input_name": config.get("input_name", ""),
            "input_type": config.get("input_type", "string"),
            "default_value": config.get("default_value", ""),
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
        config: dict[str, Any] = {}
        match = re.search(r"-- DYNAMIC INPUT: (\S+) \((\w+)\) DEFAULT (.*)", code)
        if match:
            config["input_name"] = match.group(1).strip()
            config["input_type"] = match.group(2).strip()
            config["default_value"] = match.group(3).strip()
        return config
