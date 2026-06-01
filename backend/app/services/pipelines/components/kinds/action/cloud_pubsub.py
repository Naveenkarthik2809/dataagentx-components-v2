# backend/app/services/pipelines/components/kinds/action/cloud_pubsub.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:cloud-pubsub")
class CloudPubsubComponent(BasePipelineComponent):
    """Cloud Pub/Sub — publishes a message to a Google Cloud Pub/Sub topic."""

    def get_component_type(self) -> str:
        return "custom:cloud-pubsub"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Cloud Pub/Sub"

    def get_description(self) -> str:
        return "Publish a message to a Google Cloud Pub/Sub topic"

    def get_icon(self) -> str:
        return "cloud-pubsub"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "projectId", "type": "text", "label": "Project ID", "description": "Google Cloud project ID", "validation": {"required": True}, "order": 1},
                {"name": "topicName", "type": "text", "label": "Topic Name", "description": "Pub/Sub topic name", "validation": {"required": True}, "order": 2},
                {"name": "messageBody", "type": "textarea", "label": "Message Body", "description": "Content of the message", "validation": {"required": True}, "order": 3},
                {"name": "attributes", "type": "textarea", "label": "Attributes", "description": "Message attributes in JSON format", "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "cloud-pubsub",
            "project_id": "",
            "topic_name": "",
            "message_body": "",
            "attributes": {},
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
            "sql": "-- Cloud Pub/Sub: Publish to '{{project_id}}/{{topic_name}}'\n-- Message: {{message_body}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "project_id": config.get("project_id", ""),
            "topic_name": config.get("topic_name", ""),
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

        config: dict[str, Any] = {"action": "cloud-pubsub"}
        topic_match = re.search(r"Publish to '([^/]+)/([^']+)'", code)
        if topic_match:
            config["project_id"] = topic_match.group(1)
            config["topic_name"] = topic_match.group(2)
        msg_match = re.search(r"Message: (.+)", code)
        if msg_match:
            config["message_body"] = msg_match.group(1)
        return config
