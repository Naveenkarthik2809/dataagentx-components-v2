# backend/app/services/pipelines/components/kinds/ddl_transaction/create_external_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:create-external-table")
class CreateExternalTableComponent(BasePipelineComponent):
    """DDL Create External Table — generates CREATE EXTERNAL TABLE statements."""

    def get_component_type(self) -> str:
        return "ddl:create-external-table"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Create External Table"

    def get_description(self) -> str:
        return "Generate a CREATE EXTERNAL TABLE DDL statement"

    def get_icon(self) -> str:
        return "create-external-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table Name"},
                {"name": "location", "type": "string", "required": True, "label": "External Location"},
                {"name": "file_format", "type": "string", "required": True, "label": "File Format"},
                {
                    "name": "columns",
                    "type": "array",
                    "required": False,
                    "default": [],
                    "label": "Column Definitions",
                    "items_type": "object",
                },
                {"name": "auto_refresh", "type": "boolean", "required": False, "default": False, "label": "Auto Refresh"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "create-external-table",
            "schema": "",
            "table": "",
            "location": "",
            "file_format": "",
            "columns": [],
            "auto_refresh": False,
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
            "sql": "CREATE EXTERNAL TABLE {{full_table_name}}{{column_clause}}\nWITH LOCATION = '{{location}}'\nFILE_FORMAT = (FORMAT_NAME = '{{file_format}}'){{auto_refresh_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        schema = config.get("schema", "")
        table = config.get("table", "")
        location = config.get("location", "")
        file_format = config.get("file_format", "")
        columns = config.get("columns", [])
        auto_refresh = config.get("auto_refresh", False)

        full_table_name = f"{schema}.{table}" if schema else table

        if columns:
            col_lines = []
            for col in columns:
                name = col.get("name", "")
                col_type = col.get("type", "VARCHAR")
                col_lines.append(f"  {name} {col_type}")
            column_clause = " (\n" + ",\n".join(col_lines) + "\n)"
        else:
            column_clause = ""

        auto_refresh_clause = "\nAUTO_REFRESH = TRUE" if auto_refresh else ""

        return {
            "full_table_name": full_table_name,
            "column_clause": column_clause,
            "location": location,
            "file_format": file_format,
            "auto_refresh_clause": auto_refresh_clause,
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
        config: dict[str, Any] = {"subtype": "create-external-table"}
        if language == "sql":
            table_match = re.search(
                r"CREATE EXTERNAL TABLE\s+(\w+)\.(\w+)", code, re.IGNORECASE
            )
            if table_match:
                config["schema"] = table_match.group(1)
                config["table"] = table_match.group(2)

            loc_match = re.search(r"LOCATION\s*=\s*'([^']+)'", code, re.IGNORECASE)
            if loc_match:
                config["location"] = loc_match.group(1)

            fmt_match = re.search(r"FORMAT_NAME\s*=\s*'([^']+)'", code, re.IGNORECASE)
            if fmt_match:
                config["file_format"] = fmt_match.group(1)

            config["auto_refresh"] = bool(re.search(r"AUTO_REFRESH\s*=\s*TRUE", code, re.IGNORECASE))
        return config
