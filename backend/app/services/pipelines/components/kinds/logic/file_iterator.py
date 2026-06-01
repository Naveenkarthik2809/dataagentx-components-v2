# backend/app/services/pipelines/components/kinds/logic/file_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:file-iterator")
class FileIteratorComponent(BasePipelineComponent):
    """File Iterator — iterates over files matching a pattern."""

    def get_component_type(self) -> str:
        return "logic:file-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "File Iterator"

    def get_description(self) -> str:
        return "Iterate over files matching a pattern in a stage or directory"

    def get_icon(self) -> str:
        return "file-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "file_pattern", "type": "string", "required": True, "default": "*", "label": "File Pattern"},
                {"name": "stage_name", "type": "string", "required": False, "default": "", "label": "Stage Name"},
                {"name": "directory", "type": "string", "required": False, "default": "", "label": "Directory"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"file_pattern": "*", "stage_name": "", "directory": ""}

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
            "sql": "-- File Iterator: pattern='{{file_pattern}}', stage='{{stage_name}}'",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "file_pattern": config.get("file_pattern", "*"),
            "stage_name": config.get("stage_name", ""),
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
        pattern_match = re.search(r"pattern='([^']*)'", code)
        if pattern_match:
            config["file_pattern"] = pattern_match.group(1)
        stage_match = re.search(r"stage='([^']*)'", code)
        if stage_match:
            config["stage_name"] = stage_match.group(1)
        return config
