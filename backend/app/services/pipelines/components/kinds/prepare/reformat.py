# backend/app/services/pipelines/components/kinds/prepare/reformat.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:reformat")
class ReformatComponent(BasePipelineComponent):
    """Reformat component — selects and reorders columns with optional expressions."""

    def get_component_type(self) -> str:
        return "transform:reformat"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Reformat"

    def get_description(self) -> str:
        return "Select, reorder, and transform columns with custom expressions"

    def get_icon(self) -> str:
        return "reformat"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "columns", "type": "key-value-list", "label": "Columns",
                 "description": "List of column definitions with optional expressions",
                 "validation": {"required": True}, "order": 1},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"columns": []}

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
            "sql": "SELECT {{select_expressions}}\nFROM source_data;",
            "python": (
                "import pandas as pd\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_body}}"
            ),
            "snowpark": "result = df.select({{snowpark_columns}})",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        columns = config.get("columns", [])

        if language == "sql":
            expressions = []
            for col_def in columns:
                name = col_def.get("name", "")
                expression = col_def.get("expression", "")
                alias = col_def.get("alias", name)
                if expression:
                    expressions.append(f"{expression} AS {alias}")
                elif name:
                    if alias and alias != name:
                        expressions.append(f"{name} AS {alias}")
                    else:
                        expressions.append(name)
            return {"select_expressions": ", ".join(expressions) if expressions else "*"}
        elif language == "python":
            if not columns:
                return {"python_body": "    return df"}
            col_names = []
            assignments = []
            for col_def in columns:
                name = col_def.get("name", "")
                expression = col_def.get("expression", "")
                alias = col_def.get("alias", name)
                if expression:
                    assignments.append(f'    df["{alias}"] = {expression}')
                    col_names.append(alias)
                elif name:
                    col_names.append(alias if alias else name)
            body_lines = assignments if assignments else []
            body_lines.append(f"    return df[{col_names}]")
            return {"python_body": "\n".join(body_lines)}
        elif language == "snowpark":
            parts = []
            for col_def in columns:
                name = col_def.get("name", "")
                expression = col_def.get("expression", "")
                alias = col_def.get("alias", name)
                if expression:
                    parts.append(f'{expression}.alias("{alias}")')
                elif name:
                    parts.append(f'col("{name}")')
            return {"snowpark_columns": ", ".join(parts) if parts else '"*"'}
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
        config: dict[str, Any] = {"columns": []}
        if language == "sql":
            match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if match:
                cols_str = match.group(1).strip()
                if cols_str != "*":
                    for part in cols_str.split(","):
                        part = part.strip()
                        alias_match = re.search(r"(.+?)\s+AS\s+(\w+)", part, re.IGNORECASE)
                        if alias_match:
                            config["columns"].append({
                                "expression": alias_match.group(1).strip(),
                                "alias": alias_match.group(2),
                                "name": alias_match.group(2),
                            })
                        else:
                            config["columns"].append({"name": part, "alias": part})
        elif language == "python":
            for match in re.finditer(r'df\["(\w+)"\]\s*=\s*(.+)', code):
                config["columns"].append({
                    "name": match.group(1),
                    "alias": match.group(1),
                    "expression": match.group(2).strip(),
                })
        elif language == "snowpark":
            for match in re.finditer(r'col\("(\w+)"\)', code):
                config["columns"].append({"name": match.group(1), "alias": match.group(1)})
        return config
