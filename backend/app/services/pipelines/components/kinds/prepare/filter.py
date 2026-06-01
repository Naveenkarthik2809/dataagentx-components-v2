# backend/app/services/pipelines/components/kinds/prepare/filter.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:filter")
class FilterComponent(BasePipelineComponent):
    """Filter component — filters rows based on column conditions."""

    def get_component_type(self) -> str:
        return "transform:filter"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Filter"

    def get_description(self) -> str:
        return "Filter rows based on column conditions"

    def get_icon(self) -> str:
        return "filter"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "filterColumn", "type": "string", "required": True, "label": "Filter Column"},
                {"name": "filterOperator", "type": "string", "required": True, "label": "Filter Operator",
                 "options": ["eq", "neq", "gt", "lt", "gte", "lte", "like", "not_like",
                             "is_null", "is_not_null", "in", "not_in"]},
                {"name": "filterValue", "type": "string", "required": True, "label": "Filter Value"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"filterColumn": "", "filterOperator": "eq", "filterValue": ""}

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
            "sql": "SELECT *\nFROM source_data\nWHERE {{condition}};",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    return df[{{condition_py}}]"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, lit\n\n"
                "result = df.filter({{condition_snowpark}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        column = config.get("filterColumn", "")
        operator = config.get("filterOperator", "eq")
        value = config.get("filterValue", "")

        if language == "sql":
            col_ref = self.column_ref(column, language) if column else "1"
            condition = self._build_filter_condition_sql(col_ref, operator, value)
            return {"condition": condition}

        elif language == "python":
            if not column:
                return {"condition_py": "df.index == df.index"}
            condition = self._build_filter_condition_python(column, operator, value)
            return {"condition_py": condition}

        elif language == "snowpark":
            if not column:
                return {"condition_snowpark": "lit(True)"}
            condition = self._build_filter_condition_snowpark(column, operator, value)
            return {"condition_snowpark": condition}

        return {}

    def _build_filter_condition_sql(self, column: str, operator: str, value: str) -> str:
        """Build a SQL filter condition from operator and value."""
        op_map = {
            "eq": "=", "neq": "!=", "gt": ">", "lt": "<",
            "gte": ">=", "lte": "<=", "like": "LIKE", "not_like": "NOT LIKE",
            "is_null": "IS NULL", "is_not_null": "IS NOT NULL",
            "in": "IN", "not_in": "NOT IN",
        }
        sql_op = op_map.get(operator, "=")

        if operator in ("is_null", "is_not_null"):
            return f"{column} {sql_op}"
        elif operator in ("in", "not_in"):
            values = ", ".join(f"'{v.strip()}'" for v in value.split(","))
            return f"{column} {sql_op} ({values})"
        elif operator in ("like", "not_like"):
            return f"{column} {sql_op} '{value}'"
        else:
            try:
                float(value)
                return f"{column} {sql_op} {value}"
            except (ValueError, TypeError):
                return f"{column} {sql_op} '{value}'"

    def _build_filter_condition_python(self, column: str, operator: str, value: str) -> str:
        """Build a Python/pandas filter condition."""
        col_ref = f'df["{column}"]'
        op_map = {"eq": "==", "neq": "!=", "gt": ">", "lt": "<", "gte": ">=", "lte": "<="}

        if operator in ("is_null",):
            return f"{col_ref}.isna()"
        elif operator in ("is_not_null",):
            return f"{col_ref}.notna()"
        elif operator in ("in",):
            values = [v.strip() for v in value.split(",")]
            return f'{col_ref}.isin([{", ".join(repr(v) for v in values)}])'
        elif operator in ("not_in",):
            values = [v.strip() for v in value.split(",")]
            return f'~{col_ref}.isin([{", ".join(repr(v) for v in values)}])'
        elif operator in ("like",):
            pattern = value.replace("%", ".*").replace("_", ".")
            return f'{col_ref}.str.contains(r"{pattern}", na=False)'
        elif operator in ("not_like",):
            pattern = value.replace("%", ".*").replace("_", ".")
            return f'~{col_ref}.str.contains(r"{pattern}", na=False)'
        else:
            py_op = op_map.get(operator, "==")
            try:
                float(value)
                return f"{col_ref} {py_op} {value}"
            except (ValueError, TypeError):
                return f'{col_ref} {py_op} "{value}"'

    def _build_filter_condition_snowpark(self, column: str, operator: str, value: str) -> str:
        """Build a Snowpark filter condition."""
        col_ref = f'col("{column}")'
        op_map = {"eq": "==", "neq": "!=", "gt": ">", "lt": "<", "gte": ">=", "lte": "<="}

        if operator in ("is_null",):
            return f"{col_ref}.is_null()"
        elif operator in ("is_not_null",):
            return f"{col_ref}.is_not_null()"
        elif operator in ("in",):
            values = [v.strip() for v in value.split(",")]
            return f'{col_ref}.isin([{", ".join(repr(v) for v in values)}])'
        elif operator in ("not_in",):
            values = [v.strip() for v in value.split(",")]
            return f'~{col_ref}.isin([{", ".join(repr(v) for v in values)}])'
        elif operator in ("like",):
            return f'{col_ref}.like("{value}")'
        elif operator in ("not_like",):
            return f'~{col_ref}.like("{value}")'
        else:
            py_op = op_map.get(operator, "==")
            try:
                float(value)
                return f"{col_ref} {py_op} lit({value})"
            except (ValueError, TypeError):
                return f'{col_ref} {py_op} lit("{value}")'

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
        config: dict[str, Any] = {"filterColumn": "", "filterOperator": "eq", "filterValue": ""}
        if language == "sql":
            match = re.search(r"WHERE\s+(.+?);", code, re.IGNORECASE | re.DOTALL)
            if match:
                condition = match.group(1).strip()
                simple_match = re.match(
                    r"(\w+)\s*(=|!=|>|<|>=|<=|LIKE|NOT LIKE|IS NULL|IS NOT NULL|IN|NOT IN)\s*(.*)",
                    condition, re.IGNORECASE
                )
                if simple_match:
                    config["filterColumn"] = simple_match.group(1)
                    op_reverse = {
                        "=": "eq", "!=": "neq", ">": "gt", "<": "lt",
                        ">=": "gte", "<=": "lte", "LIKE": "like",
                        "NOT LIKE": "not_like", "IS NULL": "is_null",
                        "IS NOT NULL": "is_not_null", "IN": "in", "NOT IN": "not_in",
                    }
                    config["filterOperator"] = op_reverse.get(
                        simple_match.group(2).upper(), "eq"
                    )
                    val = simple_match.group(3).strip().strip("'\"")
                    config["filterValue"] = val
        elif language == "python":
            col_match = re.search(r'df\["(\w+)"\]', code)
            if col_match:
                config["filterColumn"] = col_match.group(1)
        return config
