# backend/app/services/pipelines/components/kinds/prepare/multi_column_rename.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:multi-column-rename")
class MultiColumnRenameComponent(BasePipelineComponent):
    """Multi-column rename component — renames multiple columns in a single operation."""

    def get_component_type(self) -> str:
        return "transform:multi-column-rename"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Multi Column Rename"

    def get_description(self) -> str:
        return "Rename multiple columns in a single operation"

    def get_icon(self) -> str:
        return "multi-column-rename"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "renames", "type": "key-value-list", "label": "Column Renames",
                 "description": "List of old_name to new_name mappings",
                 "validation": {"required": True}, "order": 1},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"renames": []}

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
                "    rename_map = {{rename_map}}\n"
                "    return df.rename(columns=rename_map)"
            ),
            "snowpark": "result = df{{snowpark_renames}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        renames = config.get("renames", [])

        if language == "sql":
            expressions = []
            for rename in renames:
                old_name = rename.get("old_name", "")
                new_name = rename.get("new_name", "")
                if old_name and new_name:
                    expressions.append(f"{old_name} AS {new_name}")
            return {"rename_expressions": ", ".join(expressions) if expressions else "*"}
        elif language == "python":
            rename_map = {r.get("old_name", ""): r.get("new_name", "") for r in renames if r.get("old_name") and r.get("new_name")}
            return {"rename_map": str(rename_map)}
        elif language == "snowpark":
            chain = ""
            for rename in renames:
                old_name = rename.get("old_name", "")
                new_name = rename.get("new_name", "")
                if old_name and new_name:
                    chain += f'.with_column_renamed("{old_name}", "{new_name}")'
            return {"snowpark_renames": chain if chain else ""}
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
        config: dict[str, Any] = {"renames": []}
        if language == "sql":
            match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if match:
                cols_str = match.group(1).strip()
                if cols_str != "*":
                    for part in cols_str.split(","):
                        alias_match = re.search(r"(\w+)\s+AS\s+(\w+)", part.strip(), re.IGNORECASE)
                        if alias_match:
                            config["renames"].append({
                                "old_name": alias_match.group(1),
                                "new_name": alias_match.group(2),
                            })
        elif language == "python":
            match = re.search(r"rename_map\s*=\s*(\{.+?\})", code, re.DOTALL)
            if match:
                try:
                    import ast
                    rename_map = ast.literal_eval(match.group(1))
                    config["renames"] = [
                        {"old_name": k, "new_name": v} for k, v in rename_map.items()
                    ]
                except (ValueError, SyntaxError):
                    pass
        elif language == "snowpark":
            for match in re.finditer(r'with_column_renamed\("(\w+)",\s*"(\w+)"\)', code):
                config["renames"].append({
                    "old_name": match.group(1),
                    "new_name": match.group(2),
                })
        return config
