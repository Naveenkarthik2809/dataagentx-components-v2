# backend/app/services/pipelines/components/kinds/join_parse/union.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:union")
class UnionComponent(BasePipelineComponent):
    """Union set operation — combines rows from both datasets."""

    def get_component_type(self) -> str:
        return "transform:union"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Union"

    def get_description(self) -> str:
        return "Combine rows from both datasets (by position)"

    def get_icon(self) -> str:
        return "union"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "unionAll", "type": "boolean", "required": False, "default": True, "label": "Union All"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"unionAll": True}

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
            "sql": "SELECT * FROM left_table\nUNION{{union_modifier}}\nSELECT * FROM right_table;",
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(left_df: pd.DataFrame, right_df: pd.DataFrame) -> pd.DataFrame:\n"
                "    result = pd.concat([left_df, right_df], ignore_index=True)\n"
                "{{drop_duplicates}}"
                "    return result"
            ),
            "snowpark": (
                "result = left_df.union{{snowpark_modifier}}(right_df)"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        union_all = config.get("unionAll", True)

        if language == "sql":
            return {
                "union_modifier": " ALL" if union_all else "",
            }
        elif language == "python":
            return {
                "drop_duplicates": "" if union_all else "    result = result.drop_duplicates()\n",
            }
        elif language == "snowpark":
            return {
                "snowpark_modifier": "_all" if union_all else "",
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
            config["unionAll"] = "UNION ALL" in code.upper()
        elif language == "python":
            config["unionAll"] = "drop_duplicates" not in code
        elif language == "snowpark":
            config["unionAll"] = "union_all" in code
        return config
