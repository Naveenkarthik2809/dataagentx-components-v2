# backend/app/services/pipelines/components/kinds/join_parse/join.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("join:join")
class JoinComponent(BasePipelineComponent):
    """Join component — joins two datasets using configurable join type and keys."""

    def get_component_type(self) -> str:
        return "join:join"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Join"

    def get_description(self) -> str:
        return "Join two datasets using a specified join type and key columns"

    def get_icon(self) -> str:
        return "join"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "joinType", "type": "select", "label": "Join Type", "options": [{"label": "Inner", "value": "inner"}, {"label": "Left", "value": "left"}, {"label": "Right", "value": "right"}, {"label": "Full", "value": "full"}, {"label": "Cross", "value": "cross"}], "defaultValue": "inner", "validation": {"required": True}, "order": 1},
                {"name": "leftKey", "type": "text", "label": "Left Key", "description": "Join key from left input", "validation": {"required": True}, "order": 2},
                {"name": "rightKey", "type": "text", "label": "Right Key", "description": "Join key from right input", "validation": {"required": True}, "order": 3},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"joinType": "inner", "leftKey": "", "rightKey": ""}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
            max_inputs=2,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": (
                "SELECT *\nFROM left_table\n{{join_type}} JOIN right_table\n"
                "  ON left_table.{{left_key}} = right_table.{{right_key}};"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(left_df: pd.DataFrame, right_df: pd.DataFrame) -> pd.DataFrame:\n"
                '    return left_df.merge(\n'
                '        right_df,\n'
                '        how="{{join_type_py}}",\n'
                '        left_on="{{left_key}}",\n'
                '        right_on="{{right_key}}",\n'
                '    )'
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col\n\n"
                "result = left_df.join(\n"
                '    right_df,\n'
                '    left_df["{{left_key}}"] == right_df["{{right_key}}"],\n'
                '    join_type="{{join_type_py}}",\n'
                ")"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        join_type = config.get("joinType", "inner")
        left_key = config.get("leftKey", "")
        right_key = config.get("rightKey", "")

        if language == "sql":
            return {
                "join_type": join_type.upper(),
                "left_key": left_key,
                "right_key": right_key,
            }
        elif language in ("python", "snowpark"):
            return {
                "join_type_py": join_type,
                "left_key": left_key,
                "right_key": right_key,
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
            join_match = re.search(r"(\w+)\s+JOIN", code, re.IGNORECASE)
            if join_match:
                config["joinType"] = join_match.group(1).lower()
            on_match = re.search(
                r"ON\s+\w+\.(\w+)\s*=\s*\w+\.(\w+)", code, re.IGNORECASE
            )
            if on_match:
                config["leftKey"] = on_match.group(1)
                config["rightKey"] = on_match.group(2)
        elif language == "python":
            how_match = re.search(r'how="(\w+)"', code)
            if how_match:
                config["joinType"] = how_match.group(1)
            left_match = re.search(r'left_on="(\w+)"', code)
            if left_match:
                config["leftKey"] = left_match.group(1)
            right_match = re.search(r'right_on="(\w+)"', code)
            if right_match:
                config["rightKey"] = right_match.group(1)
        elif language == "snowpark":
            type_match = re.search(r'join_type="(\w+)"', code)
            if type_match:
                config["joinType"] = type_match.group(1)
            key_match = re.search(r'left_df\["(\w+)"\]\s*==\s*right_df\["(\w+)"\]', code)
            if key_match:
                config["leftKey"] = key_match.group(1)
                config["rightKey"] = key_match.group(2)
        return config
