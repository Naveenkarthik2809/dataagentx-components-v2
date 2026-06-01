# backend/app/services/pipelines/components/kinds/ddl_transaction/alter_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:alter-table")
class AlterTableComponent(BasePipelineComponent):
    """DDL Alter Table — generates ALTER TABLE statements."""

    def get_component_type(self) -> str:
        return "ddl:alter-table"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Alter Table"

    def get_description(self) -> str:
        return "Generate an ALTER TABLE DDL statement"

    def get_icon(self) -> str:
        return "alter-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table Name"},
                {
                    "name": "operation",
                    "type": "string",
                    "required": True,
                    "label": "Operation",
                    "options": ["ADD COLUMN", "DROP COLUMN", "RENAME COLUMN", "ALTER COLUMN"],
                },
                {"name": "column_name", "type": "string", "required": True, "label": "Column Name"},
                {"name": "column_type", "type": "string", "required": False, "default": "", "label": "Column Type"},
                {"name": "new_name", "type": "string", "required": False, "default": "", "label": "New Name"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "alter-table",
            "schema": "",
            "table": "",
            "operation": "ADD COLUMN",
            "column_name": "",
            "column_type": "",
            "new_name": "",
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
            "sql": "ALTER TABLE {{full_table_name}} {{alter_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        schema = config.get("schema", "")
        table = config.get("table", "")
        operation = config.get("operation", "ADD COLUMN")
        column_name = config.get("column_name", "")
        column_type = config.get("column_type", "")
        new_name = config.get("new_name", "")

        full_table_name = f"{schema}.{table}" if schema else table

        if operation == "ADD COLUMN":
            alter_clause = f"ADD COLUMN {column_name} {column_type}".strip()
        elif operation == "DROP COLUMN":
            alter_clause = f"DROP COLUMN {column_name}"
        elif operation == "RENAME COLUMN":
            alter_clause = f"RENAME COLUMN {column_name} TO {new_name}"
        elif operation == "ALTER COLUMN":
            alter_clause = f"ALTER COLUMN {column_name} SET DATA TYPE {column_type}"
        else:
            alter_clause = f"{operation} {column_name}"

        return {
            "full_table_name": full_table_name,
            "alter_clause": alter_clause,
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
        config: dict[str, Any] = {"subtype": "alter-table"}
        if language == "sql":
            table_match = re.search(r"ALTER TABLE\s+(\w+)\.(\w+)", code, re.IGNORECASE)
            if table_match:
                config["schema"] = table_match.group(1)
                config["table"] = table_match.group(2)

            if re.search(r"ADD COLUMN", code, re.IGNORECASE):
                config["operation"] = "ADD COLUMN"
                col_match = re.search(r"ADD COLUMN\s+(\w+)\s+(\w+)", code, re.IGNORECASE)
                if col_match:
                    config["column_name"] = col_match.group(1)
                    config["column_type"] = col_match.group(2)
            elif re.search(r"DROP COLUMN", code, re.IGNORECASE):
                config["operation"] = "DROP COLUMN"
                col_match = re.search(r"DROP COLUMN\s+(\w+)", code, re.IGNORECASE)
                if col_match:
                    config["column_name"] = col_match.group(1)
            elif re.search(r"RENAME COLUMN", code, re.IGNORECASE):
                config["operation"] = "RENAME COLUMN"
                col_match = re.search(r"RENAME COLUMN\s+(\w+)\s+TO\s+(\w+)", code, re.IGNORECASE)
                if col_match:
                    config["column_name"] = col_match.group(1)
                    config["new_name"] = col_match.group(2)
        return config
