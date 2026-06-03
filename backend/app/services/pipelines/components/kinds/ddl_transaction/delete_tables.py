# backend/app/services/pipelines/components/kinds/ddl_transaction/delete_tables.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:delete-tables")
class DeleteTablesComponent(BasePipelineComponent):
    """DDL Delete Tables — generates DROP TABLE statements."""

    def get_component_type(self) -> str:
        return "ddl:delete-tables"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Delete Tables"

    def get_description(self) -> str:
        return "Generate DROP TABLE DDL statements for one or more tables"

    def get_icon(self) -> str:
        return "delete-tables"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table Name", "validation": {"required": True}, "order": 3},
                {"name": "ifExists", "type": "boolean", "label": "IF EXISTS", "defaultValue": True, "order": 4},
                {"name": "cascade", "type": "boolean", "label": "CASCADE", "defaultValue": False, "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "delete-tables",
            "database": "",
            "schema": "",
            "tableName": "",
            "ifExists": True,
            "cascade": False,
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
            "sql": "{{drop_statements}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        tableName = config.get("tableName", "")
        ifExists = config.get("ifExists", True)
        cascade = config.get("cascade", False)

        parts = [p for p in (database, schema, tableName) if p]
        full_name = ".".join(parts)
        ie_clause = "IF EXISTS " if ifExists else ""
        cascade_clause = " CASCADE" if cascade else ""
        drop_statement = f"DROP TABLE {ie_clause}{full_name}{cascade_clause};"

        return {
            "drop_statements": drop_statement if tableName else "-- No table specified",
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
        config: dict[str, Any] = {"subtype": "delete-tables"}
        if language == "sql":
            match = re.search(r"DROP TABLE\s+(?:IF EXISTS\s+)?(?:(\w+)\.)?(?:(\w+)\.)?(\w+)", code, re.IGNORECASE)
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
            config["ifExists"] = bool(re.search(r"IF EXISTS", code, re.IGNORECASE))
            config["cascade"] = bool(re.search(r"CASCADE", code, re.IGNORECASE))
        return config
