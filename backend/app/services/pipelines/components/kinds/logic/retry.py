# backend/app/services/pipelines/components/kinds/logic/retry.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:retry")
class RetryComponent(BasePipelineComponent):
    """Retry — retries a failed operation with configurable attempts and delay."""

    def get_component_type(self) -> str:
        return "logic:retry"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Retry"

    def get_description(self) -> str:
        return "Retry failed operations with configurable max retries and delay"

    def get_icon(self) -> str:
        return "retry"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "maxAttempts",
                    "type": "number",
                    "label": "Max Attempts",
                    "description": "Maximum number of retry attempts",
                    "defaultValue": 3,
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "delaySeconds",
                    "type": "number",
                    "label": "Delay (seconds)",
                    "description": "Delay between retries",
                    "defaultValue": 5,
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "backoffStrategy",
                    "type": "select",
                    "label": "Backoff Strategy",
                    "description": "How to increase delay between retries",
                    "options": [
                        {"label": "Fixed", "value": "fixed"},
                        {"label": "Exponential", "value": "exponential"},
                        {"label": "Linear", "value": "linear"},
                    ],
                    "defaultValue": "fixed",
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "retryCondition",
                    "type": "textarea",
                    "label": "Retry Condition",
                    "description": "Expression that determines if retry is eligible",
                    "order": 4,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "maxAttempts": 3,
            "delaySeconds": 5,
            "backoffStrategy": "fixed",
            "retryCondition": "",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=2,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Retry: maxAttempts={{maxAttempts}}, delay={{delaySeconds}}s, backoff={{backoffStrategy}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "maxAttempts": str(config.get("maxAttempts", 3)),
            "delaySeconds": str(config.get("delaySeconds", 5)),
            "backoffStrategy": config.get("backoffStrategy", "fixed"),
            "retryCondition": config.get("retryCondition", ""),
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
        attempts_match = re.search(r"maxAttempts=(\d+)", code)
        if attempts_match:
            config["maxAttempts"] = int(attempts_match.group(1))
        delay_match = re.search(r"delay=(\d+)s", code)
        if delay_match:
            config["delaySeconds"] = int(delay_match.group(1))
        backoff_match = re.search(r"backoff=(\w+)", code)
        if backoff_match:
            config["backoffStrategy"] = backoff_match.group(1)
        return config
