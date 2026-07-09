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
                    "name": "groupByColumns",
                    "type": "multi-select",
                    "label": "Group By Columns",
                    "description": "Columns to group by",
                    "options": [],
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "aggregateFunction",
                    "type": "select",
                    "label": "Aggregate Function",
                    "description": "Aggregation function to apply",
                    "options": [
                        {"label": "SUM", "value": "SUM"},
                        {"label": "COUNT", "value": "COUNT"},
                        {"label": "AVG", "value": "AVG"},
                        {"label": "MIN", "value": "MIN"},
                        {"label": "MAX", "value": "MAX"},
                    ],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "aggregateColumn",
                    "type": "select",
                    "label": "Aggregate Column",
                    "description": "Column to apply the aggregate function on",
                    "options": [],
                    "validation": {"required": True},
                    "order": 3,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"groupByColumns": [], "aggregateFunction": "SUM", "aggregateColumn": ""}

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
                "SELECT\n{{groupByColumnsSql}},\n  {{aggregateFunction}}({{aggregateColumn}}) AS {{aggregateColumn}}_{{aggregateFunctionLower}}\n"
                "FROM source_data\nGROUP BY {{groupByClause}};"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{pythonBody}}"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, sum, avg, count, min, max\n\n"
                "{{snowparkBody}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        group_columns = config.get("groupByColumns", [])
        aggregate_function = config.get("aggregateFunction", "SUM")
        aggregate_column = config.get("aggregateColumn", "")

        if language == "sql":
            group_cols_sql = ",\n".join(f"  {col}" for col in group_columns) if group_columns else "  1"
            group_by_clause = ", ".join(group_columns) if group_columns else "1"
            return {
                "groupByColumnsSql": group_cols_sql,
                "aggregateFunction": aggregate_function,
                "aggregateColumn": aggregate_column or "*",
                "aggregateFunctionLower": aggregate_function.lower(),
                "groupByClause": group_by_clause,
            }
        elif language == "python":
            cols_str = ", ".join(f'"{c}"' for c in group_columns)
            body = (
                f"    group_columns = [{cols_str}]\n"
                f'    return df.groupby(group_columns).agg({{"{aggregate_column}": "{aggregate_function.lower()}"}}).reset_index()'
            )
            return {"pythonBody": body}
        elif language == "snowpark":
            group_cols = ", ".join(f'col("{c}")' for c in group_columns)
            func = aggregate_function.lower()
            agg_str = f'{func}(col("{aggregate_column}")).alias("{aggregate_column}_{func}")'
            body = f"result = df.group_by({group_cols}).agg({agg_str})"
            return {"snowparkBody": body}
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
                config["groupByColumns"] = [c for c in cols if c != "1"]
            agg_match = re.search(r"(\w+)\((\w+)\)\s+AS\s+\w+", code)
            if agg_match:
                config["aggregateFunction"] = agg_match.group(1).upper()
                config["aggregateColumn"] = agg_match.group(2)
        elif language == "python":
            group_match = re.search(r"group_columns\s*=\s*\[(.+?)\]", code)
            if group_match:
                cols = [c.strip().strip('"').strip("'") for c in group_match.group(1).split(",")]
                config["groupByColumns"] = cols
        return config
