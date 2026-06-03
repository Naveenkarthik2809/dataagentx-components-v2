# backend/app/services/pipelines/components/kinds/custom/script.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:script")
class ScriptComponent(BasePipelineComponent):
    """Custom Script — executes a user-defined script in the target language."""

    def get_component_type(self) -> str:
        return "custom:script"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Script"

    def get_description(self) -> str:
        return "Execute a user-defined script"

    def get_icon(self) -> str:
        return "script"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "scriptCode", "type": "code-editor", "label": "Script Code", "description": "Write your script using the code editor (language selectable inside)", "validation": {"required": True}, "order": 1},
                {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Maximum execution time", "defaultValue": 300, "order": 2},
                {"name": "environmentVariables", "type": "key-value-list", "label": "Environment Variables", "description": "Environment variables as key-value pairs", "order": 3},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "scriptCode": "",
            "timeout": 300,
            "environmentVariables": [],
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "{{script}}",
            "python": "{{script}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "script": config.get("script", ""),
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
        return {
            "script": code.strip(),
            "language": language,
        }
