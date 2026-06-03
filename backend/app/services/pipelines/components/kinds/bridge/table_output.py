# backend/app/services/pipelines/components/kinds/bridge/table_output.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("table-output")
class TableOutputComponent(BasePipelineComponent):
    """Bridge output component — generates INSERT/MERGE with write_mode."""

    def get_component_type(self) -> str:
        return "table-output"

    def get_execution_role(self) -> str:
        return "bridge_output"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Table Output"

    def get_description(self) -> str:
        return "Write data to a warehouse table"

    def get_icon(self) -> str:
        return "table-output"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "warehouse", "type": "string", "required": False, "label": "Warehouse"},
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "write_mode", "type": "string", "required": False, "default": "insert",
                 "label": "Write Mode", "options": ["insert", "merge", "truncate"]},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "warehouse": "",
            "database": "",
            "schema": "",
            "table": "",
            "write_mode": "insert",
            "columns": [],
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
            "sql": "{{statement}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")
        write_mode = config.get("write_mode", "insert")
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"

        target = f"{database}.{schema}.{table}"

        if write_mode == "merge":
            statement = (
                f"MERGE INTO {target} AS target\n"
                f"USING source_data AS source\n"
                f"ON target.id = source.id\n"
                f"WHEN MATCHED THEN UPDATE SET {columns_str}\n"
                f"WHEN NOT MATCHED THEN INSERT ({columns_str}) VALUES ({columns_str});"
            )
        elif write_mode == "truncate":
            statement = (
                f"TRUNCATE TABLE {target};\n"
                f"INSERT INTO {target} ({columns_str})\nSELECT {columns_str} FROM source_data;"
            )
        else:
            # Default: insert
            statement = (
                f"INSERT INTO {target} ({columns_str})\nSELECT {columns_str} FROM source_data;"
            )

        return {"statement": statement}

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
            # Detect write mode
            if "MERGE INTO" in code.upper():
                config["write_mode"] = "merge"
                match = re.search(r"MERGE\s+INTO\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE)
            elif "TRUNCATE" in code.upper():
                config["write_mode"] = "truncate"
                match = re.search(r"TRUNCATE\s+TABLE\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE)
            else:
                config["write_mode"] = "insert"
                match = re.search(r"INSERT\s+INTO\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE)

            if match:
                config["database"] = match.group(1)
                config["schema"] = match.group(2)
                config["table"] = match.group(3)

            col_match = re.search(r"INSERT\s+INTO\s+\S+\s*\((.+?)\)", code, re.IGNORECASE)
            if col_match:
                cols_str = col_match.group(1).strip()
                if cols_str != "*":
                    config["columns"] = [c.strip() for c in cols_str.split(",")]
                else:
                    config["columns"] = []
        return config
