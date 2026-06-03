# backend/app/services/pipelines/components/kinds/transform/null_handling.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:null-handling")
class NullHandlingComponent(BasePipelineComponent):
    """Null handling transform — handles null values via drop, fill, or default strategies."""

    def get_component_type(self) -> str:
        return "transform-pipeline:null-handling"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Null Handling"

    def get_description(self) -> str:
        return "Handle null values using drop, fill, or default strategies"

    def get_icon(self) -> str:
        return "null-handling"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "strategy",
                    "type": "string",
                    "required": True,
                    "label": "Strategy",
                    "options": ["drop", "fill", "default"],
                },
                {"name": "columns", "type": "multi-select", "label": "Columns", "options": [], "validation": {"required": True}, "order": 2},
                {
                    "name": "fill_value",
                    "type": "string",
                    "required": False,
                    "default": "",
                    "label": "Fill Value",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"strategy": "drop", "columns": [], "fill_value": ""}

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
                "SELECT\n{{column_expressions}}\nFROM source_data\n{{where_clause}};"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_body}}"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, coalesce, lit\n\n"
                "{{snowpark_body}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        strategy = config.get("strategy", "drop")
        columns = config.get("columns", [])
        fill_value = config.get("fill_value", "")

        if language == "sql":
            if strategy == "drop":
                col_exprs = "  *"
                where_parts = [f"{col} IS NOT NULL" for col in columns]
                where_clause = "WHERE " + " AND ".join(where_parts) if where_parts else ""
            elif strategy == "fill":
                col_exprs = ",\n".join(
                    f"  COALESCE({col}, '{fill_value}') AS {col}" for col in columns
                ) if columns else "  *"
                where_clause = ""
            else:  # default
                col_exprs = ",\n".join(
                    f"  COALESCE({col}, '{fill_value}') AS {col}" for col in columns
                ) if columns else "  *"
                where_clause = ""
            return {
                "column_expressions": col_exprs,
                "where_clause": where_clause,
            }
        elif language == "python":
            if strategy == "drop":
                cols_str = ", ".join(f'"{c}"' for c in columns)
                body = f"    columns = [{cols_str}]\n    return df.dropna(subset=columns)"
            elif strategy == "fill":
                cols_str = ", ".join(f'"{c}"' for c in columns)
                body = (
                    f"    columns = [{cols_str}]\n"
                    f'    return df.fillna({{col: "{fill_value}" for col in columns}})'
                )
            else:  # default
                cols_str = ", ".join(f'"{c}"' for c in columns)
                body = (
                    f"    columns = [{cols_str}]\n"
                    f'    return df.fillna({{col: "{fill_value}" for col in columns}})'
                )
            return {"python_body": body}
        elif language == "snowpark":
            if strategy == "drop":
                conditions = " & ".join(f'col("{c}").is_not_null()' for c in columns)
                body = f"result = df.filter({conditions})" if conditions else "result = df"
            elif strategy == "fill":
                fill_exprs = "\n".join(
                    f'result = result.with_column("{c}", coalesce(col("{c}"), lit("{fill_value}")))'
                    for c in columns
                )
                body = f"result = df\n{fill_exprs}" if fill_exprs else "result = df"
            else:  # default
                fill_exprs = "\n".join(
                    f'result = result.with_column("{c}", coalesce(col("{c}"), lit("{fill_value}")))'
                    for c in columns
                )
                body = f"result = df\n{fill_exprs}" if fill_exprs else "result = df"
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
            coalesce_matches = re.findall(r"COALESCE\((\w+),\s*'([^']*)'", code)
            if coalesce_matches:
                config["strategy"] = "fill"
                config["columns"] = [m[0] for m in coalesce_matches]
                config["fill_value"] = coalesce_matches[0][1] if coalesce_matches else ""
            elif "IS NOT NULL" in code:
                config["strategy"] = "drop"
                null_matches = re.findall(r"(\w+)\s+IS NOT NULL", code)
                config["columns"] = null_matches
        elif language == "python":
            if "dropna" in code:
                config["strategy"] = "drop"
            elif "fillna" in code:
                config["strategy"] = "fill"
            col_match = re.search(r"columns\s*=\s*\[(.+?)\]", code)
            if col_match:
                cols = [c.strip().strip('"').strip("'") for c in col_match.group(1).split(",")]
                config["columns"] = cols
        return config
