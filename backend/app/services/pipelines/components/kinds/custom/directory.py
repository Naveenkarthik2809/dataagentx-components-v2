# backend/app/services/pipelines/components/kinds/custom/directory.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:directory")
class DirectoryComponent(BasePipelineComponent):
    """Custom directory — manages directory operations in pipeline execution."""

    def get_component_type(self) -> str:
        return "custom:directory"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Directory"

    def get_description(self) -> str:
        return "Manage directory operations within pipeline execution"

    def get_icon(self) -> str:
        return "directory"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "directory_path",
                    "type": "string",
                    "required": True,
                    "label": "Directory Path",
                },
                {
                    "name": "operation",
                    "type": "string",
                    "required": True,
                    "label": "Operation",
                    "options": ["list", "create", "delete"],
                    "default": "list",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"directory_path": "", "operation": "list"}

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
            "sql": "-- DIRECTORY {{operation}}: {{directory_path}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "directory_path": config.get("directory_path", ""),
            "operation": config.get("operation", "list"),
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
        match = re.search(r"-- DIRECTORY (\w+): (.+)", code)
        if match:
            config["operation"] = match.group(1).strip()
            config["directory_path"] = match.group(2).strip()
        return config
