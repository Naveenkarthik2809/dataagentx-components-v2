# backend/app/services/pipelines/components/kinds/bridge/table_update.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("table-update")
class TableUpdateComponent(BasePipelineComponent):
    """Bridge output component — generates UPDATE statement."""

    def get_component_type(self) -> str:
        return "table-update"

    def get_execution_role(self) -> str:
        return "bridge_output"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Table Update"

    def get_description(self) -> str:
        return "Update rows in a warehouse table"

    def get_icon(self) -> str:
        return "table-update"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "set_columns", "type": "array", "required": True, "label": "Set Columns",
                 "items_type": "object"},
                {"name": "where_clause", "type": "string", "required": False, "default": "",
                 "label": "Where Clause"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "database": "",
            "schema": "",
            "table": "",
            "set_columns": [],
            "where_clause": "",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=1,
            max_outputs=0,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "UPDATE {{database}}.{{schema}}.{{table}}\nSET {{set_clause}}{{where_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")
        set_columns = config.get("set_columns", [])
        where_clause = config.get("where_clause", "")

        # Build SET clause from set_columns
        set_parts = []
        for col in set_columns:
            if isinstance(col, dict):
                col_name = col.get("column", col.get("name", ""))
                col_value = col.get("value", col.get("expression", ""))
                set_parts.append(f"{col_name} = {col_value}")
            elif isinstance(col, str):
                set_parts.append(col)

        set_clause = ", ".join(set_parts) if set_parts else ""
        where_str = f"\nWHERE {where_clause}" if where_clause else ""

        return {
            "database": database,
            "schema": schema,
            "table": table,
            "set_clause": set_clause,
            "where_clause": where_str,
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
            match = re.search(
                r"UPDATE\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE
            )
            if match:
                config["database"] = match.group(1)
                config["schema"] = match.group(2)
                config["table"] = match.group(3)

            set_match = re.search(r"SET\s+(.+?)(?:\s+WHERE|;|$)", code, re.IGNORECASE | re.DOTALL)
            if set_match:
                set_str = set_match.group(1).strip()
                set_columns = []
                for part in set_str.split(","):
                    part = part.strip()
                    if "=" in part:
                        col_name, col_value = part.split("=", 1)
                        set_columns.append({
                            "column": col_name.strip(),
                            "value": col_value.strip(),
                        })
                config["set_columns"] = set_columns

            where_match = re.search(r"WHERE\s+(.+?)(?:;|$)", code, re.IGNORECASE | re.DOTALL)
            if where_match:
                config["where_clause"] = where_match.group(1).strip()
        return config
