# backend/app/services/pipelines/components/kinds/transform/rename_columns.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:rename-columns")
class RenameColumnsComponent(BasePipelineComponent):
    """Rename columns transform — renames one or more columns based on mappings."""

    def get_component_type(self) -> str:
        return "transform-pipeline:rename-columns"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Rename Columns"

    def get_description(self) -> str:
        return "Rename one or more columns in the dataset"

    def get_icon(self) -> str:
        return "rename-columns"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "column_mappings",
                    "type": "array",
                    "required": True,
                    "label": "Column Mappings",
                    "description": "List of column rename mappings",
                    "items_type": "object",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"column_mappings": []}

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
            "sql": "SELECT {{rename_expressions}}\nFROM source_data;",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "    rename_map = {{rename_map_py}}\n"
                "    return df.rename(columns=rename_map)"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col\n\n"
                "result = df{{rename_chain}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        mappings = config.get("column_mappings", [])

        if language == "sql":
            if not mappings:
                return {"rename_expressions": "*"}
            expressions = []
            for m in mappings:
                old_name = m.get("old_name", "")
                new_name = m.get("new_name", "")
                if old_name and new_name:
                    expressions.append(f'{old_name} AS {new_name}')
            return {
                "rename_expressions": ", ".join(expressions) if expressions else "*",
            }
        elif language == "python":
            if not mappings:
                return {"rename_map_py": "{}"}
            pairs = []
            for m in mappings:
                old_name = m.get("old_name", "")
                new_name = m.get("new_name", "")
                if old_name and new_name:
                    pairs.append(f'"{old_name}": "{new_name}"')
            return {
                "rename_map_py": "{" + ", ".join(pairs) + "}",
            }
        elif language == "snowpark":
            if not mappings:
                return {"rename_chain": ""}
            chain_parts = []
            for m in mappings:
                old_name = m.get("old_name", "")
                new_name = m.get("new_name", "")
                if old_name and new_name:
                    chain_parts.append(f'.with_column_renamed(col("{old_name}"), "{new_name}")')
            return {
                "rename_chain": "".join(chain_parts),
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
        config: dict[str, Any] = {"column_mappings": []}
        if language == "sql":
            # Parse "old_name AS new_name" patterns
            matches = re.findall(r"(\w+)\s+AS\s+(\w+)", code, re.IGNORECASE)
            for old_name, new_name in matches:
                config["column_mappings"].append({"old_name": old_name, "new_name": new_name})
        elif language == "python":
            # Parse rename map dict entries
            matches = re.findall(r'"(\w+)":\s*"(\w+)"', code)
            for old_name, new_name in matches:
                config["column_mappings"].append({"old_name": old_name, "new_name": new_name})
        elif language == "snowpark":
            # Parse with_column_renamed calls
            matches = re.findall(r'with_column_renamed\(col\("(\w+)"\),\s*"(\w+)"\)', code)
            for old_name, new_name in matches:
                config["column_mappings"].append({"old_name": old_name, "new_name": new_name})
        return config
