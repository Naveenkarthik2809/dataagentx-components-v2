# backend/app/services/pipelines/components/kinds/bridge/source_synapse.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("source-table:synapse")
class SourceSynapseComponent(BasePipelineComponent):
    """Source table component for Azure Synapse Analytics connector."""

    def get_component_type(self) -> str:
        return "source-table:synapse"

    def get_execution_role(self) -> str:
        return "source"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Synapse Source"

    def get_description(self) -> str:
        return "Read data from an Azure Synapse Analytics table"

    def get_icon(self) -> str:
        return "synapse"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "connector", "type": "string", "required": True, "label": "Connector"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"connector": "synapse", "schema": "", "table": "", "columns": []}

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
        config: dict[str, Any] = {"connector": "synapse"}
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
