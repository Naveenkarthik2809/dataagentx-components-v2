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
                {
                    "name": "database",
                    "type": "select",
                    "label": "Database",
                    "options": [
                        {"label": "SNOWFLAKE", "value": "SNOWFLAKE"},
                        {"label": "ANALYTICS_DB", "value": "ANALYTICS_DB"},
                        {"label": "RAW_DB", "value": "RAW_DB"},
                        {"label": "STAGING_DB", "value": "STAGING_DB"},
                    ],
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "schema",
                    "type": "select",
                    "label": "Schema",
                    "options": [
                        {"label": "[Environment Default]", "value": "environment-default"},
                        {"label": "PUBLIC", "value": "PUBLIC"},
                        {"label": "STAGING", "value": "STAGING"},
                        {"label": "RAW", "value": "RAW"},
                        {"label": "ANALYTICS", "value": "ANALYTICS"},
                        {"label": "MARTS", "value": "MARTS"},
                    ],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "tableName",
                    "type": "text",
                    "label": "Table",
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "operation",
                    "type": "select",
                    "label": "Operation",
                    "options": [
                        {"label": "Add Column", "value": "add-column"},
                        {"label": "Drop Column", "value": "drop-column"},
                        {"label": "Rename Column", "value": "rename-column"},
                        {"label": "Modify Type", "value": "modify-type"},
                        {"label": "Add Constraint", "value": "add-constraint"},
                        {"label": "Drop Constraint", "value": "drop-constraint"},
                    ],
                    "validation": {"required": True},
                    "order": 4,
                },
                {
                    "name": "columnName",
                    "type": "text",
                    "label": "Column Name",
                    "validation": {"required": True},
                    "order": 5,
                },
                {
                    "name": "columnType",
                    "type": "text",
                    "label": "Column Type",
                    "visibleWhen": {"field": "operation", "operator": "in", "value": ["add-column", "modify-type"]},
                    "order": 6,
                },
                {
                    "name": "newName",
                    "type": "text",
                    "label": "New Name",
                    "visibleWhen": {"field": "operation", "operator": "eq", "value": "rename-column"},
                    "order": 7,
                },
                {
                    "name": "constraint",
                    "type": "text",
                    "label": "Constraint",
                    "visibleWhen": {"field": "operation", "operator": "eq", "value": "add-constraint"},
                    "order": 8,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "alter-table",
            "database": "",
            "schema": "",
            "tableName": "",
            "operation": "add-column",
            "columnName": "",
            "columnType": "",
            "newName": "",
            "constraint": "",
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
            "sql": "ALTER TABLE {{fullTableName}} {{alterClause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table_name = config.get("tableName", "")
        operation = config.get("operation", "add-column")
        column_name = config.get("columnName", "")
        column_type = config.get("columnType", "")
        new_name = config.get("newName", "")
        constraint = config.get("constraint", "")

        parts = [p for p in (database, schema, table_name) if p]
        full_table_name = ".".join(parts)

        if operation == "add-column":
            alter_clause = f"ADD COLUMN {column_name} {column_type}".strip()
        elif operation == "drop-column":
            alter_clause = f"DROP COLUMN {column_name}"
        elif operation == "rename-column":
            alter_clause = f"RENAME COLUMN {column_name} TO {new_name}"
        elif operation == "modify-type":
            alter_clause = f"ALTER COLUMN {column_name} SET DATA TYPE {column_type}"
        elif operation == "add-constraint":
            alter_clause = f"ADD CONSTRAINT {constraint}"
        elif operation == "drop-constraint":
            alter_clause = f"DROP CONSTRAINT {constraint}"
        else:
            alter_clause = f"{operation} {column_name}"

        return {
            "fullTableName": full_table_name,
            "alterClause": alter_clause,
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
            table_match = re.search(r"ALTER TABLE\s+(?:(\w+)\.)?(?:(\w+)\.)?(\w+)", code, re.IGNORECASE)
            if table_match:
                groups = [g for g in table_match.groups() if g]
                if len(groups) == 3:
                    config["database"] = groups[0]
                    config["schema"] = groups[1]
                    config["tableName"] = groups[2]
                elif len(groups) == 2:
                    config["schema"] = groups[0]
                    config["tableName"] = groups[1]
                elif len(groups) == 1:
                    config["tableName"] = groups[0]

            if re.search(r"ADD COLUMN", code, re.IGNORECASE):
                config["operation"] = "add-column"
                col_match = re.search(r"ADD COLUMN\s+(\w+)\s+(\w+)", code, re.IGNORECASE)
                if col_match:
                    config["columnName"] = col_match.group(1)
                    config["columnType"] = col_match.group(2)
            elif re.search(r"DROP COLUMN", code, re.IGNORECASE):
                config["operation"] = "drop-column"
                col_match = re.search(r"DROP COLUMN\s+(\w+)", code, re.IGNORECASE)
                if col_match:
                    config["columnName"] = col_match.group(1)
            elif re.search(r"RENAME COLUMN", code, re.IGNORECASE):
                config["operation"] = "rename-column"
                col_match = re.search(r"RENAME COLUMN\s+(\w+)\s+TO\s+(\w+)", code, re.IGNORECASE)
                if col_match:
                    config["columnName"] = col_match.group(1)
                    config["newName"] = col_match.group(2)
            elif re.search(r"ALTER COLUMN.*SET DATA TYPE", code, re.IGNORECASE):
                config["operation"] = "modify-type"
                col_match = re.search(r"ALTER COLUMN\s+(\w+)\s+SET DATA TYPE\s+(\w+)", code, re.IGNORECASE)
                if col_match:
                    config["columnName"] = col_match.group(1)
                    config["columnType"] = col_match.group(2)
            elif re.search(r"ADD CONSTRAINT", code, re.IGNORECASE):
                config["operation"] = "add-constraint"
                con_match = re.search(r"ADD CONSTRAINT\s+(.+?)(?:;|$)", code, re.IGNORECASE)
                if con_match:
                    config["constraint"] = con_match.group(1).strip()
            elif re.search(r"DROP CONSTRAINT", code, re.IGNORECASE):
                config["operation"] = "drop-constraint"
                con_match = re.search(r"DROP CONSTRAINT\s+(\w+)", code, re.IGNORECASE)
                if con_match:
                    config["constraint"] = con_match.group(1)
        return config
