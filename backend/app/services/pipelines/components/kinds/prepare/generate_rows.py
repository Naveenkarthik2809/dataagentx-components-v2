# backend/app/services/pipelines/components/kinds/prepare/generate_rows.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:generate-rows")
class GenerateRowsComponent(BasePipelineComponent):
    """Generate rows component — generates a sequence of rows."""

    def get_component_type(self) -> str:
        return "transform:generate-rows"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Generate Rows"

    def get_description(self) -> str:
        return "Generate a sequence of rows with configurable count and expressions"

    def get_icon(self) -> str:
        return "generate-rows"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "rowCount", "type": "number", "label": "Row Count", "description": "Number of rows to generate", "validation": {"required": True}, "order": 1},
                {"name": "expressions", "type": "textarea", "label": "Expressions", "description": "Column expressions to generate, one per line", "order": 2},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"row_count": 1, "expressions": []}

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
            "sql": (
                "SELECT {{expressions}}\n"
                "FROM TABLE(GENERATOR(ROWCOUNT => {{row_count}}));"
            ),
            "python": (
                "import pandas as pd\n\n"
                "def transform() -> pd.DataFrame:\n"
                "    row_count = {{row_count}}\n"
                "    df = pd.DataFrame({\"row_num\": range(1, row_count + 1)})\n"
                "{{extra_columns_py}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import seq4, lit\n\n"
                "result = session.generator(seq4().as_(\"row_num\"), "
                "rowcount={{row_count}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        row_count = config.get("row_count", 1)
        expressions = config.get("expressions", [])

        if language == "sql":
            expr_str = ", ".join(expressions) if expressions else "SEQ4() AS row_num"
            return {
                "row_count": str(row_count),
                "expressions": expr_str,
            }
        elif language == "python":
            extra_lines = []
            for expr in expressions:
                extra_lines.append(f'    df["{expr}"] = None')
            extra = "\n".join(extra_lines) + "\n" if extra_lines else ""
            return {
                "row_count": str(row_count),
                "extra_columns_py": extra,
            }
        elif language == "snowpark":
            return {
                "row_count": str(row_count),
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
        config: dict[str, Any] = {"row_count": 1, "expressions": []}
        if language == "sql":
            match = re.search(r"ROWCOUNT\s*=>\s*(\d+)", code, re.IGNORECASE)
            if match:
                config["row_count"] = int(match.group(1))
            select_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if select_match:
                expr_str = select_match.group(1).strip()
                if expr_str != "SEQ4() AS row_num":
                    config["expressions"] = [e.strip() for e in expr_str.split(",")]
        elif language == "python":
            match = re.search(r"row_count\s*=\s*(\d+)", code)
            if match:
                config["row_count"] = int(match.group(1))
        return config
