# backend/app/services/pipelines/components/kinds/action/send_email.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:send-email")
class SendEmailComponent(BasePipelineComponent):
    """Send Email — sends an email notification as a pipeline action."""

    def get_component_type(self) -> str:
        return "custom:send-email"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Send Email"

    def get_description(self) -> str:
        return "Send an email notification"

    def get_icon(self) -> str:
        return "send-email"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "send-email", "label": "Action"},
                {"name": "recipients", "type": "array", "required": True, "default": [], "label": "Recipients"},
                {"name": "subject", "type": "string", "required": False, "default": "", "label": "Subject"},
                {"name": "body", "type": "string", "required": False, "default": "", "label": "Body"},
                {"name": "cc", "type": "array", "required": False, "default": [], "label": "CC"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "send-email", "recipients": [], "subject": "", "body": "", "cc": []}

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
            "sql": "-- Send Email: {{subject}}\nCALL SYSTEM$SEND_EMAIL('{{recipients}}', '{{subject}}', '{{body}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        recipients = config.get("recipients", [])
        return {
            "recipients": ",".join(recipients) if isinstance(recipients, list) else str(recipients),
            "subject": config.get("subject", ""),
            "body": config.get("body", ""),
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

        config: dict[str, Any] = {"action": "send-email"}
        match = re.search(r"SEND_EMAIL\('([^']*)',\s*'([^']*)',\s*'([^']*)'\)", code)
        if match:
            config["recipients"] = [r.strip() for r in match.group(1).split(",") if r.strip()]
            config["subject"] = match.group(2)
            config["body"] = match.group(3)
        return config
