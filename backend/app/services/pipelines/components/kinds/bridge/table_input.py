# backend/app/services/pipelines/components/kinds/bridge/table_input.py

from __future__ import annotations

import logging
import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("table-input")
class TableInputComponent(BasePipelineComponent):
    """Bridge input component — generates SELECT using database, schema, table, columns."""

    def get_component_type(self) -> str:
        return "table-input"

    def get_execution_role(self) -> str:
        return "bridge_input"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Table Input"

    def get_description(self) -> str:
        return "Read data from a warehouse table"

    def get_icon(self) -> str:
        return "table-input"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"database": "", "schema": "", "table": "", "columns": []}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=0,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "SELECT {{columns}} FROM {{database}}.{{schema}}.{{table}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"
        return {
            "database": database,
            "schema": schema,
            "table": table,
            "columns": columns_str,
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
            match = re.search(r"FROM\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE)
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
        return config


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": True}

    async def execute(
        self,
        config: dict[str, Any],
        context: "Any",
    ) -> "Any":
        """
        Read data from a runtime warehouse table → write Parquet to intermediate area.

        Uses the runtime provider to execute a SELECT query on the target warehouse
        (Snowflake, Databricks, etc.) and materializes the result as a local Parquet file.

        Config keys expected:
        - database: target database name
        - schema: target schema name
        - table: table name to read from
        - columns: list of column names (empty = all)
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Build SELECT query from config ─────────────────────────────
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")

        if not table:
            return ComponentResult.failed("Table Input requires 'table' in config")

        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"

        # Build fully qualified table reference
        if database and schema:
            table_ref = f"{database}.{schema}.{table}"
        elif schema:
            table_ref = f"{schema}.{table}"
        else:
            table_ref = table

        query = f"SELECT {columns_str} FROM {table_ref}"

        # Apply dry-run limit
        if context.is_dry_run:
            query = f"{query} LIMIT {context.dry_run_row_limit}"

        # ── 2. Execute query on runtime and write to Parquet ──────────────
        output_path = context.output_path(node_id)

        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)

            # Execute query and get result as rows + columns
            result = provider.execute_query(query)

            # Convert to Polars DataFrame and write Parquet
            import polars as pl

            if hasattr(result, "rows") and hasattr(result, "columns"):
                # Result is a structured object with rows and columns
                rows = result.rows
                col_names = result.columns
            elif isinstance(result, dict):
                rows = result.get("rows", [])
                col_names = result.get("columns", [])
            else:
                # Attempt to treat as list of tuples with description
                rows = result if isinstance(result, list) else []
                col_names = []

            if not rows:
                # Write empty parquet with schema for consistency
                df = pl.DataFrame()
                df.write_parquet(output_path, compression="snappy")
                return ComponentResult.success(
                    output_artifacts=[output_path],
                    metrics={"row_count": 0, "is_empty": True},
                )

            # Build DataFrame from rows
            if col_names and rows:
                if isinstance(rows[0], (list, tuple)):
                    # Columnar transpose
                    columns_data = list(zip(*rows))
                    data = {col_names[i]: list(columns_data[i]) for i in range(len(col_names))}
                    df = pl.DataFrame(data)
                elif isinstance(rows[0], dict):
                    df = pl.DataFrame(rows)
                else:
                    df = pl.DataFrame(rows)
            else:
                df = pl.DataFrame(rows)

            df.write_parquet(output_path, compression="snappy")

        except Exception as e:
            return ComponentResult.failed(f"Table Input query execution failed: {e}")

        # ── 3. Return result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        import os
        size_bytes = os.path.getsize(output_path) if os.path.exists(output_path) else 0

        logger.info(
            "[table-input] node=%s — read %d rows from %s in %dms",
            node_id[:8], len(df), table_ref, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={
                "row_count": len(df),
                "size_bytes": size_bytes,
                "duration_ms": duration_ms,
                "source_table": table_ref,
            },
        )
