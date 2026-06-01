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
                {"name": "variableNames", "type": "textarea", "label": "Variable Names", "description": "One variable name per line", "validation": {"required": True}, "order": 1},
                {"name": "outputFormat", "type": "select", "label": "Output Format", "description": "Format for the output", "options": [{"label": "Plain", "value": "plain"}, {"label": "JSON", "value": "json"}, {"label": "Table", "value": "table"}], "defaultValue": "plain", "order": 2},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "print-variables",
            "variableNames": [],
            "outputFormat": "plain",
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
            "sql": "SELECT {{variableNames}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        variable_names = config.get("variableNames", [])
        output_format = config.get("outputFormat", "plain")

        if variable_names:
            selects = ", ".join(
                f"${{{v}}} AS \"{v}\""
                for v in variable_names
            )
        else:
            selects = "'No variables specified' AS message"

        return {"variableNames": selects, "outputFormat": output_format}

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
            config["variableNames"] = variables
        return config
