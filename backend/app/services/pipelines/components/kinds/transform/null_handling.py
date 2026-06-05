# backend/app/services/pipelines/components/kinds/transform/null_handling.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transform-pipeline:null-handling")
class NullHandlingComponent(BasePipelineComponent):
    """Null handling transform — handles null values via drop, fill, or default strategies."""

    def get_component_type(self) -> str:
        return "transform-pipeline:null-handling"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "transform"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Null Handling"

    def get_description(self) -> str:
        return "Handle null values using drop, fill, or default strategies"

    def get_icon(self) -> str:
        return "null-handling"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "transformConfig",
                    "type": "transform-config",
                    "label": "Null Handling Configuration",
                    "description": "Configure null handling rules per column",
                    "order": 1,
                    "tableColumns": [
                        {"key": "column", "label": "Column", "fieldType": "column-select", "placeholder": "Select column"},
                        {"key": "strategy", "label": "Strategy", "fieldType": "select", "options": [
                            {"label": "Drop Rows", "value": "drop"},
                            {"label": "Fill Value", "value": "fill"},
                            {"label": "Default Value", "value": "default"},
                        ]},
                        {"key": "fill_value", "label": "Fill Value", "fieldType": "text", "placeholder": "Value to fill"},
                    ],
                    "itemLabel": "Null Rule",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"strategy": "drop", "columns": [], "fill_value": ""}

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
                "SELECT\n{{column_expressions}}\nFROM source_data\n{{where_clause}};"
            ),
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_body}}"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col, coalesce, lit\n\n"
                "{{snowpark_body}}"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        # Extract from new transformConfig.items table structure
        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []

        # Fallback to legacy flat config
        if not items:
            strategy = config.get("strategy", "drop")
            columns = config.get("columns", [])
            fill_value = config.get("fill_value", "")
            if isinstance(columns, list) and columns:
                items = [{"column": c, "strategy": strategy, "fill_value": fill_value} for c in columns]

        if language == "sql":
            drop_cols = [it.get("column", "") for it in items if it.get("strategy") == "drop" and it.get("column")]
            fill_items = [(it.get("column", ""), it.get("fill_value", "")) for it in items if it.get("strategy") in ("fill", "default") and it.get("column")]

            # For fill/default: use SELECT * REPLACE(...) to keep all columns
            # For drop: use SELECT * with WHERE ... IS NOT NULL
            if fill_items and not drop_cols:
                # Only fill — use REPLACE syntax to keep all columns
                replace_parts = [f'COALESCE("{col}", \'{fv}\') AS "{col}"' for col, fv in fill_items]
                col_exprs = "  * REPLACE(\n  " + ",\n  ".join(replace_parts) + "\n)"
                where_clause = ""
            elif drop_cols and not fill_items:
                # Only drop — SELECT * with WHERE
                col_exprs = "  *"
                where_parts = [f'"{c}" IS NOT NULL' for c in drop_cols]
                where_clause = "WHERE " + " AND ".join(where_parts)
            elif fill_items and drop_cols:
                # Mixed: REPLACE for fills + WHERE for drops
                replace_parts = [f'COALESCE("{col}", \'{fv}\') AS "{col}"' for col, fv in fill_items]
                col_exprs = "  * REPLACE(\n  " + ",\n  ".join(replace_parts) + "\n)"
                where_parts = [f'"{c}" IS NOT NULL' for c in drop_cols]
                where_clause = "WHERE " + " AND ".join(where_parts)
            else:
                col_exprs = "  *"
                where_clause = ""

            return {"column_expressions": col_exprs, "where_clause": where_clause}
        elif language == "python":
            drop_cols = [it.get("column", "") for it in items if it.get("strategy") == "drop" and it.get("column")]
            fill_items = [(it.get("column", ""), it.get("fill_value", "")) for it in items if it.get("strategy") in ("fill", "default") and it.get("column")]

            lines = []
            if drop_cols:
                cols_str = ", ".join(f'"{c}"' for c in drop_cols)
                lines.append(f"    df = df.dropna(subset=[{cols_str}])")
            for col, fv in fill_items:
                lines.append(f'    df["{col}"] = df["{col}"].fillna("{fv}")')
            lines.append("    return df")
            return {"python_body": "\n".join(lines)}
        elif language == "snowpark":
            drop_cols = [it.get("column", "") for it in items if it.get("strategy") == "drop" and it.get("column")]
            fill_items = [(it.get("column", ""), it.get("fill_value", "")) for it in items if it.get("strategy") in ("fill", "default") and it.get("column")]

            parts = ["result = df"]
            if drop_cols:
                conditions = " & ".join(f'col("{c}").is_not_null()' for c in drop_cols)
                parts.append(f"result = result.filter({conditions})")
            for col, fv in fill_items:
                parts.append(f'result = result.with_column("{col}", coalesce(col("{col}"), lit("{fv}")))')
            return {"snowpark_body": "\n".join(parts)}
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
            coalesce_matches = re.findall(r"COALESCE\((\w+),\s*'([^']*)'", code)
            if coalesce_matches:
                config["strategy"] = "fill"
                config["columns"] = [m[0] for m in coalesce_matches]
                config["fill_value"] = coalesce_matches[0][1] if coalesce_matches else ""
            elif "IS NOT NULL" in code:
                config["strategy"] = "drop"
                null_matches = re.findall(r"(\w+)\s+IS NOT NULL", code)
                config["columns"] = null_matches
        elif language == "python":
            if "dropna" in code:
                config["strategy"] = "drop"
            elif "fillna" in code:
                config["strategy"] = "fill"
            col_match = re.search(r"columns\s*=\s*\[(.+?)\]", code)
            if col_match:
                cols = [c.strip().strip('"').strip("'") for c in col_match.group(1).split(",")]
                config["columns"] = cols
        return config


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False, "produces_table_ref": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """Execute null handling. Runtime-agnostic: delegates SQL to provider."""
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        if not context.input_artifacts:
            return ComponentResult.failed("Null Handling requires input artifacts")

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

        # Generate null handling SQL and replace source_data placeholder
        sql_code = self.config_to_code(config, "sql").rstrip(";")
        sql_code = sql_code.replace("source_data", source_ref)

        safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
        staging_name = f"__stage_{context.run_id.replace('-', '')[:8]}_{safe_node}"

        try:
            result = provider.create_staging_table(staging_name, sql_code)
            row_count = result.get("row_count", 0)
            qualified_staging = result.get("table_name", staging_name)
        except Exception as e:
            return ComponentResult.failed(f"Null Handling failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        return ComponentResult.success(
            output_artifacts=[f"table_ref::{qualified_staging}"],
            metrics={"row_count": row_count, "duration_ms": duration_ms, "mode": "runtime_staging"},
        )

    async def _execute_parquet(self, config, context, input_path, node_id, start_time):
        """Handle nulls on local parquet using Polars."""
        from app.pipeline.component_context import ComponentResult
        import polars as pl
        import os, time

        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input not found: {input_path}")

        df = pl.read_parquet(input_path)

        transform_config = config.get("transform_config") or config.get("transformConfig") or {}
        items = transform_config.get("items", []) if isinstance(transform_config, dict) else []
        if not items:
            strategy = config.get("strategy", "drop")
            columns = config.get("columns", [])
            fill_value = config.get("fill_value", "")
            if columns:
                items = [{"column": c, "strategy": strategy, "fill_value": fill_value} for c in columns]

        for item in items:
            col = item.get("column", "")
            strategy = item.get("strategy", "drop")
            fill_value = item.get("fill_value", "")
            if not col or col not in df.columns:
                continue
            if strategy == "drop":
                df = df.filter(pl.col(col).is_not_null())
            elif strategy in ("fill", "default") and fill_value:
                df = df.with_columns(pl.col(col).fill_null(pl.lit(fill_value)).alias(col))

        output_path = context.output_path(node_id)
        df.write_parquet(output_path, compression="snappy")

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={"row_count": len(df), "duration_ms": duration_ms, "mode": "parquet"},
        )
