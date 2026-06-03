# backend/app/services/pipelines/components/kinds/action/run_transformation.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:run-transformation")
class RunTransformationComponent(BasePipelineComponent):
    """Run Transformation — invokes a transformation pipeline by pipeline_id."""

    def get_component_type(self) -> str:
        return "action:run-transformation"

    def get_execution_role(self) -> str:
        return "sub_pipeline"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Run Transformation"

    def get_description(self) -> str:
        return "Invoke a transformation pipeline by pipeline ID"

    def get_icon(self) -> str:
        return "run-transformation"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "transformationPipelineId", "type": "select", "label": "Transformation Pipeline", "description": "Transformation pipeline to execute", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "waitForCompletion", "type": "boolean", "label": "Wait For Completion", "description": "Wait for the transformation to finish", "defaultValue": True, "order": 2},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "run-transformation", "transformationPipelineId": "", "waitForCompletion": True}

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
            "sql": "-- Run Transformation: {{transformationPipelineId}}\nCALL run_pipeline('{{transformationPipelineId}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "transformationPipelineId": config.get("transformationPipelineId") or config.get("transformation_pipeline_id", ""),
            "waitForCompletion": str(config.get("waitForCompletion", True)),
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

        config: dict[str, Any] = {"action": "run-transformation"}
        match = re.search(r"run_pipeline\('(.*)'\)", code)
        if match:
            config["transformationPipelineId"] = match.group(1)
        return config
