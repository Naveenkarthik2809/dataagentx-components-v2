# backend/app/services/pipelines/components/kinds/logic/state_table_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:state-table-iterator")
class StateTableIteratorComponent(BasePipelineComponent):
    """State Table Iterator — iterates over rows in a state table."""

    def get_component_type(self) -> str:
        return "logic:state-table-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "State Table Iterator"

    def get_description(self) -> str:
        return "Iterate over rows in a state table for stateful processing"

    def get_icon(self) -> str:
        return "state-table-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "table", "type": "string", "required": True, "default": "", "label": "State Table"},
                {"name": "database", "type": "string", "required": False, "default": "", "label": "Database"},
                {"name": "schema", "type": "string", "required": False, "default": "", "label": "Schema"},
                {"name": "filter_column", "type": "string", "required": False, "default": "", "label": "Filter Column"},
                {"name": "filter_value", "type": "string", "required": False, "default": "", "label": "Filter Value"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"table": "", "database": "", "schema": "", "filter_column": "", "filter_value": ""}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- State Table Iterator: table='{{table}}'",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "table": config.get("table", ""),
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

        config: dict[str, Any] = {}
        match = re.search(r"table='([^']*)'", code)
        if match:
            config["table"] = match.group(1)
        return config
