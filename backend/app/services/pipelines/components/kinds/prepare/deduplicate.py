# backend/app/services/pipelines/components/kinds/prepare/deduplicate.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:deduplicate")
class DeduplicateComponent(BasePipelineComponent):
    """Deduplicate component — removes duplicate rows by key columns."""

    def get_component_type(self) -> str:
        return "transform:deduplicate"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Deduplicate"

    def get_description(self) -> str:
        return "Remove duplicate rows based on key columns"

    def get_icon(self) -> str:
        return "deduplicate"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "keyColumns",
                    "type": "multi-select",
                    "label": "Key Columns",
                    "description": "Columns to use as deduplication keys",
                    "options": [],
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "keepStrategy",
                    "type": "select",
                    "label": "Keep Strategy",
                    "description": "Which duplicate to keep",
                    "options": [
                        {"label": "First", "value": "first"},
                        {"label": "Last", "value": "last"},
                        {"label": "Min", "value": "min"},
                        {"label": "Max", "value": "max"},
                    ],
                    "defaultValue": "first",
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "orderByColumn",
                    "type": "text",
                    "label": "Order By Column",
                    "description": "Column to determine ordering for first/last strategy",
                    "order": 3,
                },
                {
                    "name": "caseSensitive",
                    "type": "boolean",
                    "label": "Case Sensitive",
                    "description": "Use case-sensitive comparison",
                    "defaultValue": True,
                    "order": 4,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "keyColumns": [],
            "keepStrategy": "first",
            "orderByColumn": "",
            "caseSensitive": True,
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
                "SELECT *\nFROM source_data\nQUALIFY ROW_NUMBER() OVER (\n"
                "  PARTITION BY {{keyColumns}}\n"
                "  ORDER BY {{orderByColumn}}\n) = 1;"
            ),
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    key_columns = [{{keyColumns_py}}]\n"
                '    return df.drop_duplicates(subset=key_columns, keep="{{keepStrategy}}")'
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, row_number\n"
                "from snowflake.snowpark.window import Window\n\n"
                "w = Window.partition_by({{keyColumns_snowpark}}).order_by({{orderByColumn_snowpark}})\n"
                'result = df.with_column("_rn", row_number().over(w))'
                '.filter(col("_rn") == 1).drop("_rn")'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        key_cols = config.get("keyColumns", [])
        keep_strategy = config.get("keepStrategy", "first")
        order_by_column = config.get("orderByColumn", "") or "1"

        if language == "sql":
            return {
                "keyColumns": ", ".join(key_cols) if key_cols else "1",
                "orderByColumn": order_by_column,
            }
        elif language == "python":
            return {
                "keyColumns_py": ", ".join(f'"{c}"' for c in key_cols),
                "keepStrategy": keep_strategy,
            }
        elif language == "snowpark":
            cols_snowpark = ", ".join(f'col("{c}")' for c in key_cols) if key_cols else 'col("1")'
            return {
                "keyColumns_snowpark": cols_snowpark,
                "orderByColumn_snowpark": f'col("{order_by_column}")' if order_by_column else 'col("1")',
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
        config: dict[str, Any] = {
            "keyColumns": [],
            "keepStrategy": "first",
            "orderByColumn": "",
            "caseSensitive": True,
        }
        if language == "sql":
            match = re.search(r"PARTITION BY (.+)", code)
            if match:
                cols = [c.strip() for c in match.group(1).split(",")]
                config["keyColumns"] = cols
            order_match = re.search(r"ORDER BY (.+)", code)
            if order_match:
                config["orderByColumn"] = order_match.group(1).strip()
        elif language == "python":
            col_match = re.search(r'key_columns\s*=\s*\[(.+?)\]', code)
            if col_match:
                config["keyColumns"] = re.findall(r'"(\w+)"', col_match.group(1))
            keep_match = re.search(r'keep="(\w+)"', code)
            if keep_match:
                config["keepStrategy"] = keep_match.group(1)
        return config
