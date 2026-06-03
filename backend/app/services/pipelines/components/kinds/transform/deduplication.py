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
                {
                    "name": "transformConfig",
                    "type": "transform-config",
                    "label": "Deduplication Configuration",
                    "description": "Configure deduplication keys and strategy",
                    "order": 1,
                    "tableColumns": [
                        {"key": "column", "label": "Key Column", "fieldType": "column-select", "placeholder": "Select column"},
                        {"key": "keepStrategy", "label": "Keep Strategy", "fieldType": "select", "options": [
                            {"label": "First", "value": "first"},
                            {"label": "Last", "value": "last"},
                            {"label": "Min", "value": "min"},
                            {"label": "Max", "value": "max"},
                        ]},
                        {"key": "orderByColumn", "label": "Order By", "fieldType": "column-select", "placeholder": "Select column"},
                    ],
                    "itemLabel": "Dedup Key",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"keyColumns": [], "keepStrategy": "first", "orderByColumn": "", "caseSensitive": True}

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
                "  PARTITION BY {{keyColumnsSql}}\n"
                "  ORDER BY {{orderByColumn}}\n) = 1;"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                '    key_columns = [{{keyColumnsPy}}]\n'
                '    keep_rule = "{{keepStrategy}}"\n'
                '    keep_map = {"first": "first", "last": "last"}\n'
                "    return df.drop_duplicates(subset=key_columns, "
                'keep=keep_map.get(keep_rule, "first"))'
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import row_number, col\n"
                "from snowflake.snowpark.window import Window\n\n"
                "w = Window.partition_by({{keyColumnsSql}}).order_by({{orderByColumn}})\n"
                'result = df.with_column("_rn", row_number().over(w))'
                '.filter(col("_rn") == 1).drop("_rn")'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        # Extract from new transformConfig.items table structure
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []

        # Extract key columns and strategies from items
        key_cols = []
        keep_strategy = "first"
        order_by_column = "1"
        for item in items:
            col = item.get("column", "")
            if col:
                key_cols.append(col)
            ks = item.get("keepStrategy") or item.get("keep_strategy")
            if ks:
                keep_strategy = ks
            obc = item.get("orderByColumn") or item.get("order_by_column")
            if obc:
                order_by_column = obc

        # Fallback to legacy flat config
        if not key_cols:
            key_cols = config.get("keyColumns") or config.get("key_columns", [])
            keep_strategy = config.get("keepStrategy") or config.get("keep_strategy", "first")
            order_by_column = config.get("orderByColumn") or config.get("order_by_column", "") or "1"

        if language == "sql":
            return {
                "keyColumnsSql": ", ".join(f'"{c}"' for c in key_cols) if key_cols else "1",
                "orderByColumn": f'"{order_by_column}"' if order_by_column and order_by_column != "1" else "1",
            }
        elif language == "python":
            return {
                "keyColumnsPy": ", ".join(f'"{c}"' for c in key_cols),
                "keepStrategy": keep_strategy,
            }
        elif language == "snowpark":
            return {
                "keyColumnsSql": ", ".join(f'"{c}"' for c in key_cols) if key_cols else '"1"',
                "orderByColumn": f'"{order_by_column}"' if order_by_column else '"1"',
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
