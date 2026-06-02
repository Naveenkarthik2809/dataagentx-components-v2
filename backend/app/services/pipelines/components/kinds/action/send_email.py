# backend/app/services/pipelines/components/kinds/action/send_email.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:send-email")
class SendEmailComponent(BasePipelineComponent):
    """Send Email — sends an email notification as a pipeline action."""

    def get_component_type(self) -> str:
        return "action:send-email"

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
                {"name": "recipients", "type": "textarea", "label": "Recipients", "description": "Email addresses, one per line", "validation": {"required": True}, "order": 1},
                {"name": "subject", "type": "text", "label": "Subject", "description": "Email subject line", "validation": {"required": True}, "order": 2},
                {"name": "body", "type": "textarea", "label": "Body", "description": "Email body content", "validation": {"required": True}, "order": 3},
                {"name": "attachment", "type": "boolean", "label": "Include Attachment", "description": "Attach pipeline output data", "defaultValue": False, "order": 4},
                {"name": "triggerCondition", "type": "select", "label": "Trigger Condition", "description": "When to send the email", "options": [{"label": "Always", "value": "always"}, {"label": "On Success", "value": "on-success"}, {"label": "On Failure", "value": "on-failure"}], "defaultValue": "always", "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "send-email", "recipients": [], "subject": "", "body": "", "attachment": False, "triggerCondition": "always"}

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
            "attachment": str(config.get("attachment", False)),
            "triggerCondition": config.get("triggerCondition", "always"),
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
