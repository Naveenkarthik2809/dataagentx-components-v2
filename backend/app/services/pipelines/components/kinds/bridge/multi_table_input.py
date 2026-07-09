# backend/app/services/pipelines/components/kinds/bridge/multi_table_input.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("multi-table-input")
class MultiTableInputComponent(BasePipelineComponent):
    """Bridge input component — generates multi-table SELECT."""

    def get_component_type(self) -> str:
        return "multi-table-input"

    def get_execution_role(self) -> str:
        return "bridge_input"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Multi Table Input"

    def get_description(self) -> str:
        return "Read data from multiple warehouse tables"

    def get_icon(self) -> str:
        return "multi-table-input"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "tables", "type": "array", "required": True, "label": "Tables",
                 "items_type": "object"},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"database": "", "schema": "", "tables": [], "columns": []}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=0,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "{{select_statements}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        tables = config.get("tables", [])
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"

        statements = []
        for table_entry in tables:
            if isinstance(table_entry, dict):
                table_name = table_entry.get("table", table_entry.get("name", ""))
                table_cols = table_entry.get("columns", columns)
                cols_str = ", ".join(table_cols) if table_cols else columns_str
            else:
                table_name = str(table_entry)
                cols_str = columns_str

            statements.append(
                f"SELECT {cols_str} FROM {database}.{schema}.{table_name};"
            )

        return {
            "select_statements": "\n".join(statements) if statements else f"SELECT {columns_str} FROM {database}.{schema}.;",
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
        config: dict[str, Any] = {}
        if language == "sql":
            matches = re.findall(
                r"SELECT\s+.+?\s+FROM\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE
            )
            if matches:
                config["database"] = matches[0][0]
                config["schema"] = matches[0][1]
                config["tables"] = [{"table": m[2]} for m in matches]
            col_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE)
            if col_match:
                cols_str = col_match.group(1).strip()
                if cols_str != "*":
                    config["columns"] = [c.strip() for c in cols_str.split(",")]
                else:
                    config["columns"] = []
        return config
