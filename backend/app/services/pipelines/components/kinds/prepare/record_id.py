# backend/app/services/pipelines/components/kinds/prepare/record_id.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:record-id")
class RecordIdComponent(BasePipelineComponent):
    """Record ID component — adds a unique sequential identifier column to each row."""

    def get_component_type(self) -> str:
        return "transform:record-id"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Record ID"

    def get_description(self) -> str:
        return "Add a unique sequential identifier column to each row"

    def get_icon(self) -> str:
        return "record-id"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "columnName", "type": "text", "label": "Column Name", "description": "Name of the generated ID column", "defaultValue": "record_id", "order": 1},
                {"name": "startValue", "type": "number", "label": "Start Value", "description": "Starting value for the ID sequence", "defaultValue": 1, "order": 2},
                {"name": "increment", "type": "number", "label": "Increment", "description": "Increment between IDs", "defaultValue": 1, "order": 3},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"columnName": "record_id", "startValue": 1, "increment": 1}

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
                "SELECT ROW_NUMBER() OVER (ORDER BY 1) * {{increment}} + {{start_offset}} "
                "AS {{column_name}}, *\nFROM source_data;"
            ),
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                '    df["{{column_name}}"] = range({{start_value}}, '
                "{{start_value}} + len(df) * {{increment}}, {{increment}})\n"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import row_number\n"
                "from snowflake.snowpark.window import Window\n\n"
                'result = df.with_column("{{column_name}}", '
                "row_number().over(Window.order_by(lit(1))) * {{increment}} + {{start_offset}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        column_name = config.get("column_name", "record_id")
        start_value = config.get("start_value", 1)
        increment = config.get("increment", 1)
        start_offset = start_value - increment  # ROW_NUMBER starts at 1

        return {
            "column_name": column_name,
            "start_value": str(start_value),
            "increment": str(increment),
            "start_offset": str(start_offset),
        }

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
        config: dict[str, Any] = {"column_name": "record_id", "start_value": 1, "increment": 1}
        if language == "sql":
            col_match = re.search(r"AS\s+(\w+),\s*\*", code, re.IGNORECASE)
            if col_match:
                config["column_name"] = col_match.group(1)
            increment_match = re.search(r"\*\s*(\d+)\s*\+\s*(\d+)", code)
            if increment_match:
                config["increment"] = int(increment_match.group(1))
                config["start_value"] = int(increment_match.group(2)) + config["increment"]
        elif language == "python":
            col_match = re.search(r'df\["(\w+)"\]\s*=\s*range', code)
            if col_match:
                config["column_name"] = col_match.group(1)
            range_match = re.search(r"range\((\d+),", code)
            if range_match:
                config["start_value"] = int(range_match.group(1))
            step_match = re.search(r",\s*(\d+)\)$", code, re.MULTILINE)
            if step_match:
                config["increment"] = int(step_match.group(1))
        elif language == "snowpark":
            col_match = re.search(r'with_column\("(\w+)"', code)
            if col_match:
                config["column_name"] = col_match.group(1)
        return config
