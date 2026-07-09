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
                {
                    "name": "targetColumns",
                    "type": "multi-select",
                    "label": "Target Columns",
                    "description": "Columns to apply cleansing operations on",
                    "options": [],
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "cleansingOperation",
                    "type": "select",
                    "label": "Cleansing Operation",
                    "description": "Type of cleansing to perform",
                    "options": [
                        {"label": "Trim", "value": "trim"},
                        {"label": "Lowercase", "value": "lowercase"},
                        {"label": "Uppercase", "value": "uppercase"},
                        {"label": "Remove Special Characters", "value": "remove-special-characters"},
                        {"label": "Normalize Whitespace", "value": "normalize-whitespace"},
                    ],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "nullHandling",
                    "type": "select",
                    "label": "Null Handling",
                    "description": "How to handle null values",
                    "options": [
                        {"label": "Skip", "value": "skip"},
                        {"label": "Replace with Empty", "value": "replace-empty"},
                        {"label": "Replace with Default", "value": "replace-default"},
                        {"label": "Remove Row", "value": "remove-row"},
                    ],
                    "defaultValue": "skip",
                    "order": 3,
                },
                {
                    "name": "applyToAllStrings",
                    "type": "boolean",
                    "label": "Apply to All String Columns",
                    "description": "Apply the operation to all string-type columns",
                    "defaultValue": False,
                    "order": 4,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "targetColumns": [],
            "cleansingOperation": "",
            "nullHandling": "skip",
            "applyToAllStrings": False,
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
            "sql": "SELECT {{expressions}}\nFROM source_data;",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    columns = [{{targetColumns_py}}]\n"
                "    for col in columns:\n"
                "{{cleansingOperation_py}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import trim, upper, lower, coalesce, lit\n\n"
                "{{snowpark_expressions}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        columns = config.get("targetColumns", [])
        cleansing_op = config.get("cleansingOperation", "")
        null_handling = config.get("nullHandling", "skip")

        # Map frontend operation values to SQL/Python operations
        op_map = {
            "trim": "trim",
            "lowercase": "lower",
            "uppercase": "upper",
            "remove-special-characters": "remove_special",
            "normalize-whitespace": "normalize_ws",
        }
        operation = op_map.get(cleansing_op, cleansing_op)

        if language == "sql":
            expressions = []
            for col in columns:
                expr = col
                if operation == "trim":
                    expr = f"TRIM({expr})"
                elif operation == "upper":
                    expr = f"UPPER({expr})"
                elif operation == "lower":
                    expr = f"LOWER({expr})"
                elif operation == "remove_special":
                    expr = f"REGEXP_REPLACE({expr}, '[^a-zA-Z0-9 ]', '')"
                elif operation == "normalize_ws":
                    expr = f"REGEXP_REPLACE(TRIM({expr}), '\\\\s+', ' ')"
                if null_handling == "replace-empty":
                    expr = f"COALESCE({expr}, '')"
                elif null_handling == "replace-default":
                    expr = f"COALESCE({expr}, 'N/A')"
                expressions.append(f"{expr} AS {col}")
            return {"expressions": ", ".join(expressions) if expressions else "*"}

        elif language == "python":
            cols_py = ", ".join(f'"{c}"' for c in columns)
            ops_lines = []
            if operation == "trim":
                ops_lines.append("        df[col] = df[col].str.strip()")
            elif operation == "upper":
                ops_lines.append("        df[col] = df[col].str.upper()")
            elif operation == "lower":
                ops_lines.append("        df[col] = df[col].str.lower()")
            elif operation == "remove_special":
                ops_lines.append("        df[col] = df[col].str.replace(r'[^a-zA-Z0-9 ]', '', regex=True)")
            elif operation == "normalize_ws":
                ops_lines.append("        df[col] = df[col].str.strip().str.replace(r'\\s+', ' ', regex=True)")
            if null_handling == "replace-empty":
                ops_lines.append('        df[col] = df[col].fillna("")')
            elif null_handling == "replace-default":
                ops_lines.append('        df[col] = df[col].fillna("N/A")')
            elif null_handling == "remove-row":
                ops_lines.append("        df = df.dropna(subset=[col])")
            if not ops_lines:
                ops_lines.append("        pass")
            return {
                "targetColumns_py": cols_py,
                "cleansingOperation_py": "\n".join(ops_lines) + "\n",
            }

        elif language == "snowpark":
            lines = []
            for col in columns:
                expr = f'col("{col}")'
                if operation == "trim":
                    expr = f"trim({expr})"
                elif operation == "upper":
                    expr = f"upper({expr})"
                elif operation == "lower":
                    expr = f"lower({expr})"
                if null_handling == "replace-empty":
                    expr = f'coalesce({expr}, lit(""))'
                elif null_handling == "replace-default":
                    expr = f'coalesce({expr}, lit("N/A"))'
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
        config: dict[str, Any] = {
            "targetColumns": [],
            "cleansingOperation": "",
            "nullHandling": "skip",
            "applyToAllStrings": False,
        }
        if language == "sql":
            match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if match:
                cols_str = match.group(1).strip()
                if cols_str != "*":
                    for part in cols_str.split(","):
                        alias_match = re.search(r"AS\s+(\w+)", part.strip(), re.IGNORECASE)
                        if alias_match:
                            config["targetColumns"].append(alias_match.group(1))
            if "TRIM(" in code.upper():
                config["cleansingOperation"] = "trim"
            elif "UPPER(" in code.upper():
                config["cleansingOperation"] = "uppercase"
            elif "LOWER(" in code.upper():
                config["cleansingOperation"] = "lowercase"
            elif "REGEXP_REPLACE" in code.upper() and "[^a-zA-Z0-9" in code:
                config["cleansingOperation"] = "remove-special-characters"
        elif language == "python":
            col_match = re.search(r'columns\s*=\s*\[(.+?)\]', code)
            if col_match:
                config["targetColumns"] = re.findall(r'"(\w+)"', col_match.group(1))
            if ".str.strip()" in code:
                config["cleansingOperation"] = "trim"
            elif ".str.upper()" in code:
                config["cleansingOperation"] = "uppercase"
            elif ".str.lower()" in code:
                config["cleansingOperation"] = "lowercase"
            if '.fillna("")' in code:
                config["nullHandling"] = "replace-empty"
            elif '.fillna("N/A")' in code:
                config["nullHandling"] = "replace-default"
            elif ".dropna(" in code:
                config["nullHandling"] = "remove-row"
        return config
