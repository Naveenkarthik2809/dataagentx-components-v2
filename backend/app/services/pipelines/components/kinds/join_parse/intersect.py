# backend/app/services/pipelines/components/kinds/join_parse/intersect.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:intersect")
class IntersectComponent(BasePipelineComponent):
    """Intersect set operation — returns rows common to both datasets."""

    def get_component_type(self) -> str:
        return "transform:intersect"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Intersect"

    def get_description(self) -> str:
        return "Return rows that are common to both datasets"

    def get_icon(self) -> str:
        return "intersect"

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
            "sql": "SELECT * FROM left_table\nINTERSECT{{distinct}}\nSELECT * FROM right_table;",
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(left_df: pd.DataFrame, right_df: pd.DataFrame) -> pd.DataFrame:\n"
                "    merged = left_df.merge(right_df, how='inner')\n"
                "{{drop_duplicates}}"
                "    return merged"
            ),
            "snowpark": (
                "result = left_df.intersect(right_df)"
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
                "drop_duplicates": "    merged = merged.drop_duplicates()\n" if distinct else "",
            }
        elif language == "snowpark":
            return {}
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
            config["distinct"] = "INTERSECT ALL" not in code.upper()
        elif language == "python":
            config["distinct"] = "drop_duplicates" in code
        elif language == "snowpark":
            config["distinct"] = True
        return config
