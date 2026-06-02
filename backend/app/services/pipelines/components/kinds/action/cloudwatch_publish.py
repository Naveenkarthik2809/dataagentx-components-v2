# backend/app/services/pipelines/components/kinds/action/cloudwatch_publish.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:cloudwatch-publish")
class CloudwatchPublishComponent(BasePipelineComponent):
    """CloudWatch Publish — publishes a custom metric to AWS CloudWatch."""

    def get_component_type(self) -> str:
        return "action:cloudwatch-publish"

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
                {"name": "namespace", "type": "text", "label": "Namespace", "description": "CloudWatch metric namespace", "validation": {"required": True}, "order": 1},
                {"name": "metricName", "type": "text", "label": "Metric Name", "description": "Name of the metric", "validation": {"required": True}, "order": 2},
                {"name": "metricValue", "type": "number", "label": "Metric Value", "description": "Value of the metric", "validation": {"required": True}, "order": 3},
                {"name": "dimensions", "type": "textarea", "label": "Dimensions", "description": "Metric dimensions in JSON format", "order": 4},
                {"name": "unit", "type": "select", "label": "Unit", "description": "Unit of the metric value", "options": [{"label": "Count", "value": "Count"}, {"label": "Seconds", "value": "Seconds"}, {"label": "Bytes", "value": "Bytes"}, {"label": "Percent", "value": "Percent"}, {"label": "None", "value": "None"}], "defaultValue": "Count", "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "cloudwatch-publish",
            "namespace": "",
            "metricName": "",
            "metricValue": "",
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
            "sql": "-- CloudWatch Publish: {{namespace}}/{{metricName}} = {{metricValue}} ({{unit}})",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "namespace": config.get("namespace", ""),
            "metricName": config.get("metricName", ""),
            "metricValue": str(config.get("metricValue", "")),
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
            config["metricName"] = match.group(2)
            config["metricValue"] = match.group(3)
            config["unit"] = match.group(4)
        return config
