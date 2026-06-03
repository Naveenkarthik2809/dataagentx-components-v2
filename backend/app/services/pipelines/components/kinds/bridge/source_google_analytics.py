# backend/app/services/pipelines/components/kinds/bridge/source_google_analytics.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("source-table:google-analytics")
class SourceGoogleAnalyticsComponent(BasePipelineComponent):
    """Source table component for Google Analytics connector."""

    def get_component_type(self) -> str:
        return "source-table:google-analytics"

    def get_execution_role(self) -> str:
        return "source"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Source Google Analytics"

    def get_description(self) -> str:
        return "Read data from a Google Analytics source"

    def get_icon(self) -> str:
        return "google-analytics"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "connector", "type": "string", "required": True, "label": "Connector"},
                {"name": "schema", "type": "string", "required": False, "default": "", "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"connector": "google-analytics", "schema": "", "table": "", "columns": []}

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
            "sql": "SELECT {{columns}} FROM {{schema_table}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        columns = config.get("columns", [])
        schema = config.get("schema", "")
        table = config.get("table", "")

        columns_str = ", ".join(columns) if columns else "*"
        schema_table = f"{schema}.{table}" if schema else table

        return {
            "columns": columns_str,
            "schema_table": schema_table,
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
        config: dict[str, Any] = {"connector": "google-analytics"}
        if language == "sql":
            match = re.search(r"FROM\s+(\S+)", code, re.IGNORECASE)
            if match:
                ref = match.group(1).rstrip(";")
                if "." in ref:
                    parts = ref.split(".", 1)
                    config["schema"] = parts[0]
                    config["table"] = parts[1]
                else:
                    config["schema"] = ""
                    config["table"] = ref
            select_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE)
            if select_match:
                cols_str = select_match.group(1).strip()
                if cols_str != "*":
                    config["columns"] = [c.strip() for c in cols_str.split(",")]
                else:
                    config["columns"] = []
        return config
