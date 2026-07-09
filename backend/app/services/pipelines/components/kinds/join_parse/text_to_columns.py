# backend/app/services/pipelines/components/kinds/join_parse/text_to_columns.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:text-to-columns")
class TextToColumnsComponent(BasePipelineComponent):
    """Text to columns — splits a text column into multiple columns by delimiter."""

    def get_component_type(self) -> str:
        return "transform:text-to-columns"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Text to Columns"

    def get_description(self) -> str:
        return "Split a text column into multiple columns by delimiter"

    def get_icon(self) -> str:
        return "text-to-columns"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "sourceColumn", "type": "text", "label": "Source Column", "description": "Column containing text to split", "validation": {"required": True}, "order": 1},
                {"name": "delimiter", "type": "text", "label": "Delimiter", "description": "Character or string to split on", "defaultValue": ",", "validation": {"required": True}, "order": 2},
                {"name": "outputColumnCount", "type": "number", "label": "Output Column Count", "description": "Number of output columns to generate", "defaultValue": 2, "validation": {"required": True}, "order": 3},
                {"name": "outputColumnPrefix", "type": "text", "label": "Output Column Prefix", "description": "Prefix for generated column names", "defaultValue": "col_", "order": 4},
                {"name": "trimResults", "type": "boolean", "label": "Trim Results", "description": "Trim whitespace from split values", "defaultValue": True, "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"sourceColumn": "", "delimiter": ",", "outputColumnCount": 2, "outputColumnPrefix": "col_", "trimResults": True}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "SELECT {{split_expressions}} FROM source_table;",
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_split}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import split, col, element_at\n\n"
                "{{snowpark_split}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        column = config.get("column", "")
        delimiter = config.get("delimiter", ",")
        num_columns = config.get("numColumns", 2)

        if language == "sql":
            expressions = []
            for i in range(1, num_columns + 1):
                expressions.append(
                    f"SPLIT_PART({column}, '{delimiter}', {i}) AS {column}_{i}"
                )
            return {"split_expressions": ", ".join(expressions)}
        elif language == "python":
            lines = [
                f'    splits = df["{column}"].str.split("{delimiter}", expand=True)\n',
            ]
            for i in range(num_columns):
                lines.append(
                    f'    df["{column}_{i + 1}"] = splits[{i}] if {i} < splits.shape[1] else None\n'
                )
            return {"python_split": "".join(lines)}
        elif language == "snowpark":
            lines = [
                f'parts = split(col("{column}"), "{delimiter}")\n',
            ]
            for i in range(num_columns):
                lines.append(
                    f'result = df.with_column("{column}_{i + 1}", element_at(parts, {i + 1}))\n'
                )
            # Use the last assignment as the final result
            return {"snowpark_split": "".join(lines)}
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
            split_matches = re.findall(
                r"SPLIT_PART\((\w+),\s*'([^']*)',\s*(\d+)\)", code, re.IGNORECASE
            )
            if split_matches:
                config["column"] = split_matches[0][0]
                config["delimiter"] = split_matches[0][1]
                config["numColumns"] = len(split_matches)
        elif language == "python":
            col_match = re.search(r'df\["(\w+)"\]\.str\.split\("([^"]*)"', code)
            if col_match:
                config["column"] = col_match.group(1)
                config["delimiter"] = col_match.group(2)
            col_count = len(re.findall(r'df\["\w+_\d+"\]', code))
            if col_count:
                config["numColumns"] = col_count
        elif language == "snowpark":
            split_match = re.search(r'split\(col\("(\w+)"\),\s*"([^"]*)"', code)
            if split_match:
                config["column"] = split_match.group(1)
                config["delimiter"] = split_match.group(2)
            col_count = len(re.findall(r'with_column\(', code))
            if col_count:
                config["numColumns"] = col_count
        return config
