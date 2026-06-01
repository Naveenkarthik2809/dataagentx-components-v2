# backend/app/services/pipelines/components/kinds/report/visualize.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:visualize")
class VisualizeComponent(BasePipelineComponent):
    """Visualize — generates data visualizations from query results."""

    def get_component_type(self) -> str:
        return "custom:visualize"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "report"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Visualize"

    def get_description(self) -> str:
        return "Generate data visualizations from query results"

    def get_icon(self) -> str:
        return "visualize"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "chart_type", "type": "string", "required": True, "label": "Chart Type",
                 "options": ["bar", "line", "pie", "scatter", "heatmap", "table"]},
                {"name": "title", "type": "string", "required": False, "default": "", "label": "Chart Title"},
                {"name": "x_axis", "type": "string", "required": False, "label": "X Axis Column"},
                {"name": "y_axis", "type": "string", "required": False, "label": "Y Axis Column"},
                {"name": "group_by", "type": "string", "required": False, "label": "Group By Column"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "chart_type": "bar",
            "title": "",
            "x_axis": "",
            "y_axis": "",
            "group_by": "",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": (
                "-- Visualize: {{chart_type}}\n"
                "-- Title: {{title}}\n"
                "SELECT {{x_axis}}, {{y_axis}}{{group_clause}}\n"
                "FROM source_data{{group_by_clause}};"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        x_axis = config.get("x_axis", "*")
        y_axis = config.get("y_axis", "*")
        group_by = config.get("group_by", "")

        group_clause = f", {group_by}" if group_by else ""
        group_by_clause = f"\nGROUP BY {x_axis}, {group_by}" if group_by else ""

        return {
            "chart_type": config.get("chart_type", "bar"),
            "title": config.get("title", ""),
            "x_axis": x_axis or "*",
            "y_axis": y_axis or "*",
            "group_clause": group_clause,
            "group_by_clause": group_by_clause,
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
        chart_match = re.search(r"Visualize:\s*(\w+)", code)
        if chart_match:
            config["chart_type"] = chart_match.group(1)
        title_match = re.search(r"Title:\s*(.+)", code)
        if title_match:
            config["title"] = title_match.group(1).strip()
        return config
