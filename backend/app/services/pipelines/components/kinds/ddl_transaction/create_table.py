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
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table Name"},
                {
                    "name": "columns",
                    "type": "array",
                    "required": True,
                    "label": "Column Definitions",
                    "items_type": "object",
                    "description": "Each column has name, type, and nullable fields",
                },
                {"name": "if_not_exists", "type": "boolean", "required": False, "default": False, "label": "IF NOT EXISTS"},
                {"name": "cluster_by", "type": "array", "required": False, "default": [], "label": "Cluster By"},
                {"name": "comment", "type": "string", "required": False, "default": "", "label": "Comment"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "create-table",
            "schema": "",
            "table": "",
            "columns": [],
            "if_not_exists": False,
            "cluster_by": [],
            "comment": "",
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
        schema = config.get("schema", "")
        table = config.get("table", "")
        columns = config.get("columns", [])
        if_not_exists = config.get("if_not_exists", False)
        cluster_by = config.get("cluster_by", [])
        comment = config.get("comment", "")

        full_table_name = f"{schema}.{table}" if schema else table

        col_lines = []
        for col in columns:
            name = col.get("name", "")
            col_type = col.get("type", "VARCHAR")
            nullable = col.get("nullable", True)
            null_clause = "" if nullable else " NOT NULL"
            col_lines.append(f"  {name} {col_type}{null_clause}")
        column_defs = ",\n".join(col_lines) if col_lines else "  -- no columns defined"

        ine_clause = "IF NOT EXISTS " if if_not_exists else ""
        cluster_clause = f"\nCLUSTER BY ({', '.join(cluster_by)})" if cluster_by else ""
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
                r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\.(\w+)", code, re.IGNORECASE
            )
            if table_match:
                config["schema"] = table_match.group(1)
                config["table"] = table_match.group(2)
            else:
                simple_match = re.search(
                    r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)", code, re.IGNORECASE
                )
                if simple_match:
                    config["table"] = simple_match.group(1)

            config["if_not_exists"] = bool(re.search(r"IF NOT EXISTS", code, re.IGNORECASE))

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
