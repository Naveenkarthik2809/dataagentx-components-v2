# backend/app/services/pipelines/components/kinds/prepare/limit.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:limit")
class LimitComponent(BasePipelineComponent):
    """Limit component — restricts the number of rows returned."""

    def get_component_type(self) -> str:
        return "transform:limit"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Limit"

    def get_description(self) -> str:
        return "Restrict the number of rows returned from the dataset"

    def get_icon(self) -> str:
        return "limit"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "limit", "type": "number", "label": "Row Limit", "description": "Maximum number of rows to output", "defaultValue": 100, "validation": {"required": True}, "order": 1},
                {"name": "offset", "type": "number", "label": "Offset", "description": "Number of rows to skip", "defaultValue": 0, "order": 2},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"limit": 100, "offset": 0}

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
            "sql": "SELECT *\nFROM source_data\nLIMIT {{limit}}\nOFFSET {{offset}};",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    return df.iloc[{{offset}}:{{offset}} + {{limit}}]"
            ),
            "snowpark": "result = df.limit({{limit}}, offset={{offset}})",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        limit = config.get("limit", 100)
        offset = config.get("offset", 0)

        return {
            "limit": str(limit),
            "offset": str(offset),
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
        config: dict[str, Any] = {"limit": 100, "offset": 0}
        if language == "sql":
            limit_match = re.search(r"LIMIT\s+(\d+)", code, re.IGNORECASE)
            if limit_match:
                config["limit"] = int(limit_match.group(1))
            offset_match = re.search(r"OFFSET\s+(\d+)", code, re.IGNORECASE)
            if offset_match:
                config["offset"] = int(offset_match.group(1))
        elif language == "python":
            slice_match = re.search(r"\.iloc\[(\d+):(\d+)\s*\+\s*(\d+)\]", code)
            if slice_match:
                config["offset"] = int(slice_match.group(1))
                config["limit"] = int(slice_match.group(3))
        elif language == "snowpark":
            limit_match = re.search(r"\.limit\((\d+)", code)
            if limit_match:
                config["limit"] = int(limit_match.group(1))
            offset_match = re.search(r"offset=(\d+)", code)
            if offset_match:
                config["offset"] = int(offset_match.group(1))
        return config
