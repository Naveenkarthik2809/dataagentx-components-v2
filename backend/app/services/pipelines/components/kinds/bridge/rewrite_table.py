# backend/app/services/pipelines/components/kinds/bridge/rewrite_table.py

from __future__ import annotations

import logging
import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("rewrite-table")
class RewriteTableComponent(BasePipelineComponent):
    """Bridge output component — generates CREATE OR REPLACE TABLE AS SELECT."""

    def get_component_type(self) -> str:
        return "rewrite-table"

    def get_execution_role(self) -> str:
        return "bridge_output"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Rewrite Table"

    def get_description(self) -> str:
        return "Replace a table with the result of a SELECT query"

    def get_icon(self) -> str:
        return "rewrite-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
                {
                    "name": "order_by",
                    "type": "string",
                    "required": False,
                    "default": "",
                    "label": "Order By",
                    "description": "Optional ORDER BY clause, e.g. created_at DESC",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"database": "", "schema": "", "table": "", "columns": [], "order_by": ""}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=1,
            max_outputs=0,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "CREATE OR REPLACE TABLE {{database}}.{{schema}}.{{table}} AS\nSELECT {{columns}} FROM source_data{{order_by_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"
        order_by = (config.get("order_by") or config.get("orderBy") or "").strip()
        order_by_clause = f"\nORDER BY {order_by}" if order_by else ""
        return {
            "database": database,
            "schema": schema,
            "table": table,
            "columns": columns_str,
            "order_by_clause": order_by_clause,
        }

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
            match = re.search(
                r"CREATE\s+OR\s+REPLACE\s+TABLE\s+(\w+)\.(\w+)\.(\w+)",
                code, re.IGNORECASE,
            )
            if match:
                config["database"] = match.group(1)
                config["schema"] = match.group(2)
                config["table"] = match.group(3)
            col_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE)
            if col_match:
                cols_str = col_match.group(1).strip()
                if cols_str != "*":
                    config["columns"] = [c.strip() for c in cols_str.split(",")]
                else:
                    config["columns"] = []
            order_match = re.search(r"ORDER\s+BY\s+(.+?)(?:;|\s*$)", code, re.IGNORECASE)
            config["order_by"] = order_match.group(1).strip() if order_match else ""
        return config


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": True, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False}

    async def execute(
        self,
        config: dict[str, Any],
        context: "Any",
    ) -> "Any":
        """
        Load upstream Parquet file(s) into target table with CREATE OR REPLACE semantics.

        Stages parquet files, then bulk loads with overwrite mode — the target table
        is completely replaced with the new data.

        Config keys expected:
        - database: target database
        - schema: target schema
        - table: target table name
        - columns: optional list of target columns
        - order_by: optional ORDER BY clause
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time
        import os

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Validate input ─────────────────────────────────────────────
        if not context.input_artifacts:
            return ComponentResult.failed("Rewrite Table requires input artifacts (parquet files) from upstream")

        for artifact in context.input_artifacts:
            if not os.path.exists(artifact):
                return ComponentResult.failed(f"Input artifact not found: {artifact}")

        # ── 2. Build target table reference ───────────────────────────────
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")

        if not table:
            return ComponentResult.failed("Rewrite Table requires 'table' in config")

        if database and schema:
            target_table = f"{database}.{schema}.{table}"
        elif schema:
            target_table = f"{schema}.{table}"
        else:
            target_table = table

        # ── 3. Get runtime provider with active session ───────────────────
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to get runtime provider: {e}")

        # ── 4. Ensure staging area ────────────────────────────────────────
        stage_name = context.stage_name or f"pipeline_{context.pipeline_id[:8]}_stage"

        try:
            provider.ensure_staging_area(stage_name)
        except Exception as e:
            logger.warning("[rewrite-table] node=%s — stage creation warning: %s", node_id[:8], e)

        # ── 5. Stage all input parquet files ──────────────────────────────
        staged_files = []
        total_size = 0
        for artifact_path in context.input_artifacts:
            try:
                file_name = os.path.basename(artifact_path)
                provider.stage_file(
                    local_path=artifact_path,
                    stage_name=stage_name,
                    overwrite=True,
                )
                staged_files.append(file_name)
                total_size += os.path.getsize(artifact_path)
            except Exception as e:
                return ComponentResult.failed(f"Failed to stage file {artifact_path}: {e}")

        # ── 6. Load from stage to target table (overwrite mode) ───────────
        # Rewrite = DROP + CREATE table from parquet schema, then load all data.
        # The target table is completely replaced with parquet columns and data.
        try:
            import polars as pl

            # Read parquet to get column names and build CREATE TABLE
            input_path = context.input_artifacts[0]
            df_schema = pl.read_parquet_schema(input_path)

            # Build column definitions from parquet schema
            type_map = {
                pl.Int8: "NUMBER", pl.Int16: "NUMBER", pl.Int32: "NUMBER",
                pl.Int64: "NUMBER", pl.UInt8: "NUMBER", pl.UInt16: "NUMBER",
                pl.UInt32: "NUMBER", pl.UInt64: "NUMBER",
                pl.Float32: "FLOAT", pl.Float64: "FLOAT",
                pl.Boolean: "BOOLEAN",
                pl.Date: "DATE",
                pl.Datetime: "TIMESTAMP_NTZ", pl.Duration: "VARCHAR",
                pl.Time: "TIME",
                pl.Utf8: "VARCHAR", pl.String: "VARCHAR",
                pl.Binary: "BINARY",
            }

            col_defs = []
            for col_name, col_type in df_schema.items():
                sf_type = type_map.get(col_type, "VARCHAR")
                col_defs.append(f'"{col_name}" {sf_type}')

            # DROP and CREATE the target table with parquet schema
            drop_sql = f"DROP TABLE IF EXISTS {target_table}"
            create_sql = f"CREATE TABLE {target_table} ({', '.join(col_defs)})"

            provider.execute_query(drop_sql)
            provider.execute_query(create_sql)

            logger.info(
                "[rewrite-table] node=%s — recreated %s with %d columns",
                node_id[:8], target_table, len(col_defs),
            )

            # Now load data using MATCH_BY_COLUMN_NAME
            load_result = provider.load_from_stage(
                stage_name=stage_name,
                target_table=target_table,
                file_format={"type": "PARQUET"},
                options={},
            )
        except Exception as e:
            return ComponentResult.failed(f"Failed to load from stage to {target_table}: {e}")

        # ── 7. Cleanup staged files ───────────────────────────────────────
        try:
            provider.cleanup_stage(stage_name)
        except Exception:
            pass

        # ── 8. Cleanup local intermediate files ───────────────────────────
        for artifact_path in context.input_artifacts:
            try:
                if os.path.exists(artifact_path):
                    os.remove(artifact_path)
            except Exception:
                pass

        # ── 9. Return result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        rows_loaded = 0
        if isinstance(load_result, dict):
            rows_loaded = load_result.get("rows_loaded", 0)
        elif hasattr(load_result, "rows_loaded"):
            rows_loaded = load_result.rows_loaded

        logger.info(
            "[rewrite-table] node=%s — replaced %s with %d rows in %dms",
            node_id[:8], target_table, rows_loaded, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[],  # Sink — no downstream parquet
            metrics={
                "rows_loaded": rows_loaded,
                "target_table": target_table,
                "write_mode": "overwrite",
                "staged_files": len(staged_files),
                "total_size_bytes": total_size,
                "duration_ms": duration_ms,
            },
        )
