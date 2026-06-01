# backend/app/services/pipelines/components/kinds/action/print_variables.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:print-variables")
class PrintVariablesComponent(BasePipelineComponent):
    """Print Variables — outputs pipeline variable values for debugging."""

    def get_component_type(self) -> str:
        return "custom:print-variables"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Print Variables"

    def get_description(self) -> str:
        return "Output pipeline variable values for debugging and monitoring"

    def get_icon(self) -> str:
        return "print-variables"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "print-variables", "label": "Action"},
                {"name": "variables", "type": "array", "required": True, "label": "Variables to Print",
                 "items_type": "string"},
                {"name": "prefix", "type": "string", "required": False, "default": "", "label": "Output Prefix"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "print-variables",
            "variables": [],
            "prefix": "",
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
            "sql": "SELECT {{variable_selects}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        variables = config.get("variables", [])
        prefix = config.get("prefix", "")

        if variables:
            selects = ", ".join(
                f"${{{v}}} AS \"{prefix}{v}\"" if prefix else f"${{{v}}} AS \"{v}\""
                for v in variables
            )
        else:
            selects = "'No variables specified' AS message"

        return {"variable_selects": selects}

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

        config: dict[str, Any] = {"action": "print-variables"}
        # Extract variable names from ${var} patterns
        variables = re.findall(r"\$\{(\w+)\}", code)
        if variables:
            config["variables"] = variables
        return config
