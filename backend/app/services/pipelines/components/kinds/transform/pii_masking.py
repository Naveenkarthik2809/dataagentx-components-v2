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
                {
                    "name": "transformConfig",
                    "type": "transform-config",
                    "label": "PII Masking Configuration",
                    "description": "Configure columns to mask and masking strategy",
                    "order": 1,
                    "tableColumns": [
                        {"key": "column", "label": "Column to Mask", "fieldType": "column-select", "placeholder": "Select column"},
                        {"key": "mask_type", "label": "Mask Type", "fieldType": "select", "options": [
                            {"label": "SHA-256 Hash", "value": "sha256"},
                            {"label": "MD5 Hash", "value": "md5"},
                            {"label": "Redact", "value": "redact"},
                        ]},
                    ],
                    "itemLabel": "Masking Rule",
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
                "SELECT * REPLACE(\n{{column_expressions}}\n)\nFROM source_data;"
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
        # Extract columns and mask_type from new transformConfig.items structure
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []

        # Fallback to legacy flat config
        if not items:
            columns = config.get("columns", [])
            mask_type = config.get("mask_type", "sha256")
            if isinstance(columns, list) and columns:
                items = [{"column": c, "mask_type": mask_type} for c in columns]

        if language == "sql":
            masked = []
            for item in items:
                col = item.get("column", "")
                mt = item.get("mask_type", "sha256")
                if not col:
                    continue
                if mt == "sha256":
                    masked.append(f'  SHA2("{col}", 256) AS "{col}"')
                elif mt == "md5":
                    masked.append(f'  MD5("{col}") AS "{col}"')
                else:
                    masked.append(f'  \'***REDACTED***\' AS "{col}"')
            col_exprs = ",\n".join(masked) if masked else "  *"
            return {"column_expressions": col_exprs}
        elif language == "python":
            cols_parts = []
            for item in items:
                col = item.get("column", "")
                mt = item.get("mask_type", "sha256")
                if not col:
                    continue
                if mt == "sha256":
                    hash_fn = "hashlib.sha256(str(x).encode()).hexdigest()"
                elif mt == "md5":
                    hash_fn = "hashlib.md5(str(x).encode()).hexdigest()"
                else:
                    hash_fn = "'***REDACTED***'"
                cols_parts.append(f'    df["{col}"] = df["{col}"].apply(lambda x: {hash_fn})')
            body = "\n".join(cols_parts) + "\n    return df" if cols_parts else "    return df"
            return {"python_body": body}
        elif language == "snowpark":
            exprs_parts = []
            for item in items:
                col = item.get("column", "")
                mt = item.get("mask_type", "sha256")
                if not col:
                    continue
                if mt == "sha256":
                    exprs_parts.append(f'result = result.with_column("{col}", sha2(col("{col}"), 256))')
                elif mt == "md5":
                    exprs_parts.append(f'result = result.with_column("{col}", md5(col("{col}")))')
                else:
                    exprs_parts.append(f'result = result.with_column("{col}", lit("***REDACTED***"))')
            body = "result = df\n" + "\n".join(exprs_parts) if exprs_parts else "result = df"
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


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False, "produces_table_ref": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """Execute PII masking. Runtime-agnostic: delegates SQL to provider."""
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        if not context.input_artifacts:
            return ComponentResult.failed("PII Masking requires input artifacts")

        input_artifact = context.input_artifacts[0]
        is_table_ref = input_artifact.startswith("table_ref::")

        if not is_table_ref:
            return await self._execute_parquet(config, context, input_artifact, node_id, start_time)

        # Runtime path
        source_ref = input_artifact.replace("table_ref::", "")

        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        if not source_ref.startswith("(") and not source_ref.startswith('"'):
            source_ref = provider.quote_identifier(source_ref)

        # Generate masking SQL and replace source_data placeholder
        sql_code = self.config_to_code(config, "sql").rstrip(";")
        sql_code = sql_code.replace("source_data", source_ref)

        safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
        staging_name = f"__stage_{context.run_id.replace('-', '')[:8]}_{safe_node}"

        try:
            result = provider.create_staging_table(staging_name, sql_code)
            row_count = result.get("row_count", 0)
            qualified_staging = result.get("table_name", staging_name)
        except Exception as e:
            return ComponentResult.failed(f"PII Masking failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        return ComponentResult.success(
            output_artifacts=[f"table_ref::{qualified_staging}"],
            metrics={"row_count": row_count, "duration_ms": duration_ms, "mode": "runtime_staging"},
        )

    async def _execute_parquet(self, config, context, input_path, node_id, start_time):
        """Mask PII on local parquet using Polars/hashlib."""
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import hashlib
        import os, time

        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input not found: {input_path}")

        df = pl.read_parquet(input_path)

        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []
        if not items:
            columns = config.get("columns", [])
            mask_type = config.get("mask_type", "sha256")
            items = [{"column": c, "mask_type": mask_type} for c in columns] if columns else []

        for item in items:
            col = item.get("column", "")
            mt = item.get("mask_type", "sha256")
            if not col or col not in df.columns:
                continue
            if mt == "sha256":
                df = df.with_columns(
                    pl.col(col).cast(pl.Utf8).map_elements(
                        lambda x: hashlib.sha256(str(x).encode()).hexdigest(), return_dtype=pl.Utf8
                    ).alias(col)
                )
            elif mt == "md5":
                df = df.with_columns(
                    pl.col(col).cast(pl.Utf8).map_elements(
                        lambda x: hashlib.md5(str(x).encode()).hexdigest(), return_dtype=pl.Utf8
                    ).alias(col)
                )
            else:
                df = df.with_columns(pl.lit("***REDACTED***").alias(col))

        output_path = context.output_path(node_id)
        df.write_parquet(output_path, compression="snappy")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={"row_count": len(df), "duration_ms": duration_ms, "mode": "parquet"},
        )
