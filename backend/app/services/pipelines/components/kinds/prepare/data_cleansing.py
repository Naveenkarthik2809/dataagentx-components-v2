# backend/app/services/pipelines/components/kinds/prepare/data_cleansing.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:data-cleansing")
class DataCleansingComponent(BasePipelineComponent):
    """Data cleansing component — standardizes and cleans column values."""

    def get_component_type(self) -> str:
        return "transform:data-cleansing"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Data Cleansing"

    def get_description(self) -> str:
        return "Standardize and clean column values by trimming, case conversion, and null replacement"

    def get_icon(self) -> str:
        return "data-cleansing"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "columns", "type": "array", "required": True, "label": "Columns"},
                {"name": "operations", "type": "array", "required": True, "label": "Operations",
                 "description": "List of cleansing operations to apply"},
                {"name": "null_replacement", "type": "string", "required": False, "default": "",
                 "label": "Null Replacement"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"columns": [], "operations": [], "null_replacement": ""}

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
            "sql": "SELECT {{expressions}}\nFROM source_data;",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    columns = [{{columns_py}}]\n"
                "    for col in columns:\n"
                "{{operations_py}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import trim, upper, lower, coalesce, lit\n\n"
                "{{snowpark_expressions}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        columns = config.get("columns", [])
        operations = config.get("operations", [])
        null_replacement = config.get("null_replacement", "")

        if language == "sql":
            expressions = []
            for col in columns:
                expr = col
                for op in operations:
                    if op == "trim":
                        expr = f"TRIM({expr})"
                    elif op == "upper":
                        expr = f"UPPER({expr})"
                    elif op == "lower":
                        expr = f"LOWER({expr})"
                if null_replacement:
                    expr = f"COALESCE({expr}, '{null_replacement}')"
                expressions.append(f"{expr} AS {col}")
            return {"expressions": ", ".join(expressions) if expressions else "*"}

        elif language == "python":
            cols_py = ", ".join(f'"{c}"' for c in columns)
            ops_lines = []
            for op in operations:
                if op == "trim":
                    ops_lines.append("        df[col] = df[col].str.strip()")
                elif op == "upper":
                    ops_lines.append("        df[col] = df[col].str.upper()")
                elif op == "lower":
                    ops_lines.append("        df[col] = df[col].str.lower()")
            if null_replacement:
                ops_lines.append(f'        df[col] = df[col].fillna("{null_replacement}")')
            if not ops_lines:
                ops_lines.append("        pass")
            return {
                "columns_py": cols_py,
                "operations_py": "\n".join(ops_lines) + "\n",
            }

        elif language == "snowpark":
            lines = []
            for col in columns:
                expr = f'col("{col}")'
                for op in operations:
                    if op == "trim":
                        expr = f"trim({expr})"
                    elif op == "upper":
                        expr = f"upper({expr})"
                    elif op == "lower":
                        expr = f"lower({expr})"
                if null_replacement:
                    expr = f'coalesce({expr}, lit("{null_replacement}"))'
                lines.append(f'df = df.with_column("{col}", {expr})')
            return {"snowpark_expressions": "\n".join(lines) if lines else "# No columns specified"}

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
        config: dict[str, Any] = {"columns": [], "operations": []}
        if language == "sql":
            match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if match:
                cols_str = match.group(1).strip()
                if cols_str != "*":
                    for part in cols_str.split(","):
                        alias_match = re.search(r"AS\s+(\w+)", part.strip(), re.IGNORECASE)
                        if alias_match:
                            config["columns"].append(alias_match.group(1))
        elif language == "python":
            col_match = re.search(r'columns\s*=\s*\[(.+?)\]', code)
            if col_match:
                config["columns"] = re.findall(r'"(\w+)"', col_match.group(1))
            if ".str.strip()" in code:
                config["operations"].append("trim")
            if ".str.upper()" in code:
                config["operations"].append("upper")
            if ".str.lower()" in code:
                config["operations"].append("lower")
        return config
