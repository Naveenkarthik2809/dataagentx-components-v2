# backend/app/services/pipelines/components/kinds/action/assert_table.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:assert-table")
class AssertTableComponent(BasePipelineComponent):
    """Assert Table — validates that a table exists with expected schema or row count."""

    def get_component_type(self) -> str:
        return "custom:assert-table"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Assert Table"

    def get_description(self) -> str:
        return "Validate that a table exists with expected schema or row count"

    def get_icon(self) -> str:
        return "assert-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table Name", "description": "Name of the table to assert", "validation": {"required": True}, "order": 3},
                {"name": "assertionType", "type": "select", "label": "Assertion Type", "description": "Type of assertion to perform", "options": [{"label": "Exists", "value": "exists"}, {"label": "Row Count", "value": "row-count"}, {"label": "Column Exists", "value": "column-exists"}], "validation": {"required": True}, "order": 4},
                {"name": "expectedValue", "type": "text", "label": "Expected Value", "description": "Expected value for the assertion", "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "assert-table",
            "database": "",
            "schema": "",
            "table_name": "",
            "assert_type": "exists",
            "expected_row_count": None,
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
            "sql": "SELECT COUNT(*) AS row_count FROM {{database}}.{{schema}}.{{table_name}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "database": config.get("database", ""),
            "schema": config.get("schema", ""),
            "table_name": config.get("table_name", ""),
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

        config: dict[str, Any] = {"action": "assert-table"}
        match = re.search(r"FROM (\S+)\.(\S+)\.(\S+)", code)
        if match:
            config["database"] = match.group(1)
            config["schema"] = match.group(2)
            config["table_name"] = match.group(3).rstrip(";")
        return config
