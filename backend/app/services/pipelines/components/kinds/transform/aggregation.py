# backend/app/services/pipelines/components/kinds/transform/aggregation.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:aggregation")
class AggregationComponent(BasePipelineComponent):
    """Aggregation transform — performs GROUP BY operations with aggregate functions."""

    def get_component_type(self) -> str:
        return "transform-pipeline:aggregation"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Aggregation"

    def get_description(self) -> str:
        return "Perform GROUP BY operations with aggregate functions"

    def get_icon(self) -> str:
        return "aggregation"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "group_columns",
                    "type": "array",
                    "required": True,
                    "label": "Group By Columns",
                },
                {
                    "name": "aggregations",
                    "type": "array",
                    "required": True,
                    "label": "Aggregations",
                    "items_type": "object",
                    "description": "List of {column, function} objects",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"group_columns": [], "aggregations": []}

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
                "SELECT\n{{group_columns_sql}},\n{{agg_expressions_sql}}\n"
                "FROM source_data\nGROUP BY {{group_by_clause}};"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_body}}"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, sum, avg, count, min, max\n\n"
                "{{snowpark_body}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        group_columns = config.get("group_columns", [])
        aggregations = config.get("aggregations", [])

        if language == "sql":
            group_cols_sql = ",\n".join(f"  {col}" for col in group_columns) if group_columns else "  1"
            agg_exprs = []
            for agg in aggregations:
                col = agg.get("column", "")
                func = agg.get("function", "COUNT").upper()
                agg_exprs.append(f"  {func}({col}) AS {col}_{func.lower()}")
            agg_expressions_sql = ",\n".join(agg_exprs) if agg_exprs else "  COUNT(*) AS row_count"
            group_by_clause = ", ".join(group_columns) if group_columns else "1"
            return {
                "group_columns_sql": group_cols_sql,
                "agg_expressions_sql": agg_expressions_sql,
                "group_by_clause": group_by_clause,
            }
        elif language == "python":
            cols_str = ", ".join(f'"{c}"' for c in group_columns)
            agg_dict_entries = []
            for agg in aggregations:
                col = agg.get("column", "")
                func = agg.get("function", "count").lower()
                agg_dict_entries.append(f'        "{col}": "{func}"')
            agg_dict = "{\n" + ",\n".join(agg_dict_entries) + "\n    }" if agg_dict_entries else "{}"
            body = (
                f"    group_columns = [{cols_str}]\n"
                f"    agg_config = {agg_dict}\n"
                f"    return df.groupby(group_columns).agg(agg_config).reset_index()"
            )
            return {"python_body": body}
        elif language == "snowpark":
            group_cols = ", ".join(f'col("{c}")' for c in group_columns)
            agg_exprs = []
            for agg in aggregations:
                col = agg.get("column", "")
                func = agg.get("function", "count").lower()
                agg_exprs.append(f'{func}(col("{col}")).alias("{col}_{func}")')
            agg_str = ", ".join(agg_exprs) if agg_exprs else 'count("*").alias("row_count")'
            body = f"result = df.group_by({group_cols}).agg({agg_str})"
            return {"snowpark_body": body}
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
            group_match = re.search(r"GROUP BY (.+?)(?:;|$)", code)
            if group_match:
                cols = [c.strip() for c in group_match.group(1).split(",")]
                config["group_columns"] = [c for c in cols if c != "1"]
            agg_matches = re.findall(r"(\w+)\((\w+)\)\s+AS\s+\w+", code)
            if agg_matches:
                config["aggregations"] = [
                    {"function": func.lower(), "column": col}
                    for func, col in agg_matches
                ]
        elif language == "python":
            group_match = re.search(r"group_columns\s*=\s*\[(.+?)\]", code)
            if group_match:
                cols = [c.strip().strip('"').strip("'") for c in group_match.group(1).split(",")]
                config["group_columns"] = cols
        return config
