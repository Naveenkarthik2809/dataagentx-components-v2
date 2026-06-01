# backend/app/services/pipelines/components/kinds/logic/fixed_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:fixed-iterator")
class FixedIteratorComponent(BasePipelineComponent):
    """Fixed Iterator — iterates a fixed number of times."""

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
        return "Iterate a fixed number of times"

    def get_icon(self) -> str:
        return "fixed-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "count", "type": "integer", "required": True, "default": 1, "label": "Iteration Count"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"count": 1}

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
            "sql": "-- Fixed Iterator: count={{count}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "count": str(config.get("count", 1)),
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
        match = re.search(r"count=(\d+)", code)
        if match:
            config["count"] = int(match.group(1))
        return config
