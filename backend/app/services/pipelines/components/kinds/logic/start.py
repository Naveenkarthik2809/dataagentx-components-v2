# backend/app/services/pipelines/components/kinds/logic/start.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:start")
class StartComponent(BasePipelineComponent):
    """Start node — pipeline entry point marker."""

    def get_component_type(self) -> str:
        return "logic:start"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Start"

    def get_description(self) -> str:
        return "Pipeline entry point — marks the beginning of pipeline execution"

    def get_icon(self) -> str:
        return "start"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "pipelineDescription",
                    "type": "textarea",
                    "label": "Pipeline Description",
                    "description": "Description of this orchestration pipeline",
                    "order": 1,
                },
                {
                    "name": "scheduleExpression",
                    "type": "text",
                    "label": "Schedule Expression",
                    "description": "Cron expression for scheduled execution",
                    "order": 2,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"pipelineDescription": "", "scheduleExpression": ""}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=0,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Pipeline Start: {{pipelineDescription}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "pipelineDescription": config.get("pipelineDescription", ""),
            "scheduleExpression": config.get("scheduleExpression", ""),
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
        match = re.search(r"-- Pipeline Start: (.*)", code)
        if match:
            config["pipelineDescription"] = match.group(1).strip()
        return config
