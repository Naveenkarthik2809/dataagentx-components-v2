# backend/app/services/pipelines/components/kinds/custom/pipeline.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:pipeline")
class PipelineComponent(BasePipelineComponent):
    """Custom pipeline — invokes a sub-pipeline within the current pipeline."""

    def get_component_type(self) -> str:
        return "custom:pipeline"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Pipeline"

    def get_description(self) -> str:
        return "Invoke a sub-pipeline within the current pipeline execution"

    def get_icon(self) -> str:
        return "pipeline"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "pipeline_id",
                    "type": "string",
                    "required": True,
                    "label": "Pipeline ID",
                },
                {
                    "name": "pipeline_name",
                    "type": "string",
                    "required": False,
                    "label": "Pipeline Name",
                },
                {
                    "name": "wait_for_completion",
                    "type": "boolean",
                    "required": False,
                    "label": "Wait for Completion",
                    "default": True,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"pipeline_id": "", "pipeline_name": "", "wait_for_completion": True}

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
            "sql": "-- EXECUTE PIPELINE: {{pipeline_name}} ({{pipeline_id}})\n-- Wait: {{wait_for_completion}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "pipeline_id": config.get("pipeline_id", ""),
            "pipeline_name": config.get("pipeline_name", ""),
            "wait_for_completion": str(config.get("wait_for_completion", True)),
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
        match = re.search(r"-- EXECUTE PIPELINE: (.+?) \(([^)]+)\)", code)
        if match:
            config["pipeline_name"] = match.group(1).strip()
            config["pipeline_id"] = match.group(2).strip()
        wait_match = re.search(r"-- Wait: (True|False)", code)
        if wait_match:
            config["wait_for_completion"] = wait_match.group(1) == "True"
        return config
