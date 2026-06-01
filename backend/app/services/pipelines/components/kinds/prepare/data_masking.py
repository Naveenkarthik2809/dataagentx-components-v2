# backend/app/services/pipelines/components/kinds/prepare/data_masking.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform:data-masking")
class DataMaskingComponent(BasePipelineComponent):
    """Data masking component — masks sensitive column values."""

    def get_component_type(self) -> str:
        return "transform:data-masking"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "prepare"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Data Masking"

    def get_description(self) -> str:
        return "Mask sensitive column values using configurable masking patterns"

    def get_icon(self) -> str:
        return "data-masking"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "targetColumns",
                    "type": "multi-select",
                    "label": "Target Columns",
                    "description": "Columns to mask",
                    "options": [],
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "maskingStrategy",
                    "type": "select",
                    "label": "Masking Strategy",
                    "description": "How to mask the data",
                    "options": [
                        {"label": "Full Mask", "value": "full-mask"},
                        {"label": "Partial Mask", "value": "partial-mask"},
                        {"label": "Hash", "value": "hash"},
                        {"label": "Tokenize", "value": "tokenize"},
                        {"label": "Redact", "value": "redact"},
                    ],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "maskCharacter",
                    "type": "text",
                    "label": "Mask Character",
                    "description": "Character used for masking",
                    "defaultValue": "*",
                    "order": 3,
                },
                {
                    "name": "preserveFormat",
                    "type": "boolean",
                    "label": "Preserve Format",
                    "description": "Maintain the original format while masking",
                    "defaultValue": False,
                    "order": 4,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "targetColumns": [],
            "maskingStrategy": "",
            "maskCharacter": "*",
            "preserveFormat": False,
        }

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
                "import pandas as pd\nimport hashlib\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{masking_py}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, lit, length, repeat, "
                "concat, substring, sha2\n\n"
                "{{masking_snowpark}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        columns = config.get("targetColumns", [])
        masking_strategy = config.get("maskingStrategy", "full-mask")
        mask_char = config.get("maskCharacter", "*")

        # Map frontend strategy values to internal logic
        strategy_map = {
            "full-mask": "full",
            "partial-mask": "partial",
            "hash": "hash",
            "tokenize": "hash",
            "redact": "redact",
        }
        masking_type = strategy_map.get(masking_strategy, "full")

        if language == "sql":
            expressions = []
            for col in columns:
                if masking_type == "full":
                    expr = f"REPEAT('{mask_char}', LEN({col})) AS {col}"
                elif masking_type == "partial":
                    expr = f"CONCAT(LEFT({col}, 1), REPEAT('{mask_char}', LEN({col}) - 2), RIGHT({col}, 1)) AS {col}"
                elif masking_type == "hash":
                    expr = f"SHA2({col}, 256) AS {col}"
                elif masking_type == "redact":
                    expr = f"'[REDACTED]' AS {col}"
                else:
                    expr = f"REPEAT('{mask_char}', LEN({col})) AS {col}"
                expressions.append(expr)
            return {"expressions": ", ".join(expressions) if expressions else "*"}

        elif language == "python":
            lines = []
            for col in columns:
                if masking_type == "full":
                    lines.append(
                        f'    df["{col}"] = df["{col}"].astype(str).apply('
                        f'lambda x: "{mask_char}" * len(x))'
                    )
                elif masking_type == "partial":
                    lines.append(
                        f'    df["{col}"] = df["{col}"].astype(str).apply('
                        f'lambda x: x[0] + "{mask_char}" * (len(x) - 2) + x[-1] if len(x) > 2 else "{mask_char}" * len(x))'
                    )
                elif masking_type == "hash":
                    lines.append(
                        f'    df["{col}"] = df["{col}"].astype(str).apply('
                        f'lambda x: hashlib.sha256(x.encode()).hexdigest())'
                    )
                elif masking_type == "redact":
                    lines.append(f'    df["{col}"] = "[REDACTED]"')
            if not lines:
                lines.append("    pass")
            return {"masking_py": "\n".join(lines) + "\n"}

        elif language == "snowpark":
            lines = []
            for col_name in columns:
                if masking_type == "full":
                    lines.append(
                        f'df = df.with_column("{col_name}", '
                        f'repeat(lit("{mask_char}"), length(col("{col_name}"))))'
                    )
                elif masking_type == "partial":
                    lines.append(
                        f'df = df.with_column("{col_name}", '
                        f'concat(substring(col("{col_name}"), 1, 1), '
                        f'repeat(lit("{mask_char}"), length(col("{col_name}")) - 2), '
                        f'substring(col("{col_name}"), length(col("{col_name}")), 1)))'
                    )
                elif masking_type == "hash":
                    lines.append(
                        f'df = df.with_column("{col_name}", sha2(col("{col_name}"), 256))'
                    )
                elif masking_type == "redact":
                    lines.append(
                        f'df = df.with_column("{col_name}", lit("[REDACTED]"))'
                    )
            return {"masking_snowpark": "\n".join(lines) if lines else "# No columns specified"}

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
        config: dict[str, Any] = {
            "targetColumns": [],
            "maskingStrategy": "full-mask",
            "maskCharacter": "*",
            "preserveFormat": False,
        }
        if language == "sql":
            if "SHA2(" in code.upper():
                config["maskingStrategy"] = "hash"
            elif "[REDACTED]" in code:
                config["maskingStrategy"] = "redact"
            elif "CONCAT(LEFT(" in code.upper():
                config["maskingStrategy"] = "partial-mask"
            for match in re.finditer(r"AS\s+(\w+)", code, re.IGNORECASE):
                config["targetColumns"].append(match.group(1))
        elif language == "python":
            if "hashlib.sha256" in code:
                config["maskingStrategy"] = "hash"
            elif "[REDACTED]" in code:
                config["maskingStrategy"] = "redact"
            elif "x[0]" in code:
                config["maskingStrategy"] = "partial-mask"
            for match in re.finditer(r'df\["(\w+)"\]', code):
                col = match.group(1)
                if col not in config["targetColumns"]:
                    config["targetColumns"].append(col)
        return config
