# backend/app/services/pipelines/components/kinds/logic/table_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:table-iterator")
class TableIteratorComponent(BasePipelineComponent):
    """Table Iterator — iterates over rows from a SQL query or table."""

    def get_component_type(self) -> str:
        return "logic:table-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Table Iterator"

    def get_description(self) -> str:
        return "Iterate over rows from a SQL query or table"

    def get_icon(self) -> str:
        return "table-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "sourceQuery",
                    "type": "textarea",
                    "label": "Source Query",
                    "description": "SQL query or table name to iterate over",
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "variableName",
                    "type": "text",
                    "label": "Variable Name",
                    "description": "Variable name for the current row",
                    "defaultValue": "current_row",
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "batchSize",
                    "type": "number",
                    "label": "Batch Size",
                    "description": "Number of rows to process per batch",
                    "defaultValue": 100,
                    "order": 3,
                },
                {
                    "name": "filterCondition",
                    "type": "textarea",
                    "label": "Filter Condition",
                    "description": "Optional filter to apply before iterating",
                    "order": 4,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "sourceQuery": "",
            "variableName": "current_row",
            "batchSize": 100,
            "filterCondition": "",
        }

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
            "sql": "-- Table Iterator: query='{{sourceQuery}}', var='{{variableName}}', batch={{batchSize}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "sourceQuery": config.get("sourceQuery", ""),
            "variableName": config.get("variableName", "current_row"),
            "batchSize": str(config.get("batchSize", 100)),
            "filterCondition": config.get("filterCondition", ""),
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
        query_match = re.search(r"query='([^']*)'", code)
        if query_match:
            config["sourceQuery"] = query_match.group(1)
        var_match = re.search(r"var='([^']*)'", code)
        if var_match:
            config["variableName"] = var_match.group(1)
        batch_match = re.search(r"batch=(\d+)", code)
        if batch_match:
            config["batchSize"] = int(batch_match.group(1))
        return config
