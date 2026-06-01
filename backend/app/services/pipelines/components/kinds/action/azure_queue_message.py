# backend/app/services/pipelines/components/kinds/action/azure_queue_message.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:azure-queue-message")
class AzureQueueMessageComponent(BasePipelineComponent):
    """Azure Queue Message — sends a message to an Azure Storage Queue."""

    def get_component_type(self) -> str:
        return "custom:azure-queue-message"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Azure Queue Message"

    def get_description(self) -> str:
        return "Send a message to an Azure Storage Queue"

    def get_icon(self) -> str:
        return "azure-queue-message"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "azure-queue-message", "label": "Action"},
                {"name": "queue_name", "type": "string", "required": True, "label": "Queue Name"},
                {"name": "message_body", "type": "string", "required": True, "label": "Message Body"},
                {"name": "connection_string", "type": "string", "required": False, "label": "Connection String"},
                {"name": "visibility_timeout", "type": "integer", "required": False, "default": 0, "label": "Visibility Timeout (seconds)"},
                {"name": "time_to_live", "type": "integer", "required": False, "default": -1, "label": "Time to Live (seconds)"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "azure-queue-message",
            "queue_name": "",
            "message_body": "",
            "connection_string": "",
            "visibility_timeout": 0,
            "time_to_live": -1,
        }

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
            "sql": "-- Azure Queue Message: Send to '{{queue_name}}'\n-- Message: {{message_body}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "queue_name": config.get("queue_name", ""),
            "message_body": config.get("message_body", ""),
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

        config: dict[str, Any] = {"action": "azure-queue-message"}
        queue_match = re.search(r"Send to '([^']*)'", code)
        if queue_match:
            config["queue_name"] = queue_match.group(1)
        msg_match = re.search(r"Message: (.+)", code)
        if msg_match:
            config["message_body"] = msg_match.group(1)
        return config
