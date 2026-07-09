# backend/app/services/pipelines/components/kinds/transform/deduplication.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:deduplication")
class DeduplicationComponent(BasePipelineComponent):
    """Deduplication transform — removes duplicate rows by key columns."""

    def get_component_type(self) -> str:
        return "transform-pipeline:deduplication"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Deduplication"

    def get_description(self) -> str:
        return "Remove duplicate rows based on key columns"

    def get_icon(self) -> str:
        return "dedup"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "transformConfig",
                    "type": "transform-config",
                    "label": "Deduplication Configuration",
                    "description": "Configure deduplication keys and strategy",
                    "order": 1,
                    "tableColumns": [
                        {"key": "column", "label": "Key Column", "fieldType": "column-select", "placeholder": "Select column"},
                        {"key": "keepStrategy", "label": "Keep Strategy", "fieldType": "select", "options": [
                            {"label": "First", "value": "first"},
                            {"label": "Last", "value": "last"},
                            {"label": "Min", "value": "min"},
                            {"label": "Max", "value": "max"},
                        ]},
                        {"key": "orderByColumn", "label": "Order By", "fieldType": "column-select", "placeholder": "Select column"},
                    ],
                    "itemLabel": "Dedup Key",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"keyColumns": [], "keepStrategy": "first", "orderByColumn": "", "caseSensitive": True}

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
                "SELECT *\nFROM source_data\nQUALIFY ROW_NUMBER() OVER (\n"
                "  PARTITION BY {{keyColumnsSql}}\n"
                "  ORDER BY {{orderByColumn}}\n) = 1;"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                '    key_columns = [{{keyColumnsPy}}]\n'
                '    keep_rule = "{{keepStrategy}}"\n'
                '    keep_map = {"first": "first", "last": "last"}\n'
                "    return df.drop_duplicates(subset=key_columns, "
                'keep=keep_map.get(keep_rule, "first"))'
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import row_number, col\n"
                "from snowflake.snowpark.window import Window\n\n"
                "w = Window.partition_by({{keyColumnsSql}}).order_by({{orderByColumn}})\n"
                'result = df.with_column("_rn", row_number().over(w))'
                '.filter(col("_rn") == 1).drop("_rn")'
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        # Extract from new transformConfig.items table structure
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []

        # Extract key columns and strategies from items
        key_cols = []
        keep_strategy = "first"
        order_by_column = "1"
        for item in items:
            col = item.get("column", "")
            if col:
                key_cols.append(col)
            ks = item.get("keepStrategy") or item.get("keep_strategy")
            if ks:
                keep_strategy = ks
            obc = item.get("orderByColumn") or item.get("order_by_column")
            if obc:
                order_by_column = obc

        # Fallback to legacy flat config
        if not key_cols:
            key_cols = config.get("keyColumns") or config.get("key_columns", [])
            keep_strategy = config.get("keepStrategy") or config.get("keep_strategy", "first")
            order_by_column = config.get("orderByColumn") or config.get("order_by_column", "") or "1"

        if language == "sql":
            return {
                "keyColumnsSql": ", ".join(f'"{c}"' for c in key_cols) if key_cols else "1",
                "orderByColumn": f'"{order_by_column}"' if order_by_column and order_by_column != "1" else "1",
            }
        elif language == "python":
            return {
                "keyColumnsPy": ", ".join(f'"{c}"' for c in key_cols),
                "keepStrategy": keep_strategy,
            }
        elif language == "snowpark":
            return {
                "keyColumnsSql": ", ".join(f'"{c}"' for c in key_cols) if key_cols else '"1"',
                "orderByColumn": f'"{order_by_column}"' if order_by_column else '"1"',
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
        config: dict[str, Any] = {}
        if language == "sql":
            match = re.search(r"PARTITION BY (.+)", code)
            if match:
                cols = [c.strip() for c in match.group(1).split(",")]
                config["key_columns"] = cols
            order_match = re.search(r"ORDER BY (.+)", code)
            if order_match:
                config["dedup_order"] = order_match.group(1).strip()
        elif language == "python":
            match = re.search(r"key_columns\s*=\s*\[(.+?)\]", code)
            if match:
                cols = [c.strip().strip('"').strip("'") for c in match.group(1).split(",")]
                config["key_columns"] = cols
            keep_match = re.search(r'keep_rule\s*=\s*"(\w+)"', code)
            if keep_match:
                config["keep_rule"] = keep_match.group(1)
        return config


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False, "produces_table_ref": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """Execute deduplication. Runtime-agnostic: delegates SQL to provider."""
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        if not context.input_artifacts:
            return ComponentResult.failed("Deduplication requires input artifacts")

        input_artifact = context.input_artifacts[0]
        is_table_ref = input_artifact.startswith("table_ref::")

        if not is_table_ref:
            # Parquet path — use Polars for local dedup
            return await self._execute_parquet(config, context, input_artifact, node_id, start_time)

        # Runtime path — generate SQL and create staging table
        source_ref = input_artifact.replace("table_ref::", "")

        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        if not source_ref.startswith("(") and not source_ref.startswith('"'):
            source_ref = provider.quote_identifier(source_ref)

        # Generate dedup SQL from config (uses config_to_code which is dialect-aware)
        sql_code = self.config_to_code(config, "sql").rstrip(";")
        # Replace source_data placeholder with actual source
        sql_code = sql_code.replace("source_data", source_ref)

        # Create staging table with deduplicated data
        safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
        staging_name = f"__stage_{context.run_id.replace('-', '')[:8]}_{safe_node}"

        try:
            result = provider.create_staging_table(staging_name, sql_code)
            row_count = result.get("row_count", 0)
            qualified_staging = result.get("table_name", staging_name)
        except Exception as e:
            return ComponentResult.failed(f"Deduplication failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        return ComponentResult.success(
            output_artifacts=[f"table_ref::{qualified_staging}"],
            metrics={"row_count": row_count, "duration_ms": duration_ms, "mode": "runtime_staging"},
        )

    async def _execute_parquet(self, config, context, input_path, node_id, start_time):
        """Dedup on local parquet using Polars."""
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import os, time

        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input not found: {input_path}")

        df = pl.read_parquet(input_path)
        input_rows = len(df)

        # Extract key columns
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []
        key_cols = [it.get("column") for it in items if it.get("column")]
        if not key_cols:
            key_cols = config.get("keyColumns") or config.get("key_columns", [])

        if key_cols:
            existing = [c for c in key_cols if c in df.columns]
            if existing:
                df = df.unique(subset=existing, keep="first")

        output_path = context.output_path(node_id)
        df.write_parquet(output_path, compression="snappy")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={"row_count": len(df), "input_row_count": input_rows, "duration_ms": duration_ms, "mode": "parquet"},
        )
