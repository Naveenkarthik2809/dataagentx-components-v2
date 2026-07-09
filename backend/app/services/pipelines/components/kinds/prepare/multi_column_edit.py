# backend/app/services/pipelines/components/kinds/prepare/multi_column_edit.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:multi-column-edit")
class MultiColumnEditComponent(BasePipelineComponent):
    """Multi-column edit component — applies expressions to multiple columns simultaneously."""

    def get_component_type(self) -> str:
        return "transform:multi-column-edit"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Multi Column Edit"

    def get_description(self) -> str:
        return "Apply expressions or transformations to multiple columns simultaneously"

    def get_icon(self) -> str:
        return "multi-column-edit"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "edits", "type": "key-value-list", "label": "Column Edits",
                 "description": "List of column edit operations",
                 "validation": {"required": True}, "order": 1},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"edits": []}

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
            "sql": "SELECT {{expressions}}\nFROM source_data;",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{assignments}}\n"
                "    return df"
            ),
            "snowpark": "result = df.select({{snowpark_expressions}})",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        edits = config.get("edits", [])

        if language == "sql":
            expressions = []
            for edit in edits:
                col = edit.get("column", "")
                expr = edit.get("expression", col)
                alias = edit.get("alias", col)
                if expr and alias:
                    expressions.append(f"{expr} AS {alias}")
            return {"expressions": ", ".join(expressions) if expressions else "*"}
        elif language == "python":
            assignments = []
            for edit in edits:
                col = edit.get("column", "")
                expr = edit.get("expression", "")
                alias = edit.get("alias", col)
                if col and expr:
                    assignments.append(f'    df["{alias}"] = {expr}')
            return {"assignments": "\n".join(assignments) if assignments else "    pass"}
        elif language == "snowpark":
            expressions = []
            for edit in edits:
                col = edit.get("column", "")
                expr = edit.get("expression", "")
                alias = edit.get("alias", col)
                if expr and alias:
                    expressions.append(f'{expr}.alias("{alias}")')
            return {"snowpark_expressions": ", ".join(expressions) if expressions else '"*"'}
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
        config: dict[str, Any] = {"edits": []}
        if language == "sql":
            match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if match:
                cols_str = match.group(1).strip()
                if cols_str != "*":
                    for part in cols_str.split(","):
                        alias_match = re.search(r"(.+?)\s+AS\s+(\w+)", part.strip(), re.IGNORECASE)
                        if alias_match:
                            config["edits"].append({
                                "expression": alias_match.group(1).strip(),
                                "alias": alias_match.group(2),
                            })
        elif language == "python":
            for match in re.finditer(r'df\["(\w+)"\]\s*=\s*(.+)', code):
                config["edits"].append({
                    "alias": match.group(1),
                    "expression": match.group(2).strip(),
                })
        return config
