# backend/app/services/pipelines/components/kinds/bridge/rewrite_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("rewrite-table")
class RewriteTableComponent(BasePipelineComponent):
    """Bridge output component — generates CREATE OR REPLACE TABLE AS SELECT."""

    def get_component_type(self) -> str:
        return "rewrite-table"

    def get_execution_role(self) -> str:
        return "bridge_output"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Rewrite Table"

    def get_description(self) -> str:
        return "Replace a table with the result of a SELECT query"

    def get_icon(self) -> str:
        return "rewrite-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
                {
                    "name": "order_by",
                    "type": "string",
                    "required": False,
                    "default": "",
                    "label": "Order By",
                    "description": "Optional ORDER BY clause, e.g. created_at DESC",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"database": "", "schema": "", "table": "", "columns": [], "order_by": ""}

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
            "sql": "CREATE OR REPLACE TABLE {{database}}.{{schema}}.{{table}} AS\nSELECT {{columns}} FROM source_data{{order_by_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"
        order_by = (config.get("order_by") or config.get("orderBy") or "").strip()
        order_by_clause = f"\nORDER BY {order_by}" if order_by else ""
        return {
            "database": database,
            "schema": schema,
            "table": table,
            "columns": columns_str,
            "order_by_clause": order_by_clause,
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
                r"CREATE\s+OR\s+REPLACE\s+TABLE\s+(\w+)\.(\w+)\.(\w+)",
                code, re.IGNORECASE,
            )
            if match:
                config["database"] = match.group(1)
                config["schema"] = match.group(2)
                config["table"] = match.group(3)
            col_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE)
            if col_match:
                cols_str = col_match.group(1).strip()
                if cols_str != "*":
                    config["columns"] = [c.strip() for c in cols_str.split(",")]
                else:
                    config["columns"] = []
            order_match = re.search(r"ORDER\s+BY\s+(.+?)(?:;|\s*$)", code, re.IGNORECASE)
            config["order_by"] = order_match.group(1).strip() if order_match else ""
        return config
