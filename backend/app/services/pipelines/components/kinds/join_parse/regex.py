# backend/app/services/pipelines/components/kinds/join_parse/regex.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:regex")
class RegexComponent(BasePipelineComponent):
    """Regex transform — extracts or replaces data using regular expressions."""

    def get_component_type(self) -> str:
        return "transform:regex"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Regex"

    def get_description(self) -> str:
        return "Extract or replace data using regular expressions"

    def get_icon(self) -> str:
        return "regex"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "sourceColumn", "type": "text", "label": "Source Column", "description": "Column to apply regex on", "validation": {"required": True}, "order": 1},
                {"name": "regexPattern", "type": "textarea", "label": "Regex Pattern", "description": "Regular expression pattern", "validation": {"required": True}, "order": 2},
                {"name": "captureGroupNames", "type": "text", "label": "Capture Group Names", "description": "Comma-separated names for capture groups", "order": 3},
                {"name": "outputMode", "type": "select", "label": "Output Mode", "description": "How to output regex results", "options": [{"label": "Replace", "value": "replace"}, {"label": "Extract", "value": "extract"}, {"label": "Split", "value": "split"}], "defaultValue": "extract", "validation": {"required": True}, "order": 4},
                {"name": "globalMatch", "type": "boolean", "label": "Global Match", "description": "Match all occurrences", "defaultValue": False, "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"sourceColumn": "", "regexPattern": "", "captureGroupNames": "", "outputMode": "extract", "globalMatch": False}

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
            "sql": "SELECT {{expression}} FROM source_table;",
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_expression}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import regexp_replace, regexp_extract, col\n\n"
                "{{snowpark_expression}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        column = config.get("column", "")
        pattern = config.get("pattern", "")
        replacement = config.get("replacement", "")
        mode = config.get("mode", "extract")

        if language == "sql":
            if mode == "replace":
                expression = f"REGEXP_REPLACE({column}, '{pattern}', '{replacement}') AS {column}"
            else:
                expression = f"REGEXP_SUBSTR({column}, '{pattern}') AS {column}_extracted"
            return {"expression": expression}
        elif language == "python":
            if mode == "replace":
                python_expression = (
                    f'    df["{column}"] = df["{column}"].str.replace(\n'
                    f'        r"{pattern}", "{replacement}", regex=True\n'
                    f'    )\n'
                )
            else:
                python_expression = (
                    f'    df["{column}_extracted"] = df["{column}"].str.extract(\n'
                    f'        r"({pattern})"\n'
                    f'    )\n'
                )
            return {"python_expression": python_expression}
        elif language == "snowpark":
            if mode == "replace":
                snowpark_expression = (
                    f'result = df.with_column(\n'
                    f'    "{column}",\n'
                    f'    regexp_replace(col("{column}"), "{pattern}", "{replacement}")\n'
                    f')'
                )
            else:
                snowpark_expression = (
                    f'result = df.with_column(\n'
                    f'    "{column}_extracted",\n'
                    f'    regexp_extract(col("{column}"), "{pattern}", 0)\n'
                    f')'
                )
            return {"snowpark_expression": snowpark_expression}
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
            replace_match = re.search(
                r"REGEXP_REPLACE\((\w+),\s*'([^']*)',\s*'([^']*)'\)", code, re.IGNORECASE
            )
            if replace_match:
                config["column"] = replace_match.group(1)
                config["pattern"] = replace_match.group(2)
                config["replacement"] = replace_match.group(3)
                config["mode"] = "replace"
            else:
                extract_match = re.search(
                    r"REGEXP_SUBSTR\((\w+),\s*'([^']*)'\)", code, re.IGNORECASE
                )
                if extract_match:
                    config["column"] = extract_match.group(1)
                    config["pattern"] = extract_match.group(2)
                    config["mode"] = "extract"
        elif language == "python":
            replace_match = re.search(r'str\.replace\(\s*r"([^"]*)",\s*"([^"]*)"', code)
            if replace_match:
                config["pattern"] = replace_match.group(1)
                config["replacement"] = replace_match.group(2)
                config["mode"] = "replace"
            else:
                extract_match = re.search(r'str\.extract\(\s*r"\(([^"]*)\)"', code)
                if extract_match:
                    config["pattern"] = extract_match.group(1)
                    config["mode"] = "extract"
            col_match = re.search(r'df\["(\w+)"\]', code)
            if col_match:
                config["column"] = col_match.group(1)
        elif language == "snowpark":
            replace_match = re.search(
                r'regexp_replace\(col\("(\w+)"\),\s*"([^"]*)",\s*"([^"]*)"\)', code
            )
            if replace_match:
                config["column"] = replace_match.group(1)
                config["pattern"] = replace_match.group(2)
                config["replacement"] = replace_match.group(3)
                config["mode"] = "replace"
            else:
                extract_match = re.search(
                    r'regexp_extract\(col\("(\w+)"\),\s*"([^"]*)"', code
                )
                if extract_match:
                    config["column"] = extract_match.group(1)
                    config["pattern"] = extract_match.group(2)
                    config["mode"] = "extract"
        return config
