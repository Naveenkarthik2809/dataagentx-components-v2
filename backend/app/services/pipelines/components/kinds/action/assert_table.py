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
                {"name": "action", "type": "string", "required": True, "default": "assert-table", "label": "Action"},
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table_name", "type": "string", "required": True, "label": "Table Name"},
                {"name": "assert_type", "type": "string", "required": False, "default": "exists",
                 "options": ["exists", "row_count", "schema_match"], "label": "Assert Type"},
                {"name": "expected_row_count", "type": "integer", "required": False, "label": "Expected Row Count"},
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
