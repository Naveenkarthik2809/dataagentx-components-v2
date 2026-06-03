# backend/app/services/pipelines/components/kinds/bridge/source_postgresql.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("source-table:postgresql")
class SourcePostgreSQLComponent(BasePipelineComponent):
    """Source table component for PostgreSQL connector."""

    def get_component_type(self) -> str:
        return "source-table:postgresql"

    def get_execution_role(self) -> str:
        return "source"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "PostgreSQL Source"

    def get_description(self) -> str:
        return "Read data from a PostgreSQL table"

    def get_icon(self) -> str:
        return "postgresql"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "authMethod",
                    "type": "select",
                    "label": "Authentication Method",
                    "description": "How to authenticate with the source database",
                    "options": [
                        {"label": "Connection String", "value": "connection-string"},
                        {"label": "Service Account", "value": "service-account"},
                        {"label": "OAuth 2.0", "value": "oauth2"},
                    ],
                    "defaultValue": "connection-string",
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "database",
                    "type": "select",
                    "label": "Database",
                    "description": "Select the source database",
                    "options": [],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "schema",
                    "type": "select",
                    "label": "Schema",
                    "description": "Select the schema within the database",
                    "options": [],
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "table",
                    "type": "text",
                    "label": "Table Name",
                    "description": "Name of the source table",
                    "validation": {"required": True, "minLength": 1, "maxLength": 128},
                    "order": 4,
                },
                {
                    "name": "columns",
                    "type": "multi-select",
                    "label": "Columns",
                    "description": "Select columns to include",
                    "options": [],
                    "order": 5,
                },
                {
                    "name": "fetchSize",
                    "type": "number",
                    "label": "Fetch Size",
                    "description": "Number of rows to fetch per batch",
                    "defaultValue": 1000,
                    "validation": {"required": False},
                    "order": 6,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "connector": "postgresql",
            "authMethod": "connection-string",
            "database": "",
            "schema": "",
            "table": "",
            "columns": [],
            "fetchSize": 1000,
        }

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
            "sql": "SELECT {{columns}} FROM {{schema}}.{{table}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        schema = config.get("schema", "")
        table = config.get("table", "")
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"
        return {
            "schema": schema,
            "table": table,
            "columns": columns_str,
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
        config: dict[str, Any] = {"connector": "postgresql"}
        if language == "sql":
            match = re.search(r"FROM\s+(\w+)\.(\w+)", code, re.IGNORECASE)
            if match:
                config["schema"] = match.group(1)
                config["table"] = match.group(2)
            col_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE)
            if col_match:
                cols_str = col_match.group(1).strip()
                if cols_str != "*":
                    config["columns"] = [c.strip() for c in cols_str.split(",")]
                else:
                    config["columns"] = []
        return config
