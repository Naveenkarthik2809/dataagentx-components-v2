# backend/app/services/pipelines/components/kinds/action/run_orchestration.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:run-orchestration")
class RunOrchestrationComponent(BasePipelineComponent):
    """Run Orchestration — invokes a sub-orchestration pipeline."""

    def get_component_type(self) -> str:
        return "custom:run-orchestration"

    def get_execution_role(self) -> str:
        return "sub_pipeline"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Run Orchestration"

    def get_description(self) -> str:
        return "Invoke a sub-orchestration pipeline"

    def get_icon(self) -> str:
        return "run-orchestration"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "pipelineName", "type": "select", "label": "Pipeline Name", "description": "Orchestration pipeline to run", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "waitForCompletion", "type": "boolean", "label": "Wait For Completion", "description": "Wait for the pipeline to finish before continuing", "defaultValue": True, "order": 2},
                {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Maximum time to wait for completion", "defaultValue": 3600, "order": 3},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "run-orchestration", "pipelineName": "", "waitForCompletion": True, "timeout": 3600}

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
            "sql": "-- Run Orchestration: {{pipelineName}}\nCALL run_pipeline('{{pipelineName}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "pipelineName": config.get("pipelineName", ""),
            "waitForCompletion": str(config.get("waitForCompletion", True)),
            "timeout": str(config.get("timeout", 3600)),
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

        config: dict[str, Any] = {"action": "run-orchestration"}
        match = re.search(r"run_pipeline\('(.*)'\)", code)
        if match:
            config["pipelineName"] = match.group(1)
        return config
