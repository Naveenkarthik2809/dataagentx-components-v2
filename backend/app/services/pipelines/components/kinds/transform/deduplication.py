# backend/app/services/pipelines/components/kinds/transform/deduplication.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:deduplication")
class DeduplicationComponent(BasePipelineComponent):
    """Deduplication transform — removes duplicate rows by key columns."""

    def get_component_type(self) -> str:
        return "transform-pipeline:deduplication"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Deduplication"

    def get_description(self) -> str:
        return "Remove duplicate rows based on key columns"

    def get_icon(self) -> str:
        return "dedup"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "key_columns", "type": "array", "required": True, "label": "Key Columns"},
                {
                    "name": "keep_rule",
                    "type": "string",
                    "required": False,
                    "default": "first",
                    "options": ["first", "last", "min", "max"],
                },
                {"name": "dedup_order", "type": "string", "required": False, "default": "1"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"key_columns": [], "keep_rule": "first", "dedup_order": "1"}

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
                "  PARTITION BY {{key_columns_sql}}\n"
                "  ORDER BY {{dedup_order_sql}}\n) = 1;"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                '    key_columns = [{{key_columns_py}}]\n'
                '    keep_rule = "{{keep_rule}}"\n'
                '    keep_map = {"first": "first", "last": "last"}\n'
                "    return df.drop_duplicates(subset=key_columns, "
                'keep=keep_map.get(keep_rule, "first"))'
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import row_number, col\n"
                "from snowflake.snowpark.window import Window\n\n"
                "w = Window.partition_by({{key_columns_sql}}).order_by({{dedup_order_sql}})\n"
                'result = df.with_column("_rn", row_number().over(w))'
                '.filter(col("_rn") == 1).drop("_rn")'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        key_cols = config.get("key_columns", [])
        keep_rule = config.get("keep_rule", "first")
        dedup_order = config.get("dedup_order", "1")

        if language == "sql":
            return {
                "key_columns_sql": ", ".join(key_cols) if key_cols else "1",
                "dedup_order_sql": dedup_order or "1",
            }
        elif language == "python":
            return {
                "key_columns_py": ", ".join(f'"{c}"' for c in key_cols),
                "keep_rule": keep_rule,
            }
        elif language == "snowpark":
            return {
                "key_columns_sql": ", ".join(f'"{c}"' for c in key_cols) if key_cols else '"1"',
                "dedup_order_sql": f'"{dedup_order}"' if dedup_order else '"1"',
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
            match = re.search(r"PARTITION BY (.+)", code)
            if match:
                cols = [c.strip() for c in match.group(1).split(",")]
                config["key_columns"] = cols
            order_match = re.search(r"ORDER BY (.+)", code)
            if order_match:
                config["dedup_order"] = order_match.group(1).strip()
        elif language == "python":
            match = re.search(r"key_columns\s*=\s*\[(.+?)\]", code)
            if match:
                cols = [c.strip().strip('"').strip("'") for c in match.group(1).split(",")]
                config["key_columns"] = cols
            keep_match = re.search(r'keep_rule\s*=\s*"(\w+)"', code)
            if keep_match:
                config["keep_rule"] = keep_match.group(1)
        return config
