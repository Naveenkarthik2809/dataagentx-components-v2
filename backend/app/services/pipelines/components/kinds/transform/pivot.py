# backend/app/services/pipelines/components/kinds/transform/pivot.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:pivot")
class PivotComponent(BasePipelineComponent):
    """Pivot transform — rotates rows into columns based on a pivot column."""

    def get_component_type(self) -> str:
        return "transform-pipeline:pivot"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Pivot"

    def get_description(self) -> str:
        return "Rotate rows into columns based on a pivot column"

    def get_icon(self) -> str:
        return "pivot"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "groupByColumns", "type": "multi-select", "label": "Group By Columns", "description": "Columns to group by", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "pivotColumn", "type": "text", "label": "Pivot Column", "description": "Column whose values become new columns", "validation": {"required": True}, "order": 2},
                {"name": "valueColumn", "type": "text", "label": "Value Column", "description": "Column containing values to aggregate", "validation": {"required": True}, "order": 3},
                {"name": "aggregateFunction", "type": "select", "label": "Aggregate Function", "description": "Function to aggregate values", "options": [{"label": "SUM", "value": "SUM"}, {"label": "AVG", "value": "AVG"}, {"label": "COUNT", "value": "COUNT"}, {"label": "MIN", "value": "MIN"}, {"label": "MAX", "value": "MAX"}], "defaultValue": "SUM", "validation": {"required": True}, "order": 4},
                {"name": "fillNullValue", "type": "text", "label": "Fill Null Value", "description": "Value to use for null cells", "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"groupByColumns": [], "pivotColumn": "", "valueColumn": "", "aggregateFunction": "SUM", "fillNullValue": ""}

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
                "SELECT *\nFROM source_data\n"
                "PIVOT (\n"
                "  {{agg_function}}({{value_column}})\n"
                "  FOR {{pivot_column}} IN ({{pivot_values}})\n"
                ");"
            ),
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                '    return df.pivot_table(\n'
                '        values="{{value_column}}",\n'
                '        columns="{{pivot_column}}",\n'
                '        aggfunc="{{agg_function_py}}"\n'
                "    ).reset_index()"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, {{agg_function_sp}}\n\n"
                'result = df.pivot(col("{{pivot_column}}"), {{pivot_values_sp}})'
                '.agg({{agg_function_sp}}(col("{{value_column}}")))'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        pivot_column = config.get("pivot_column", "")
        value_column = config.get("value_column", "")
        agg_function = config.get("agg_function", "SUM").upper()
        pivot_values = config.get("pivot_values", [])

        if language == "sql":
            pivot_values_str = ", ".join(f"'{v}'" for v in pivot_values) if pivot_values else "'value1', 'value2'"
            return {
                "pivot_column": pivot_column,
                "value_column": value_column,
                "agg_function": agg_function,
                "pivot_values": pivot_values_str,
            }
        elif language == "python":
            agg_map = {"SUM": "sum", "AVG": "mean", "COUNT": "count", "MIN": "min", "MAX": "max"}
            return {
                "pivot_column": pivot_column,
                "value_column": value_column,
                "agg_function_py": agg_map.get(agg_function, "sum"),
            }
        elif language == "snowpark":
            agg_map = {"SUM": "sum", "AVG": "avg", "COUNT": "count", "MIN": "min", "MAX": "max"}
            pivot_values_sp = ", ".join(f'"{v}"' for v in pivot_values) if pivot_values else ""
            return {
                "pivot_column": pivot_column,
                "value_column": value_column,
                "agg_function_sp": agg_map.get(agg_function, "sum"),
                "pivot_values_sp": pivot_values_sp,
            }
        return {}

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
            # Parse PIVOT (AGG(value_col) FOR pivot_col IN (...))
            agg_match = re.search(r"(\w+)\((\w+)\)", code)
            if agg_match:
                config["agg_function"] = agg_match.group(1).upper()
                config["value_column"] = agg_match.group(2)
            for_match = re.search(r"FOR\s+(\w+)\s+IN", code, re.IGNORECASE)
            if for_match:
                config["pivot_column"] = for_match.group(1)
        elif language == "python":
            val_match = re.search(r'values="(\w+)"', code)
            if val_match:
                config["value_column"] = val_match.group(1)
            col_match = re.search(r'columns="(\w+)"', code)
            if col_match:
                config["pivot_column"] = col_match.group(1)
            agg_match = re.search(r'aggfunc="(\w+)"', code)
            if agg_match:
                agg_map = {"sum": "SUM", "mean": "AVG", "count": "COUNT", "min": "MIN", "max": "MAX"}
                config["agg_function"] = agg_map.get(agg_match.group(1), agg_match.group(1).upper())
        elif language == "snowpark":
            pivot_match = re.search(r'pivot\(col\("(\w+)"\)', code)
            if pivot_match:
                config["pivot_column"] = pivot_match.group(1)
            agg_match = re.search(r'\.agg\((\w+)\(col\("(\w+)"\)\)', code)
            if agg_match:
                agg_map = {"sum": "SUM", "avg": "AVG", "count": "COUNT", "min": "MIN", "max": "MAX"}
                config["agg_function"] = agg_map.get(agg_match.group(1), agg_match.group(1).upper())
                config["value_column"] = agg_match.group(2)
        return config
