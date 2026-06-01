# backend/app/services/pipelines/components/kinds/join_parse/mapping.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("mapping")
class MappingComponent(BasePipelineComponent):
    """Mapping component — maps columns from source schema to target schema."""

    def get_component_type(self) -> str:
        return "mapping"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Mapping"

    def get_description(self) -> str:
        return "Map columns from source schema to target schema"

    def get_icon(self) -> str:
        return "mapping"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "mappingConfig",
                    "type": "object",
                    "required": True,
                    "label": "Mapping Configuration",
                    "fields": [
                        {"name": "sourceSchema", "type": "string", "required": True, "label": "Source Schema"},
                        {"name": "targetSchema", "type": "string", "required": True, "label": "Target Schema"},
                        {
                            "name": "mappings",
                            "type": "array",
                            "required": True,
                            "label": "Mappings",
                            "items_type": "object",
                        },
                    ],
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "mappingConfig": {
                "sourceSchema": "",
                "targetSchema": "",
                "mappings": [],
            }
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "SELECT {{column_mappings}} FROM {{source_schema}}.source_table;",
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_mappings}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col\n\n"
                "result = df.select({{snowpark_columns}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        mapping_config = config.get("mappingConfig", {})
        source_schema = mapping_config.get("sourceSchema", "")
        mappings = mapping_config.get("mappings", [])

        if language == "sql":
            if mappings:
                column_exprs = []
                for m in mappings:
                    source_col = m.get("source", "")
                    target_col = m.get("target", "")
                    if source_col and target_col and source_col != target_col:
                        column_exprs.append(f"{source_col} AS {target_col}")
                    elif source_col:
                        column_exprs.append(source_col)
                column_mappings = ", ".join(column_exprs) if column_exprs else "*"
            else:
                column_mappings = "*"
            return {
                "column_mappings": column_mappings,
                "source_schema": source_schema or "source_schema",
            }
        elif language == "python":
            if mappings:
                lines = []
                rename_map = {}
                select_cols = []
                for m in mappings:
                    source_col = m.get("source", "")
                    target_col = m.get("target", "")
                    if source_col and target_col and source_col != target_col:
                        rename_map[source_col] = target_col
                    if source_col:
                        select_cols.append(source_col)
                if select_cols:
                    lines.append(f'    df = df[{select_cols}]\n')
                if rename_map:
                    lines.append(f'    df = df.rename(columns={rename_map})\n')
                python_mappings = "".join(lines) if lines else "    pass\n"
            else:
                python_mappings = "    pass\n"
            return {"python_mappings": python_mappings}
        elif language == "snowpark":
            if mappings:
                col_exprs = []
                for m in mappings:
                    source_col = m.get("source", "")
                    target_col = m.get("target", "")
                    if source_col and target_col and source_col != target_col:
                        col_exprs.append(f'col("{source_col}").alias("{target_col}")')
                    elif source_col:
                        col_exprs.append(f'col("{source_col}")')
                snowpark_columns = ", ".join(col_exprs) if col_exprs else '"*"'
            else:
                snowpark_columns = '"*"'
            return {"snowpark_columns": snowpark_columns}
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
            mapping_config: dict[str, Any] = {
                "sourceSchema": "",
                "targetSchema": "",
                "mappings": [],
            }
            from_match = re.search(r"FROM\s+(\w+)\.", code, re.IGNORECASE)
            if from_match:
                mapping_config["sourceSchema"] = from_match.group(1)

            select_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if select_match:
                cols_str = select_match.group(1).strip()
                if cols_str != "*":
                    for col_expr in cols_str.split(","):
                        col_expr = col_expr.strip()
                        as_match = re.match(r"(\w+)\s+AS\s+(\w+)", col_expr, re.IGNORECASE)
                        if as_match:
                            mapping_config["mappings"].append({
                                "source": as_match.group(1),
                                "target": as_match.group(2),
                            })
                        else:
                            mapping_config["mappings"].append({
                                "source": col_expr,
                                "target": col_expr,
                            })
            config["mappingConfig"] = mapping_config
        elif language == "python":
            mapping_config = {
                "sourceSchema": "",
                "targetSchema": "",
                "mappings": [],
            }
            rename_match = re.search(r"rename\(columns=(\{[^}]+\})\)", code)
            if rename_match:
                try:
                    import ast
                    rename_dict = ast.literal_eval(rename_match.group(1))
                    for src, tgt in rename_dict.items():
                        mapping_config["mappings"].append({"source": src, "target": tgt})
                except (ValueError, SyntaxError):
                    pass
            config["mappingConfig"] = mapping_config
        elif language == "snowpark":
            mapping_config = {
                "sourceSchema": "",
                "targetSchema": "",
                "mappings": [],
            }
            alias_matches = re.findall(r'col\("(\w+)"\)\.alias\("(\w+)"\)', code)
            for src, tgt in alias_matches:
                mapping_config["mappings"].append({"source": src, "target": tgt})
            col_matches = re.findall(r'col\("(\w+)"\)(?!\.alias)', code)
            for src in col_matches:
                mapping_config["mappings"].append({"source": src, "target": src})
            config["mappingConfig"] = mapping_config
        return config
