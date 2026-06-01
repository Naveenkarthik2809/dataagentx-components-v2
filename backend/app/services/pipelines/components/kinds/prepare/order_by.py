# backend/app/services/pipelines/components/kinds/prepare/order_by.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:order-by")
class OrderByComponent(BasePipelineComponent):
    """Order by component — sorts rows by one or more columns."""

    def get_component_type(self) -> str:
        return "transform:order-by"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Order By"

    def get_description(self) -> str:
        return "Sort rows by one or more columns with configurable direction"

    def get_icon(self) -> str:
        return "order-by"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "orderColumns", "type": "key-value-list", "label": "Order Columns",
                 "description": "List of columns with sort direction",
                 "validation": {"required": True}, "order": 1},
                 "items_type": "object"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"order_columns": []}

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
            "sql": "SELECT *\nFROM source_data\nORDER BY {{order_clause}};",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    return df.sort_values(by={{columns}}, ascending={{ascending}})"
            ),
            "snowpark": "result = df.sort({{snowpark_order}})",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        order_columns = config.get("order_columns", [])

        if language == "sql":
            clauses = []
            for col_def in order_columns:
                col = col_def.get("column", "")
                direction = col_def.get("direction", "ASC").upper()
                if col:
                    clauses.append(f"{col} {direction}")
            return {"order_clause": ", ".join(clauses) if clauses else "1"}
        elif language == "python":
            columns = [c.get("column", "") for c in order_columns if c.get("column")]
            ascending = [c.get("direction", "ASC").upper() == "ASC" for c in order_columns if c.get("column")]
            return {
                "columns": str(columns),
                "ascending": str(ascending),
            }
        elif language == "snowpark":
            parts = []
            for col_def in order_columns:
                col = col_def.get("column", "")
                direction = col_def.get("direction", "ASC").upper()
                if col:
                    if direction == "DESC":
                        parts.append(f'col("{col}").desc()')
                    else:
                        parts.append(f'col("{col}").asc()')
            return {"snowpark_order": ", ".join(parts) if parts else 'col("1")'}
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
        config: dict[str, Any] = {"order_columns": []}
        if language == "sql":
            match = re.search(r"ORDER BY\s+(.+?);", code, re.IGNORECASE | re.DOTALL)
            if match:
                order_str = match.group(1).strip()
                for part in order_str.split(","):
                    part = part.strip()
                    col_match = re.match(r"(\w+)\s*(ASC|DESC)?", part, re.IGNORECASE)
                    if col_match:
                        config["order_columns"].append({
                            "column": col_match.group(1),
                            "direction": (col_match.group(2) or "ASC").upper(),
                        })
        elif language == "python":
            by_match = re.search(r"sort_values\(by=\[(.+?)\]", code)
            asc_match = re.search(r"ascending=\[(.+?)\]", code)
            if by_match:
                columns = [c.strip().strip("'\"") for c in by_match.group(1).split(",")]
                ascending_list = []
                if asc_match:
                    ascending_list = [v.strip() == "True" for v in asc_match.group(1).split(",")]
                for i, col in enumerate(columns):
                    direction = "ASC" if (i < len(ascending_list) and ascending_list[i]) else "DESC"
                    config["order_columns"].append({"column": col, "direction": direction})
        elif language == "snowpark":
            for match in re.finditer(r'col\("(\w+)"\)\.(asc|desc)\(\)', code):
                config["order_columns"].append({
                    "column": match.group(1),
                    "direction": match.group(2).upper(),
                })
        return config
