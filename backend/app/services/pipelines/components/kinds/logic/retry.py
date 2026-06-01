# backend/app/services/pipelines/components/kinds/logic/retry.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:retry")
class RetryComponent(BasePipelineComponent):
    """Retry — retries a failed operation with configurable attempts and delay."""

    def get_component_type(self) -> str:
        return "logic:retry"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Retry"

    def get_description(self) -> str:
        return "Retry failed operations with configurable max retries and delay"

    def get_icon(self) -> str:
        return "retry"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "max_retries", "type": "integer", "required": True, "default": 3, "label": "Max Retries"},
                {"name": "delay_seconds", "type": "integer", "required": False, "default": 10, "label": "Delay (seconds)"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"max_retries": 3, "delay_seconds": 10}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=2,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Retry: max_retries={{max_retries}}, delay={{delay_seconds}}s",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "max_retries": str(config.get("max_retries", 3)),
            "delay_seconds": str(config.get("delay_seconds", 10)),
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
        retries_match = re.search(r"max_retries=(\d+)", code)
        if retries_match:
            config["max_retries"] = int(retries_match.group(1))
        delay_match = re.search(r"delay=(\d+)s", code)
        if delay_match:
            config["delay_seconds"] = int(delay_match.group(1))
        return config
