# backend/app/services/pipelines/components/kinds/ddl_transaction/refresh_external_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:refresh-external-table")
class RefreshExternalTableComponent(BasePipelineComponent):
    """DDL Refresh External Table — generates ALTER EXTERNAL TABLE REFRESH statements."""

    def get_component_type(self) -> str:
        return "ddl:refresh-external-table"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Refresh External Table"

    def get_description(self) -> str:
        return "Refresh metadata for an external table"

    def get_icon(self) -> str:
        return "refresh-external-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table Name"},
                {"name": "subpath", "type": "string", "required": False, "default": "", "label": "Sub-path"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "refresh-external-table",
            "schema": "",
            "table": "",
            "subpath": "",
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
            "sql": "ALTER EXTERNAL TABLE {{full_table_name}} REFRESH{{subpath_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        schema = config.get("schema", "")
        table = config.get("table", "")
        subpath = config.get("subpath", "")

        full_table_name = f"{schema}.{table}" if schema else table
        subpath_clause = f" '{subpath}'" if subpath else ""

        return {
            "full_table_name": full_table_name,
            "subpath_clause": subpath_clause,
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
        config: dict[str, Any] = {"subtype": "refresh-external-table"}
        if language == "sql":
            table_match = re.search(
                r"ALTER EXTERNAL TABLE\s+(\w+)\.(\w+)\s+REFRESH", code, re.IGNORECASE
            )
            if table_match:
                config["schema"] = table_match.group(1)
                config["table"] = table_match.group(2)

            subpath_match = re.search(r"REFRESH\s+'([^']+)'", code, re.IGNORECASE)
            if subpath_match:
                config["subpath"] = subpath_match.group(1)
        return config
