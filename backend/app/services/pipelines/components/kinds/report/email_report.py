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
                {"name": "recipients", "type": "array", "required": True, "label": "Recipients", "items_type": "string"},
                {"name": "subject", "type": "string", "required": True, "label": "Subject"},
                {"name": "body_template", "type": "string", "required": False, "default": "", "label": "Body Template"},
                {"name": "attach_results", "type": "boolean", "required": False, "default": True, "label": "Attach Results"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "recipients": [],
            "subject": "",
            "body_template": "",
            "attach_results": True,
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
