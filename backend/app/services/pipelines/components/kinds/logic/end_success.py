# backend/app/services/pipelines/components/kinds/logic/end_success.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:end-success")
class EndSuccessComponent(BasePipelineComponent):
    """End Success — terminal node indicating pipeline success."""

    def get_component_type(self) -> str:
        return "logic:end-success"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "End Success"

    def get_description(self) -> str:
        return "Terminal node — marks pipeline execution as successful"

    def get_icon(self) -> str:
        return "end-success"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "successMessage",
                    "type": "text",
                    "label": "Success Message",
                    "description": "Message to display on pipeline success",
                    "order": 1,
                },
                {
                    "name": "sendNotification",
                    "type": "boolean",
                    "label": "Send Notification",
                    "description": "Send notification on completion",
                    "defaultValue": False,
                    "order": 2,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"successMessage": "", "sendNotification": False}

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
            "sql": "-- Pipeline End: SUCCESS — {{successMessage}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "successMessage": config.get("successMessage", ""),
            "sendNotification": str(config.get("sendNotification", False)),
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
        match = re.search(r"-- Pipeline End: SUCCESS — (.*)", code)
        if match:
            config["successMessage"] = match.group(1).strip()
        return config
