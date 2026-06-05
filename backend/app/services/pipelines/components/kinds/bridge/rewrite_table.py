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
        return {"requires_parquet": False, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False}

    async def execute(
        self,
        config: dict[str, Any],
        context: "Any",
    ) -> "Any":
        """
        Rewrite (replace) a target table with incoming data.

        Handles two input types:
        - table_ref:: → uses CREATE OR REPLACE TABLE AS SELECT on the runtime
        - parquet file → stages and loads with schema from parquet

        Config keys expected:
        - database: target database
        - schema: target schema
        - table: target table name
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
            return ComponentResult.failed("Rewrite Table requires input artifacts from upstream")

        input_artifact = context.input_artifacts[0]
        is_table_ref = input_artifact.startswith("table_ref::")

        # ── 2. Build target table reference ───────────────────────────────
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")

        if not table:
            return ComponentResult.failed("Rewrite Table requires 'table' in config")

        # ── 3. Get runtime provider with active session ───────────────────
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to get runtime provider: {e}")

        # Build target using provider
        target_table = provider.build_table_ref(database, schema, table)

        # ── 4. Execute based on artifact type ─────────────────────────────
        if is_table_ref:
            # Data is on the runtime — use CREATE OR REPLACE TABLE AS SELECT
            source_ref = input_artifact.replace("table_ref::", "")
            if not source_ref.startswith("(") and not source_ref.startswith('"'):
                source_ref = provider.quote_identifier(source_ref)

            select_sql = f"SELECT * FROM {source_ref}"

            logger.info(
                "[rewrite-table] node=%s — CREATE OR REPLACE %s FROM %s",
                node_id[:8], target_table, source_ref[:50],
            )

            try:
                provider.insert_into_table(
                    target_table=target_table,
                    select_sql=select_sql,
                    write_mode="overwrite",
                )
            except Exception as e:
                return ComponentResult.failed(f"Rewrite Table failed: {e}")

        else:
            # Parquet file — stage and load (original path)
            if not os.path.exists(input_artifact):
                return ComponentResult.failed(f"Input artifact not found: {input_artifact}")

            stage_name = context.stage_name or f"pipeline_{context.pipeline_id[:8]}_stage"

            try:
                provider.ensure_staging_area(stage_name)
            except Exception as e:
                logger.warning("[rewrite-table] node=%s — stage warning: %s", node_id[:8], e)

            # Stage files
            for artifact_path in context.input_artifacts:
                try:
                    provider.stage_file(
                        local_path=artifact_path,
                        stage_name=stage_name,
                        overwrite=True,
                    )
                except Exception as e:
                    return ComponentResult.failed(f"Failed to stage file: {e}")

            # Recreate table from parquet schema and load data (provider handles DDL + types)
            try:
                provider.recreate_table_from_parquet(
                    target_table=target_table,
                    parquet_path=input_artifact,
                    stage_name=stage_name,
                )
            except Exception as e:
                return ComponentResult.failed(f"Failed to recreate table: {e}")

            # Cleanup
            try:
                provider.cleanup_stage(stage_name)
            except Exception:
                pass
            for artifact_path in context.input_artifacts:
                try:
                    if os.path.exists(artifact_path):
                        os.remove(artifact_path)
                except Exception:
                    pass

        # ── 5. Return result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[rewrite-table] node=%s — replaced %s in %dms",
            node_id[:8], target_table, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[],
            metrics={
                "target_table": target_table,
                "write_mode": "overwrite",
                "duration_ms": duration_ms,
                "mode": "runtime_sql" if is_table_ref else "stage_and_load",
            },
        )
