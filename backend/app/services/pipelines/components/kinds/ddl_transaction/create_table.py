# backend/app/services/pipelines/components/kinds/ddl_transaction/create_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:create-table")
class CreateTableComponent(BasePipelineComponent):
    """DDL Create Table — generates CREATE TABLE statements."""

    def get_component_type(self) -> str:
        return "ddl:create-table"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Create Table"

    def get_description(self) -> str:
        return "Generate a CREATE TABLE DDL statement"

    def get_icon(self) -> str:
        return "create-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table", "validation": {"required": True, "minLength": 1, "maxLength": 128}, "order": 3},
                {"name": "tableType", "type": "select", "label": "Table Type", "options": [{"label": "Permanent", "value": "permanent"}, {"label": "Temporary", "value": "temporary"}, {"label": "Transient", "value": "transient"}], "defaultValue": "permanent", "validation": {"required": True}, "order": 4},
                {"name": "columns", "type": "column-definition-list", "label": "Columns", "validation": {"required": True}, "order": 5},
                {"name": "ddlCollation", "type": "text", "label": "Default DDL Collation", "order": 6},
                {"name": "primaryKeys", "type": "text", "label": "Primary Keys", "order": 7},
                {"name": "clusteringKeys", "type": "text", "label": "Clustering Keys", "order": 8},
                {"name": "dataRetention", "type": "number", "label": "Data Retention Time in Days", "description": "Number of days Snowflake retains historical data for Time Travel", "order": 9},
                {"name": "comment", "type": "text", "label": "Comment", "description": "Human-readable description stored as table metadata", "order": 10},
                {"name": "ifNotExists", "type": "boolean", "label": "IF NOT EXISTS", "defaultValue": True, "order": 11},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "create-table",
            "database": "",
            "schema": "",
            "tableName": "",
            "tableType": "permanent",
            "columns": [],
            "ddlCollation": "",
            "primaryKeys": "",
            "clusteringKeys": "",
            "dataRetention": None,
            "comment": "",
            "ifNotExists": True,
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
            "sql": "CREATE TABLE {{if_not_exists}}{{full_table_name}} (\n{{column_defs}}\n){{cluster_clause}}{{comment_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        tableName = config.get("tableName", "")
        columns = config.get("columns", [])
        ifNotExists = config.get("ifNotExists", True)
        clusteringKeys = config.get("clusteringKeys", "")
        comment = config.get("comment", "")

        parts = [p for p in (database, schema, tableName) if p]
        full_table_name = ".".join(parts) if parts else tableName

        col_lines = []
        for col in columns:
            name = col.get("name", "")
            col_type = col.get("type", "VARCHAR")
            nullable = col.get("nullable", True)
            null_clause = "" if nullable else " NOT NULL"
            col_lines.append(f"  {name} {col_type}{null_clause}")
        column_defs = ",\n".join(col_lines) if col_lines else "  -- no columns defined"

        ine_clause = "IF NOT EXISTS " if ifNotExists else ""
        cluster_clause = f"\nCLUSTER BY ({clusteringKeys})" if clusteringKeys else ""
        comment_clause = f"\nCOMMENT = '{comment}'" if comment else ""

        return {
            "if_not_exists": ine_clause,
            "full_table_name": full_table_name,
            "column_defs": column_defs,
            "cluster_clause": cluster_clause,
            "comment_clause": comment_clause,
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
        config: dict[str, Any] = {"subtype": "create-table"}
        if language == "sql":
            # Extract table name
            table_match = re.search(
                r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE
            )
            if table_match:
                config["database"] = table_match.group(1)
                config["schema"] = table_match.group(2)
                config["tableName"] = table_match.group(3)
            else:
                two_part = re.search(
                    r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\.(\w+)", code, re.IGNORECASE
                )
                if two_part:
                    config["schema"] = two_part.group(1)
                    config["tableName"] = two_part.group(2)
                else:
                    simple_match = re.search(
                        r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)", code, re.IGNORECASE
                    )
                    if simple_match:
                        config["tableName"] = simple_match.group(1)

            config["ifNotExists"] = bool(re.search(r"IF NOT EXISTS", code, re.IGNORECASE))

            # Extract columns
            col_block = re.search(r"\(([\s\S]+?)\)", code)
            if col_block:
                columns = []
                for line in col_block.group(1).split(","):
                    line = line.strip()
                    col_match = re.match(r"(\w+)\s+(\w+(?:\(\d+(?:,\s*\d+)?\))?)\s*(NOT NULL)?", line)
                    if col_match:
                        columns.append({
                            "name": col_match.group(1),
                            "type": col_match.group(2),
                            "nullable": col_match.group(3) is None,
                        })
                config["columns"] = columns
        return config
