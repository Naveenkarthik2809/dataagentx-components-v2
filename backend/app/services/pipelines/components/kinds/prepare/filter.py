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
                {
                    "name": "filterConditions",
                    "type": "filter-conditions",
                    "label": "Filter Conditions",
                    "description": "Define multiple filter conditions using a table UI",
                    "validation": {"required": False},
                    "order": 1,
                },
                {
                    "name": "combineCondition",
                    "type": "select",
                    "label": "Combine Condition",
                    "description": "How to combine multiple filter conditions",
                    "options": [
                        {"label": "AND", "value": "and"},
                        {"label": "OR", "value": "or"},
                    ],
                    "defaultValue": "and",
                    "validation": {"required": False},
                    "order": 2,
                },
                {
                    "name": "customFilter",
                    "type": "code-editor",
                    "label": "Custom Filter",
                    "description": "Write a custom filter expression using code editor",
                    "validation": {"required": False},
                    "order": 3,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "filterConditions": [],
            "combineCondition": "and",
            "customFilter": "",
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
        filter_conditions = config.get("filterConditions", [])
        combine_condition = config.get("combineCondition", "and")
        custom_filter = config.get("customFilter", "")

        # If custom filter is provided, use it directly
        if custom_filter:
            if language == "sql":
                return {"condition": custom_filter}
            elif language == "python":
                return {"condition_py": custom_filter}
            elif language == "snowpark":
                return {"condition_snowpark": custom_filter}

        # Build from filter conditions
        if not filter_conditions:
            if language == "sql":
                return {"condition": "1 = 1"}
            elif language == "python":
                return {"condition_py": "df.index == df.index"}
            elif language == "snowpark":
                return {"condition_snowpark": "lit(True)"}

        if language == "sql":
            conditions = []
            for cond in filter_conditions:
                column = cond.get("column", "")
                operator = cond.get("operator", "eq")
                value = cond.get("value", "")
                if column:
                    col_ref = self.column_ref(column, language) if column else "1"
                    conditions.append(self._build_filter_condition_sql(col_ref, operator, value))
            joiner = f" {combine_condition.upper()} "
            return {"condition": joiner.join(conditions) if conditions else "1 = 1"}

        elif language == "python":
            conditions = []
            for cond in filter_conditions:
                column = cond.get("column", "")
                operator = cond.get("operator", "eq")
                value = cond.get("value", "")
                if column:
                    conditions.append(self._build_filter_condition_python(column, operator, value))
            if not conditions:
                return {"condition_py": "df.index == df.index"}
            joiner = " & " if combine_condition == "and" else " | "
            combined = joiner.join(f"({c})" for c in conditions)
            return {"condition_py": combined}

        elif language == "snowpark":
            conditions = []
            for cond in filter_conditions:
                column = cond.get("column", "")
                operator = cond.get("operator", "eq")
                value = cond.get("value", "")
                if column:
                    conditions.append(self._build_filter_condition_snowpark(column, operator, value))
            if not conditions:
                return {"condition_snowpark": "lit(True)"}
            joiner = " & " if combine_condition == "and" else " | "
            combined = joiner.join(f"({c})" for c in conditions)
            return {"condition_snowpark": combined}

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
        config: dict[str, Any] = {
            "filterConditions": [],
            "combineCondition": "and",
            "customFilter": "",
        }
        if language == "sql":
            match = re.search(r"WHERE\s+(.+?);", code, re.IGNORECASE | re.DOTALL)
            if match:
                condition = match.group(1).strip()
                simple_match = re.match(
                    r"(\w+)\s*(=|!=|>|<|>=|<=|LIKE|NOT LIKE|IS NULL|IS NOT NULL|IN|NOT IN)\s*(.*)",
                    condition, re.IGNORECASE
                )
                if simple_match:
                    op_reverse = {
                        "=": "eq", "!=": "neq", ">": "gt", "<": "lt",
                        ">=": "gte", "<=": "lte", "LIKE": "like",
                        "NOT LIKE": "not_like", "IS NULL": "is_null",
                        "IS NOT NULL": "is_not_null", "IN": "in", "NOT IN": "not_in",
                    }
                    val = simple_match.group(3).strip().strip("'\"")
                    config["filterConditions"] = [{
                        "column": simple_match.group(1),
                        "operator": op_reverse.get(simple_match.group(2).upper(), "eq"),
                        "value": val,
                    }]
        elif language == "python":
            col_match = re.search(r'df\["(\w+)"\]', code)
            if col_match:
                config["filterConditions"] = [{
                    "column": col_match.group(1),
                    "operator": "eq",
                    "value": "",
                }]
        return config
