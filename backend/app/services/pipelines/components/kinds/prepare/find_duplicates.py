# backend/app/services/pipelines/components/kinds/prepare/find_duplicates.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:find-duplicates")
class FindDuplicatesComponent(BasePipelineComponent):
    """Find duplicates component — identifies duplicate rows by key columns."""

    def get_component_type(self) -> str:
        return "transform:find-duplicates"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Find Duplicates"

    def get_description(self) -> str:
        return "Identify duplicate rows based on key columns"

    def get_icon(self) -> str:
        return "find-duplicates"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "comparisonColumns",
                    "type": "multi-select",
                    "label": "Comparison Columns",
                    "description": "Columns to compare for duplicates",
                    "options": [],
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "similarityThreshold",
                    "type": "number",
                    "label": "Similarity Threshold",
                    "description": "Threshold for fuzzy matching (0-100)",
                    "defaultValue": 100,
                    "order": 2,
                },
                {
                    "name": "matchMode",
                    "type": "select",
                    "label": "Match Mode",
                    "description": "How to match duplicates",
                    "options": [
                        {"label": "Exact", "value": "exact"},
                        {"label": "Fuzzy", "value": "fuzzy"},
                    ],
                    "defaultValue": "exact",
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "outputMode",
                    "type": "select",
                    "label": "Output Mode",
                    "description": "How to output duplicates",
                    "options": [
                        {"label": "Flag", "value": "flag"},
                        {"label": "Separate", "value": "separate"},
                        {"label": "Both", "value": "both"},
                    ],
                    "defaultValue": "flag",
                    "validation": {"required": True},
                    "order": 4,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "comparisonColumns": [],
            "similarityThreshold": 100,
            "matchMode": "exact",
            "outputMode": "flag",
        }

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
                "SELECT *, COUNT(*) OVER (\n"
                "  PARTITION BY {{key_columns}}\n"
                ") AS duplicate_count\n"
                "FROM source_data\n"
                "QUALIFY duplicate_count > {{threshold}};"
            ),
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    key_columns = [{{key_columns_py}}]\n"
                "    duplicated = df.duplicated(subset=key_columns, keep={{keep_py}})\n"
                "    return df[duplicated]"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, count\n"
                "from snowflake.snowpark.window import Window\n\n"
                "w = Window.partition_by({{key_columns_snowpark}})\n"
                'result = df.with_column("duplicate_count", count(col("*")).over(w))'
                '.filter(col("duplicate_count") > {{threshold}})'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        key_cols = config.get("key_columns", [])
        include_first = config.get("include_first", True)

        if language == "sql":
            return {
                "key_columns": ", ".join(key_cols) if key_cols else "1",
                "threshold": "0" if include_first else "1",
            }
        elif language == "python":
            keep_val = "False" if include_first else '"first"'
            return {
                "key_columns_py": ", ".join(f'"{c}"' for c in key_cols),
                "keep_py": keep_val,
            }
        elif language == "snowpark":
            cols_snowpark = ", ".join(f'col("{c}")' for c in key_cols) if key_cols else 'col("1")'
            return {
                "key_columns_snowpark": cols_snowpark,
                "threshold": "0" if include_first else "1",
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
        config: dict[str, Any] = {"key_columns": []}
        if language == "sql":
            match = re.search(r"PARTITION BY (.+)", code)
            if match:
                cols = [c.strip() for c in match.group(1).split(",")]
                config["key_columns"] = cols
            threshold_match = re.search(r"duplicate_count > (\d+)", code)
            if threshold_match:
                config["include_first"] = threshold_match.group(1) == "0"
        elif language == "python":
            col_match = re.search(r'key_columns\s*=\s*\[(.+?)\]', code)
            if col_match:
                config["key_columns"] = re.findall(r'"(\w+)"', col_match.group(1))
            keep_match = re.search(r'keep=(False|"first"|"last")', code)
            if keep_match:
                config["include_first"] = keep_match.group(1) == "False"
        return config
