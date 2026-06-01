# backend/app/services/pipelines/components/kinds/transform/unpivot.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:unpivot")
class UnpivotComponent(BasePipelineComponent):
    """Unpivot transform — rotates columns into rows (melt operation)."""

    def get_component_type(self) -> str:
        return "transform-pipeline:unpivot"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Unpivot"

    def get_description(self) -> str:
        return "Rotate columns into rows (melt operation)"

    def get_icon(self) -> str:
        return "unpivot"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "unpivot_columns",
                    "type": "array",
                    "required": True,
                    "label": "Unpivot Columns",
                    "description": "Columns to unpivot into rows",
                    "items_type": "string",
                },
                {
                    "name": "name_column",
                    "type": "string",
                    "required": True,
                    "default": "attribute",
                    "label": "Name Column",
                    "description": "Column name for the unpivoted column names",
                },
                {
                    "name": "value_column",
                    "type": "string",
                    "required": True,
                    "default": "value",
                    "label": "Value Column",
                    "description": "Column name for the unpivoted values",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"unpivot_columns": [], "name_column": "attribute", "value_column": "value"}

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
                "UNPIVOT (\n"
                "  {{value_column}} FOR {{name_column}} IN ({{unpivot_columns_sql}})\n"
                ");"
            ),
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    return df.melt(\n"
                "        value_vars={{unpivot_columns_py}},\n"
                '        var_name="{{name_column}}",\n'
                '        value_name="{{value_column}}"\n'
                "    )"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col\n\n"
                'result = df.unpivot("{{value_column}}", "{{name_column}}", {{unpivot_columns_sp}})'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        unpivot_columns = config.get("unpivot_columns", [])
        name_column = config.get("name_column", "attribute")
        value_column = config.get("value_column", "value")

        if language == "sql":
            cols_str = ", ".join(unpivot_columns) if unpivot_columns else ""
            return {
                "unpivot_columns_sql": cols_str,
                "name_column": name_column,
                "value_column": value_column,
            }
        elif language == "python":
            cols_list = "[" + ", ".join(f'"{c}"' for c in unpivot_columns) + "]"
            return {
                "unpivot_columns_py": cols_list,
                "name_column": name_column,
                "value_column": value_column,
            }
        elif language == "snowpark":
            cols_str = "[" + ", ".join(f'col("{c}")' for c in unpivot_columns) + "]"
            return {
                "unpivot_columns_sp": cols_str,
                "name_column": name_column,
                "value_column": value_column,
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
            # Parse UNPIVOT (value_col FOR name_col IN (col1, col2, ...))
            val_match = re.search(r"UNPIVOT\s*\(\s*(\w+)\s+FOR\s+(\w+)\s+IN\s*\(([^)]+)\)", code, re.IGNORECASE)
            if val_match:
                config["value_column"] = val_match.group(1)
                config["name_column"] = val_match.group(2)
                cols = [c.strip() for c in val_match.group(3).split(",")]
                config["unpivot_columns"] = cols
        elif language == "python":
            vars_match = re.search(r"value_vars=\[([^\]]+)\]", code)
            if vars_match:
                cols = re.findall(r'"(\w+)"', vars_match.group(1))
                config["unpivot_columns"] = cols
            var_name_match = re.search(r'var_name="(\w+)"', code)
            if var_name_match:
                config["name_column"] = var_name_match.group(1)
            val_name_match = re.search(r'value_name="(\w+)"', code)
            if val_name_match:
                config["value_column"] = val_name_match.group(1)
        elif language == "snowpark":
            match = re.search(r'unpivot\("(\w+)",\s*"(\w+)",\s*\[([^\]]+)\]', code)
            if match:
                config["value_column"] = match.group(1)
                config["name_column"] = match.group(2)
                cols = re.findall(r'col\("(\w+)"\)', match.group(3))
                config["unpivot_columns"] = cols
        return config
