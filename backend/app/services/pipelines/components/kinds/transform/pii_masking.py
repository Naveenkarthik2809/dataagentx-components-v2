# backend/app/services/pipelines/components/kinds/transform/pii_masking.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:pii-masking")
class PiiMaskingComponent(BasePipelineComponent):
    """PII masking transform — masks personally identifiable information columns."""

    def get_component_type(self) -> str:
        return "transform-pipeline:pii-masking"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "PII Masking"

    def get_description(self) -> str:
        return "Mask personally identifiable information columns using hashing"

    def get_icon(self) -> str:
        return "pii-masking"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "columns", "type": "multi-select", "label": "Columns to Mask", "options": [], "validation": {"required": True}, "order": 1},
                {
                    "name": "mask_type",
                    "type": "string",
                    "required": False,
                    "default": "sha256",
                    "label": "Mask Type",
                    "options": ["sha256", "md5", "redact"],
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"columns": [], "mask_type": "sha256"}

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
                "SELECT\n{{column_expressions}}\nFROM source_data;"
            ),
            "python": (
                "import pandas as pd\nimport hashlib\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_body}}"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, sha2, md5, lit\n\n"
                "{{snowpark_body}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        columns = config.get("columns", [])
        mask_type = config.get("mask_type", "sha256")

        if language == "sql":
            if mask_type == "sha256":
                masked = [f"  SHA2({col}, 256) AS {col}" for col in columns]
            elif mask_type == "md5":
                masked = [f"  MD5({col}) AS {col}" for col in columns]
            else:  # redact
                masked = [f"  '***REDACTED***' AS {col}" for col in columns]
            col_exprs = ",\n".join(masked) if masked else "  *"
            return {"column_expressions": col_exprs}
        elif language == "python":
            if mask_type == "sha256":
                hash_fn = "hashlib.sha256(str(x).encode()).hexdigest()"
            elif mask_type == "md5":
                hash_fn = "hashlib.md5(str(x).encode()).hexdigest()"
            else:  # redact
                hash_fn = "'***REDACTED***'"
            cols_str = ", ".join(f'"{c}"' for c in columns)
            body = (
                f"    columns = [{cols_str}]\n"
                f"    for col in columns:\n"
                f"        df[col] = df[col].apply(lambda x: {hash_fn})\n"
                f"    return df"
            )
            return {"python_body": body}
        elif language == "snowpark":
            if mask_type == "sha256":
                exprs = "\n".join(
                    f'result = result.with_column("{c}", sha2(col("{c}"), 256))'
                    for c in columns
                )
            elif mask_type == "md5":
                exprs = "\n".join(
                    f'result = result.with_column("{c}", md5(col("{c}")))'
                    for c in columns
                )
            else:  # redact
                exprs = "\n".join(
                    f'result = result.with_column("{c}", lit("***REDACTED***"))'
                    for c in columns
                )
            body = f"result = df\n{exprs}" if exprs else "result = df"
            return {"snowpark_body": body}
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
            sha2_matches = re.findall(r"SHA2\((\w+),\s*256\)", code)
            md5_matches = re.findall(r"MD5\((\w+)\)", code)
            redact_matches = re.findall(r"'\*\*\*REDACTED\*\*\*'\s+AS\s+(\w+)", code)
            if sha2_matches:
                config["columns"] = sha2_matches
                config["mask_type"] = "sha256"
            elif md5_matches:
                config["columns"] = md5_matches
                config["mask_type"] = "md5"
            elif redact_matches:
                config["columns"] = redact_matches
                config["mask_type"] = "redact"
        elif language == "python":
            col_match = re.search(r"columns\s*=\s*\[(.+?)\]", code)
            if col_match:
                cols = [c.strip().strip('"').strip("'") for c in col_match.group(1).split(",")]
                config["columns"] = cols
            if "sha256" in code:
                config["mask_type"] = "sha256"
            elif "md5" in code:
                config["mask_type"] = "md5"
            else:
                config["mask_type"] = "redact"
        return config
