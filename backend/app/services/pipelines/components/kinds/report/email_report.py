# backend/app/services/pipelines/components/kinds/report/email_report.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:email-report")
class EmailReportComponent(BasePipelineComponent):
    """Email Report — sends a formatted report via email."""

    def get_component_type(self) -> str:
        return "custom:email-report"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "report"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Email Report"

    def get_description(self) -> str:
        return "Send a formatted report via email"

    def get_icon(self) -> str:
        return "email-report"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "recipients", "type": "textarea", "label": "Recipients", "description": "Email addresses, one per line", "validation": {"required": True}, "order": 1},
                {"name": "subject", "type": "text", "label": "Subject", "description": "Email subject line", "validation": {"required": True}, "order": 2},
                {"name": "bodyTemplate", "type": "textarea", "label": "Body Template", "description": "Email body template with variable placeholders", "validation": {"required": True}, "order": 3},
                {"name": "format", "type": "select", "label": "Format", "description": "Email format", "options": [{"label": "HTML", "value": "html"}, {"label": "Plain Text", "value": "plain-text"}], "defaultValue": "html", "validation": {"required": True}, "order": 4},
                {"name": "includeDataAttachment", "type": "boolean", "label": "Include Data Attachment", "description": "Attach data output to the email", "defaultValue": False, "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "recipients": "",
            "subject": "",
            "bodyTemplate": "",
            "format": "html",
            "includeDataAttachment": False,
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": (
                "-- Email Report\n"
                "-- Recipients: {{recipients}}\n"
                "-- Subject: {{subject}}\n"
                "-- Attach Results: {{attach_results}}\n"
                "CALL send_email_report('{{subject}}', '{{recipients}}', {{attach_results}});"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        recipients = config.get("recipients", [])
        return {
            "recipients": ", ".join(recipients) if recipients else "",
            "subject": config.get("subject", ""),
            "attach_results": str(config.get("attach_results", True)).lower(),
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
        if language == "sql":
            match = re.search(r"send_email_report\('([^']*)',\s*'([^']*)',\s*(\w+)\)", code)
            if match:
                config["subject"] = match.group(1)
                recipients_str = match.group(2)
                config["recipients"] = [r.strip() for r in recipients_str.split(",") if r.strip()]
                config["attach_results"] = match.group(3) == "true"
        return config
