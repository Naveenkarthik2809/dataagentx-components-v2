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
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {
                    "name": "tables",
                    "type": "array",
                    "required": True,
                    "label": "Table Names",
                    "items_type": "string",
                },
                {"name": "if_exists", "type": "boolean", "required": False, "default": True, "label": "IF EXISTS"},
                {"name": "cascade", "type": "boolean", "required": False, "default": False, "label": "CASCADE"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "delete-tables",
            "schema": "",
            "tables": [],
            "if_exists": True,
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
        schema = config.get("schema", "")
        tables = config.get("tables", [])
        if_exists = config.get("if_exists", True)
        cascade = config.get("cascade", False)

        statements = []
        for table in tables:
            full_name = f"{schema}.{table}" if schema else table
            ie_clause = "IF EXISTS " if if_exists else ""
            cascade_clause = " CASCADE" if cascade else ""
            statements.append(f"DROP TABLE {ie_clause}{full_name}{cascade_clause};")

        return {
            "drop_statements": "\n".join(statements) if statements else "-- No tables specified",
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
            tables = []
            for match in re.finditer(r"DROP TABLE\s+(?:IF EXISTS\s+)?(\S+?)(?:\s+CASCADE)?;", code, re.IGNORECASE):
                full_name = match.group(1)
                if "." in full_name:
                    parts = full_name.split(".", 1)
                    config["schema"] = parts[0]
                    tables.append(parts[1])
                else:
                    tables.append(full_name)
            config["tables"] = tables
            config["if_exists"] = bool(re.search(r"IF EXISTS", code, re.IGNORECASE))
            config["cascade"] = bool(re.search(r"CASCADE", code, re.IGNORECASE))
        return config
