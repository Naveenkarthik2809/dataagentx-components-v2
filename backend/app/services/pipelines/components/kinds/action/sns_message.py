# backend/app/services/pipelines/components/kinds/action/sns_message.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:sns-message")
class SnsMessageComponent(BasePipelineComponent):
    """SNS Message — publishes a message to an AWS SNS topic."""

    def get_component_type(self) -> str:
        return "action:sns-message"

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
                {"name": "topicArn", "type": "text", "label": "Topic ARN", "description": "ARN of the SNS topic", "validation": {"required": True}, "order": 1},
                {"name": "subject", "type": "text", "label": "Subject", "description": "Message subject", "order": 2},
                {"name": "messageBody", "type": "textarea", "label": "Message Body", "description": "Content of the message", "validation": {"required": True}, "order": 3},
                {"name": "messageAttributes", "type": "textarea", "label": "Message Attributes", "description": "Message attributes in JSON format", "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "sns-message", "topicArn": "", "messageBody": "", "subject": "", "messageAttributes": ""}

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
            "sql": "-- SNS Publish: {{topicArn}}\nCALL SYSTEM$SEND_SNS_MESSAGE('{{topicArn}}', '{{messageBody}}', '{{subject}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "topicArn": config.get("topicArn", ""),
            "messageBody": config.get("messageBody", ""),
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
            config["topicArn"] = match.group(1)
            config["messageBody"] = match.group(2)
            config["subject"] = match.group(3)
        return config
