# backend/app/services/pipelines/components/kinds/action/sqs_message.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:sqs-message")
class SqsMessageComponent(BasePipelineComponent):
    """SQS Message — sends a message to an AWS SQS queue."""

    def get_component_type(self) -> str:
        return "custom:sqs-message"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "SQS Message"

    def get_description(self) -> str:
        return "Send a message to an AWS SQS queue"

    def get_icon(self) -> str:
        return "sqs-message"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "queueUrl", "type": "text", "label": "Queue URL", "description": "URL of the SQS queue", "validation": {"required": True}, "order": 1},
                {"name": "messageBody", "type": "textarea", "label": "Message Body", "description": "Content of the message", "validation": {"required": True}, "order": 2},
                {"name": "delaySeconds", "type": "number", "label": "Delay (seconds)", "description": "Delay before message becomes visible", "defaultValue": 0, "order": 3},
                {"name": "messageGroupId", "type": "text", "label": "Message Group ID", "description": "Group ID for FIFO queues", "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "sqs-message", "queueUrl": "", "messageBody": "", "delaySeconds": 0, "messageGroupId": ""}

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
            "sql": "-- SQS Send: {{queueUrl}}\nCALL SYSTEM$SEND_SQS_MESSAGE('{{queueUrl}}', '{{messageBody}}', {{delaySeconds}});",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "queueUrl": config.get("queueUrl", ""),
            "messageBody": config.get("messageBody", ""),
            "delaySeconds": str(config.get("delaySeconds", 0)),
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

        config: dict[str, Any] = {"action": "sqs-message"}
        match = re.search(r"SEND_SQS_MESSAGE\('([^']*)',\s*'([^']*)',\s*(\d+)\)", code)
        if match:
            config["queueUrl"] = match.group(1)
            config["messageBody"] = match.group(2)
            config["delaySeconds"] = int(match.group(3))
        return config
