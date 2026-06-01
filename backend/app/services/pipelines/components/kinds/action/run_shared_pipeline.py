# backend/app/services/pipelines/components/kinds/action/run_shared_pipeline.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:run-shared-pipeline")
class RunSharedPipelineComponent(BasePipelineComponent):
    """Run Shared Pipeline — invokes a shared pipeline from another project."""

    def get_component_type(self) -> str:
        return "custom:run-shared-pipeline"

    def get_execution_role(self) -> str:
        return "sub_pipeline"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Run Shared Pipeline"

    def get_description(self) -> str:
        return "Invoke a shared pipeline from another project"

    def get_icon(self) -> str:
        return "run-shared-pipeline"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "run-shared-pipeline", "label": "Action"},
                {"name": "pipeline_id", "type": "string", "required": True, "default": "", "label": "Pipeline ID"},
                {"name": "pipeline_name", "type": "string", "required": False, "default": "", "label": "Pipeline Name"},
                {"name": "project_id", "type": "string", "required": False, "default": "", "label": "Project ID"},
                {"name": "wait_for_completion", "type": "boolean", "required": False, "default": True, "label": "Wait for Completion"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "run-shared-pipeline", "pipeline_id": "", "pipeline_name": "", "project_id": "", "wait_for_completion": True}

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
            "sql": "-- Run Shared Pipeline: {{pipeline_name}}\nCALL run_pipeline('{{pipeline_id}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "pipeline_id": config.get("pipeline_id", ""),
            "pipeline_name": config.get("pipeline_name", ""),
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

        config: dict[str, Any] = {"action": "run-shared-pipeline"}
        match = re.search(r"run_pipeline\('(.*)'\)", code)
        if match:
            config["pipeline_id"] = match.group(1)
        return config
