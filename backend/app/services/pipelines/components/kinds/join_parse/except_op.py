# backend/app/services/pipelines/components/kinds/join_parse/except_op.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:except")
class ExceptComponent(BasePipelineComponent):
    """Except set operation — returns rows in the first dataset not present in the second."""

    def get_component_type(self) -> str:
        return "transform:except"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Except"

    def get_description(self) -> str:
        return "Return rows from the first dataset that are not in the second dataset"

    def get_icon(self) -> str:
        return "except"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "distinct", "type": "boolean", "required": False, "default": True, "label": "Distinct"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"distinct": True}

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
            "sql": "SELECT * FROM left_table\nEXCEPT{{distinct}}\nSELECT * FROM right_table;",
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(left_df: pd.DataFrame, right_df: pd.DataFrame) -> pd.DataFrame:\n"
                "    merged = left_df.merge(right_df, how='left', indicator=True)\n"
                "    result = merged[merged['_merge'] == 'left_only'].drop(columns=['_merge'])\n"
                "{{drop_duplicates}}"
                "    return result"
            ),
            "snowpark": (
                "result = left_df.except_{{snowpark_modifier}}(right_df)"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        distinct = config.get("distinct", True)

        if language == "sql":
            return {
                "distinct": " ALL" if not distinct else "",
            }
        elif language == "python":
            return {
                "drop_duplicates": "    result = result.drop_duplicates()\n" if distinct else "",
            }
        elif language == "snowpark":
            return {
                "snowpark_modifier": "all" if not distinct else "distinct",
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
            config["distinct"] = "EXCEPT ALL" not in code.upper()
        elif language == "python":
            config["distinct"] = "drop_duplicates" in code
        elif language == "snowpark":
            config["distinct"] = "except_all" not in code
        return config
