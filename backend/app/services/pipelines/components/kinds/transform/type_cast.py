# backend/app/services/pipelines/components/kinds/transform/type_cast.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:type-cast")
class TypeCastComponent(BasePipelineComponent):
    """Type cast transform — converts column data types."""

    def get_component_type(self) -> str:
        return "transform-pipeline:type-cast"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Type Cast"

    def get_description(self) -> str:
        return "Cast columns to different data types"

    def get_icon(self) -> str:
        return "type-cast"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "cast_columns",
                    "type": "array",
                    "required": True,
                    "label": "Cast Columns",
                    "description": "List of columns with target types",
                    "items_type": "object",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"cast_columns": []}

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
            "sql": "SELECT {{cast_expressions}}\nFROM source_data;",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{cast_statements_py}}\n"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col\n"
                "from snowflake.snowpark.types import {{snowpark_types}}\n\n"
                "result = df{{cast_chain}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        cast_columns = config.get("cast_columns", [])

        if language == "sql":
            if not cast_columns:
                return {"cast_expressions": "*"}
            expressions = []
            for c in cast_columns:
                column = c.get("column", "")
                target_type = c.get("target_type", "")
                if column and target_type:
                    expressions.append(f"CAST({column} AS {target_type.upper()}) AS {column}")
            return {
                "cast_expressions": ", ".join(expressions) if expressions else "*",
            }
        elif language == "python":
            if not cast_columns:
                return {"cast_statements_py": "    pass"}
            type_map = {
                "integer": "int",
                "int": "int",
                "bigint": "int",
                "float": "float",
                "double": "float",
                "decimal": "float",
                "number": "float",
                "string": "str",
                "varchar": "str",
                "text": "str",
                "boolean": "bool",
                "date": "datetime64[ns]",
                "timestamp": "datetime64[ns]",
                "datetime": "datetime64[ns]",
            }
            statements = []
            for c in cast_columns:
                column = c.get("column", "")
                target_type = c.get("target_type", "").lower()
                py_type = type_map.get(target_type, target_type)
                if column and py_type:
                    statements.append(f'    df["{column}"] = df["{column}"].astype("{py_type}")')
            return {
                "cast_statements_py": "\n".join(statements) if statements else "    pass",
            }
        elif language == "snowpark":
            if not cast_columns:
                return {"snowpark_types": "", "cast_chain": ""}
            type_map = {
                "integer": "IntegerType",
                "int": "IntegerType",
                "bigint": "LongType",
                "float": "FloatType",
                "double": "DoubleType",
                "decimal": "DecimalType",
                "number": "DecimalType",
                "string": "StringType",
                "varchar": "StringType",
                "text": "StringType",
                "boolean": "BooleanType",
                "date": "DateType",
                "timestamp": "TimestampType",
                "datetime": "TimestampType",
            }
            types_needed = set()
            chain_parts = []
            for c in cast_columns:
                column = c.get("column", "")
                target_type = c.get("target_type", "").lower()
                sp_type = type_map.get(target_type, "StringType")
                if column and sp_type:
                    types_needed.add(sp_type)
                    chain_parts.append(
                        f'.with_column("{column}", col("{column}").cast({sp_type}()))'
                    )
            return {
                "snowpark_types": ", ".join(sorted(types_needed)),
                "cast_chain": "".join(chain_parts),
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
        config: dict[str, Any] = {"cast_columns": []}
        if language == "sql":
            # Parse CAST(column AS TYPE) AS column patterns
            matches = re.findall(r"CAST\((\w+)\s+AS\s+(\w+)\)", code, re.IGNORECASE)
            for column, target_type in matches:
                config["cast_columns"].append({"column": column, "target_type": target_type.lower()})
        elif language == "python":
            # Parse df["column"].astype("type") patterns
            matches = re.findall(r'df\["(\w+)"\]\.astype\("([^"]+)"\)', code)
            for column, target_type in matches:
                config["cast_columns"].append({"column": column, "target_type": target_type})
        elif language == "snowpark":
            # Parse .with_column("col", col("col").cast(Type())) patterns
            matches = re.findall(r'with_column\("(\w+)",\s*col\("\w+"\)\.cast\((\w+)\(\)\)', code)
            for column, sp_type in matches:
                config["cast_columns"].append({"column": column, "target_type": sp_type})
        return config
