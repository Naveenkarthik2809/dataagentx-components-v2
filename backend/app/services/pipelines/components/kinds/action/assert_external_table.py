# backend/app/services/pipelines/components/kinds/action/assert_external_table.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:assert-external-table")
class AssertExternalTableComponent(BasePipelineComponent):
    """Assert External Table — validates that an external table exists and is accessible."""

    def get_component_type(self) -> str:
        return "custom:assert-external-table"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Assert External Table"

    def get_description(self) -> str:
        return "Validate that an external table exists and is accessible"

    def get_icon(self) -> str:
        return "assert-external-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table Name", "description": "Name of the external table to assert", "validation": {"required": True}, "order": 3},
                {"name": "expectedColumnCount", "type": "number", "label": "Expected Column Count", "description": "Expected number of columns in the table", "validation": {"required": True}, "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "assert-external-table",
            "database": "",
            "schema": "",
            "table_name": "",
            "location": "",
            "file_format": "",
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
            "sql": "CREATE EXTERNAL TABLE IF NOT EXISTS {{database}}.{{schema}}.{{table_name}} WITH LOCATION = '{{location}}' FILE_FORMAT = (FORMAT_NAME = '{{file_format}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "database": config.get("database", ""),
            "schema": config.get("schema", ""),
            "table_name": config.get("table_name", ""),
            "location": config.get("location", ""),
            "file_format": config.get("file_format", ""),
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

        config: dict[str, Any] = {"action": "assert-external-table"}
        match = re.search(r"IF NOT EXISTS (\S+)\.(\S+)\.(\S+)", code)
        if match:
            config["database"] = match.group(1)
            config["schema"] = match.group(2)
            config["table_name"] = match.group(3)
        location_match = re.search(r"LOCATION\s*=\s*'([^']*)'", code)
        if location_match:
            config["location"] = location_match.group(1)
        format_match = re.search(r"FORMAT_NAME\s*=\s*'([^']*)'", code)
        if format_match:
            config["file_format"] = format_match.group(1)
        return config
