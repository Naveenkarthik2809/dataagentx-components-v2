# backend/app/services/pipelines/components/kinds/ddl_transaction/sql_script.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:sql-script")
class SqlScriptComponent(BasePipelineComponent):
    """DDL SQL Script — executes arbitrary SQL script statements."""

    def get_component_type(self) -> str:
        return "ddl:sql-script"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "SQL Script"

    def get_description(self) -> str:
        return "Execute an arbitrary SQL script"

    def get_icon(self) -> str:
        return "sql-script"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "sqlCode", "type": "code-editor", "label": "SQL Code", "description": "SQL script to execute", "validation": {"required": True}, "order": 3},
                {"name": "executionMode", "type": "select", "label": "Execution Mode", "options": [{"label": "Sequential", "value": "sequential"}, {"label": "Parallel", "value": "parallel"}], "defaultValue": "sequential", "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "sql-script",
            "database": "",
            "schema": "",
            "sqlCode": "",
            "executionMode": "sequential",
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
            "sql": "{{use_clause}}{{script}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        sqlCode = config.get("sqlCode", "")

        use_clause = ""
        if database and schema:
            use_clause = f"USE {database}.{schema};\n"
        elif database:
            use_clause = f"USE {database};\n"

        return {
            "use_clause": use_clause,
            "script": sqlCode,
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
        import re

        config: dict[str, Any] = {"subtype": "sql-script"}
        use_match = re.search(r"USE\s+(\w+)(?:\.(\w+))?;", code, re.IGNORECASE)
        if use_match:
            config["database"] = use_match.group(1)
            if use_match.group(2):
                config["schema"] = use_match.group(2)
            config["sqlCode"] = code[use_match.end():].strip()
        else:
            config["sqlCode"] = code.strip()
        return config
