# backend/app/services/pipelines/components/kinds/action/sns_message.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:sns-message")
class SnsMessageComponent(BasePipelineComponent):
    """SNS Message — publishes a message to an AWS SNS topic."""

    def get_component_type(self) -> str:
        return "custom:sns-message"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "SNS Message"

    def get_description(self) -> str:
        return "Publish a message to an AWS SNS topic"

    def get_icon(self) -> str:
        return "sns-message"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "sns-message", "label": "Action"},
                {"name": "topic_arn", "type": "string", "required": True, "default": "", "label": "Topic ARN"},
                {"name": "message", "type": "string", "required": False, "default": "", "label": "Message"},
                {"name": "subject", "type": "string", "required": False, "default": "", "label": "Subject"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "sns-message", "topic_arn": "", "message": "", "subject": ""}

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
            "sql": "-- SNS Publish: {{topic_arn}}\nCALL SYSTEM$SEND_SNS_MESSAGE('{{topic_arn}}', '{{message}}', '{{subject}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "topic_arn": config.get("topic_arn", ""),
            "message": config.get("message", ""),
            "subject": config.get("subject", ""),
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

        config: dict[str, Any] = {"action": "sns-message"}
        match = re.search(r"SEND_SNS_MESSAGE\('([^']*)',\s*'([^']*)',\s*'([^']*)'\)", code)
        if match:
            config["topic_arn"] = match.group(1)
            config["message"] = match.group(2)
            config["subject"] = match.group(3)
        return config
