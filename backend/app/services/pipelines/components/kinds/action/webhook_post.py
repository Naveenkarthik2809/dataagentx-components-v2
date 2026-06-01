# backend/app/services/pipelines/components/kinds/action/webhook_post.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:webhook-post")
class WebhookPostComponent(BasePipelineComponent):
    """Webhook Post — sends an HTTP POST request to a webhook URL."""

    def get_component_type(self) -> str:
        return "custom:webhook-post"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Webhook Post"

    def get_description(self) -> str:
        return "Send an HTTP POST request to a webhook URL"

    def get_icon(self) -> str:
        return "webhook-post"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "webhook-post", "label": "Action"},
                {"name": "url", "type": "string", "required": True, "default": "", "label": "Webhook URL"},
                {"name": "payload", "type": "string", "required": False, "default": "", "label": "Payload"},
                {"name": "headers", "type": "object", "required": False, "default": {}, "label": "Headers"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "webhook-post", "url": "", "payload": "", "headers": {}}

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
            "sql": "-- Webhook POST: {{url}}\nCALL SYSTEM$HTTP_POST('{{url}}', '{{payload}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "url": config.get("url", ""),
            "payload": config.get("payload", ""),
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

        config: dict[str, Any] = {"action": "webhook-post"}
        match = re.search(r"HTTP_POST\('([^']*)',\s*'([^']*)'\)", code)
        if match:
            config["url"] = match.group(1)
            config["payload"] = match.group(2)
        return config
