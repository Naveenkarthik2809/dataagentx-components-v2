# backend/app/services/pipelines/components/kinds/ddl_transaction/truncate_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:truncate-table")
class TruncateTableComponent(BasePipelineComponent):
    """DDL Truncate Table — removes all rows from a table without dropping it."""

    def get_component_type(self) -> str:
        return "ddl:truncate-table"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Truncate Table"

    def get_description(self) -> str:
        return "Remove all rows from a table without dropping the table"

    def get_icon(self) -> str:
        return "truncate-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table Name", "validation": {"required": True}, "order": 3},
                {"name": "ifExists", "type": "boolean", "label": "IF EXISTS", "defaultValue": False, "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "truncate-table",
            "database": "",
            "schema": "",
            "tableName": "",
            "ifExists": False,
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
            "sql": "TRUNCATE TABLE {{if_exists}}{{full_table_name}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        tableName = config.get("tableName", "")
        ifExists = config.get("ifExists", False)

        parts = [p for p in (database, schema, tableName) if p]
        full_table_name = ".".join(parts)

        return {
            "if_exists": "IF EXISTS " if ifExists else "",
            "full_table_name": full_table_name,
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
        config: dict[str, Any] = {"subtype": "truncate-table"}
        if language == "sql":
            config["ifExists"] = bool(re.search(r"IF EXISTS", code, re.IGNORECASE))
            match = re.search(
                r"TRUNCATE TABLE\s+(?:IF EXISTS\s+)?(?:(\w+)\.)?(?:(\w+)\.)?(\w+)",
                code,
                re.IGNORECASE,
            )
            if match:
                groups = [g for g in match.groups() if g]
                if len(groups) == 3:
                    config["database"] = groups[0]
                    config["schema"] = groups[1]
                    config["tableName"] = groups[2]
                elif len(groups) == 2:
                    config["schema"] = groups[0]
                    config["tableName"] = groups[1]
                elif len(groups) == 1:
                    config["tableName"] = groups[0]
        return config
