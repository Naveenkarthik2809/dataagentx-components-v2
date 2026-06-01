# backend/app/services/pipelines/components/kinds/logic/loop_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:loop-iterator")
class LoopIteratorComponent(BasePipelineComponent):
    """Loop Iterator — iterates with a loop condition until exit criteria is met."""

    def get_component_type(self) -> str:
        return "logic:loop-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Loop Iterator"

    def get_description(self) -> str:
        return "Iterate with a loop condition until exit criteria is met"

    def get_icon(self) -> str:
        return "loop-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "max_iterations", "type": "integer", "required": False, "default": 100, "label": "Max Iterations"},
                {"name": "exit_condition", "type": "string", "required": False, "default": "", "label": "Exit Condition"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"max_iterations": 100, "exit_condition": ""}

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
            "sql": "-- Loop Iterator: max_iterations={{max_iterations}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "max_iterations": str(config.get("max_iterations", 100)),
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
        match = re.search(r"max_iterations=(\d+)", code)
        if match:
            config["max_iterations"] = int(match.group(1))
        return config
