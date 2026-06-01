# backend/app/services/pipelines/components/kinds/action/cloudwatch_publish.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:cloudwatch-publish")
class CloudwatchPublishComponent(BasePipelineComponent):
    """CloudWatch Publish — publishes a custom metric to AWS CloudWatch."""

    def get_component_type(self) -> str:
        return "custom:cloudwatch-publish"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "CloudWatch Publish"

    def get_description(self) -> str:
        return "Publish a custom metric to AWS CloudWatch"

    def get_icon(self) -> str:
        return "cloudwatch-publish"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "cloudwatch-publish", "label": "Action"},
                {"name": "namespace", "type": "string", "required": True, "label": "Namespace"},
                {"name": "metric_name", "type": "string", "required": True, "label": "Metric Name"},
                {"name": "metric_value", "type": "string", "required": True, "label": "Metric Value"},
                {"name": "dimensions", "type": "object", "required": False, "default": {}, "label": "Dimensions"},
                {"name": "unit", "type": "string", "required": False, "default": "Count", "label": "Unit",
                 "options": ["Count", "Seconds", "Bytes", "Percent", "None"]},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "cloudwatch-publish",
            "namespace": "",
            "metric_name": "",
            "metric_value": "",
            "dimensions": {},
            "unit": "Count",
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
            "sql": "-- CloudWatch Publish: {{namespace}}/{{metric_name}} = {{metric_value}} ({{unit}})",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "namespace": config.get("namespace", ""),
            "metric_name": config.get("metric_name", ""),
            "metric_value": str(config.get("metric_value", "")),
            "unit": config.get("unit", "Count"),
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

        config: dict[str, Any] = {"action": "cloudwatch-publish"}
        match = re.search(r"CloudWatch Publish: ([^/]+)/(\S+)\s*=\s*(\S+)\s*\(([^)]+)\)", code)
        if match:
            config["namespace"] = match.group(1)
            config["metric_name"] = match.group(2)
            config["metric_value"] = match.group(3)
            config["unit"] = match.group(4)
        return config
