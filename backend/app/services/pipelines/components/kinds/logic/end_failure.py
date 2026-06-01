# backend/app/services/pipelines/components/kinds/logic/end_failure.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:end-failure")
class EndFailureComponent(BasePipelineComponent):
    """End Failure — terminal node indicating pipeline failure."""

    def get_component_type(self) -> str:
        return "logic:end-failure"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "End Failure"

    def get_description(self) -> str:
        return "Terminal node — marks pipeline execution as failed"

    def get_icon(self) -> str:
        return "end-failure"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "error_message", "type": "string", "required": False, "default": "", "label": "Error Message"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"error_message": ""}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=0,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Pipeline End: FAILURE",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {}

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        return "-- Pipeline End: FAILURE"

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        return {}
