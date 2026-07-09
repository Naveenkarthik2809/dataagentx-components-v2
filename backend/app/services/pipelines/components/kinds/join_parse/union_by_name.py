# backend/app/services/pipelines/components/kinds/join_parse/union_by_name.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:union-by-name")
class UnionByNameComponent(BasePipelineComponent):
    """Union by name — combines datasets matching columns by name rather than position."""

    def get_component_type(self) -> str:
        return "transform:union-by-name"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Union By Name"

    def get_description(self) -> str:
        return "Combine datasets matching columns by name"

    def get_icon(self) -> str:
        return "union-by-name"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "unionAll", "type": "boolean", "required": False, "default": True, "label": "Union All"},
                {
                    "name": "allowMissingColumns",
                    "type": "boolean",
                    "required": False,
                    "default": False,
                    "label": "Allow Missing Columns",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"unionAll": True, "allowMissingColumns": False}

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
                "SELECT * FROM left_table\n"
                "UNION{{union_modifier}} BY NAME\n"
                "SELECT * FROM right_table;"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(left_df: pd.DataFrame, right_df: pd.DataFrame) -> pd.DataFrame:\n"
                "    common_cols = list(set(left_df.columns) & set(right_df.columns))\n"
                "    result = pd.concat(\n"
                "        [left_df[common_cols], right_df[common_cols]],\n"
                "        ignore_index=True,\n"
                "    )\n"
                "{{drop_duplicates}}"
                "    return result"
            ),
            "snowpark": (
                "result = left_df.union_by_name(right_df{{allow_missing}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        union_all = config.get("unionAll", True)
        allow_missing = config.get("allowMissingColumns", False)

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
                "allow_missing": ", allow_missing_columns=True" if allow_missing else "",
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
            config["allowMissingColumns"] = False
        elif language == "python":
            config["unionAll"] = "drop_duplicates" not in code
            config["allowMissingColumns"] = False
        elif language == "snowpark":
            config["unionAll"] = True
            config["allowMissingColumns"] = "allow_missing_columns=True" in code
        return config
