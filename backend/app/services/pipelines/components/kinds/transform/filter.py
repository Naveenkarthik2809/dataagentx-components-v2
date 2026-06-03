# backend/app/services/pipelines/components/kinds/transform/filter.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:filter")
class FilterComponent(BasePipelineComponent):
    """Filter transform — applies WHERE clause filtering to data."""

    def get_component_type(self) -> str:
        return "transform-pipeline:filter"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Filter"

    def get_description(self) -> str:
        return "Filter rows using WHERE clause conditions"

    def get_icon(self) -> str:
        return "filter"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "transformConfig",
                    "type": "transform-config",
                    "label": "Filter Configuration",
                    "description": "Configure filter conditions",
                    "order": 1,
                    "tableColumns": [
                        {"key": "column", "label": "Column", "fieldType": "column-select", "placeholder": "Select column"},
                        {"key": "operator", "label": "Operator", "fieldType": "select", "options": [
                            {"label": "Equals", "value": "eq"},
                            {"label": "Not Equals", "value": "neq"},
                            {"label": "Greater Than", "value": "gt"},
                            {"label": "Less Than", "value": "lt"},
                            {"label": ">=", "value": "gte"},
                            {"label": "<=", "value": "lte"},
                        ]},
                        {"key": "value", "label": "Value", "fieldType": "text", "placeholder": "Enter value"},
                    ],
                    "itemLabel": "Filter Condition",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"filter_column": "", "filter_operator": "eq", "filter_value": ""}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": (
                "SELECT *\nFROM source_data\nWHERE {{filter_expression}};"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    return df[{{filter_expression}}]"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, lit\n\n"
                "result = df.filter({{filter_expression}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        # Extract from new transformConfig.items table structure
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []

        # Fallback to legacy flat config
        if not items:
            col = config.get("filter_column", "")
            op = config.get("filter_operator", "eq")
            val = config.get("filter_value", "")
            if col:
                items = [{"column": col, "operator": op, "value": val}]

        # Build filter expressions from items (multiple conditions joined with AND)
        conditions = []
        for item in items:
            col = item.get("column", "")
            op = item.get("operator", "eq")
            val = item.get("value", "")
            if not col:
                continue
            col_ref = self.column_ref(col, language)
            val_ref = self.literal(val, language)
            conditions.append(self.comparison(col_ref, op, val_ref, language))

        if not conditions:
            return {"filter_expression": "1=1"}

        joiner = " AND " if language == "sql" else " & "
        return {"filter_expression": joiner.join(conditions)}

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
            where_match = re.search(r"WHERE\s+(\w+)\s*(=|!=|>|<|>=|<=)\s*'?([^';]+)'?", code)
            if where_match:
                config["filter_column"] = where_match.group(1)
                op_reverse = {"=": "eq", "!=": "neq", ">": "gt", "<": "lt", ">=": "gte", "<=": "lte"}
                config["filter_operator"] = op_reverse.get(where_match.group(2), "eq")
                config["filter_value"] = where_match.group(3).strip().strip("'")
        elif language == "python":
            match = re.search(r'df\["(\w+)"\]\s*(==|!=|>|<|>=|<=)\s*"?([^"\]]+)"?', code)
            if match:
                config["filter_column"] = match.group(1)
                op_reverse = {"==": "eq", "!=": "neq", ">": "gt", "<": "lt", ">=": "gte", "<=": "lte"}
                config["filter_operator"] = op_reverse.get(match.group(2), "eq")
                config["filter_value"] = match.group(3).strip().strip('"')
        return config
