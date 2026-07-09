# backend/app/services/pipelines/components/kinds/bridge/source_postgresql.py

from __future__ import annotations

import logging
import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("source-table:postgresql")
class SourcePostgreSQLComponent(BasePipelineComponent):
    """Source table component for PostgreSQL connector."""

    def get_component_type(self) -> str:
        return "source-table:postgresql"

    def get_execution_role(self) -> str:
        return "source"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "PostgreSQL Source"

    def get_description(self) -> str:
        return "Read data from a PostgreSQL table"

    def get_icon(self) -> str:
        return "postgresql"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "authMethod",
                    "type": "select",
                    "label": "Authentication Method",
                    "description": "How to authenticate with the source database",
                    "options": [
                        {"label": "Connection String", "value": "connection-string"},
                        {"label": "Service Account", "value": "service-account"},
                        {"label": "OAuth 2.0", "value": "oauth2"},
                    ],
                    "defaultValue": "connection-string",
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "database",
                    "type": "select",
                    "label": "Database",
                    "description": "Select the source database",
                    "options": [],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "schema",
                    "type": "select",
                    "label": "Schema",
                    "description": "Select the schema within the database",
                    "options": [],
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "table",
                    "type": "text",
                    "label": "Table Name",
                    "description": "Name of the source table",
                    "validation": {"required": True, "minLength": 1, "maxLength": 128},
                    "order": 4,
                },
                {
                    "name": "columns",
                    "type": "multi-select",
                    "label": "Columns",
                    "description": "Select columns to include",
                    "options": [],
                    "order": 5,
                },
                {
                    "name": "fetchSize",
                    "type": "number",
                    "label": "Fetch Size",
                    "description": "Number of rows to fetch per batch",
                    "defaultValue": 1000,
                    "validation": {"required": False},
                    "order": 6,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "connector": "postgresql",
            "authMethod": "connection-string",
            "database": "",
            "schema": "",
            "table": "",
            "columns": [],
            "fetchSize": 1000,
        }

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
            "sql": "SELECT {{columns}} FROM {{schema}}.{{table}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        schema = config.get("schema", "")
        table = config.get("table", "")
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"
        return {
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
        config: dict[str, Any] = {"connector": "postgresql"}
        if language == "sql":
            match = re.search(r"FROM\s+(\w+)\.(\w+)", code, re.IGNORECASE)
            if match:
                config["schema"] = match.group(1)
                config["table"] = match.group(2)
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
        Extract data from PostgreSQL source → write Parquet to intermediate area.

        Delegates entirely to the PostgresConnector which handles:
        - ConnectorX (Rust binary protocol → Arrow → Parquet) for high perf
        - Fallback to cursor-based streaming extraction
        - Partitioned parallel reads for large tables

        Config keys expected:
        - connection_id: UUID of the DataSource record (OR inline source_config)
        - source_config: dict with host, port, database, username, password
        - schema_name: source schema
        - table_name: source table
        - batch_size: rows per parquet row group (default 250_000)
        - cursor_column: optional column for partitioned reads
        - custom_query: pre-built extraction SQL (optional)
        - data_selection, data_source_filter, row_limit: UI config for query building
        - mode: "basic" | "advanced"
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.connectors.factory import build_connector
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Resolve source credentials ─────────────────────────────────
        source_config = config.get("source_config")
        connector_type = config.get("connector_type", "postgres")

        if not source_config:
            connection_id = config.get("connection_id")
            if not connection_id:
                return ComponentResult.failed(
                    "PostgreSQL source requires either 'source_config' or 'connection_id' in config"
                )
            try:
                from app.services.pipelines.credential_resolver import resolve_source
                from uuid import UUID
                source_config, connector_type = resolve_source(
                    context.db, UUID(connection_id), context.workspace_id
                )
            except Exception as e:
                return ComponentResult.failed(f"Failed to resolve source credentials: {e}")

        # ── 2. Build connector instance ───────────────────────────────────
        try:
            connector = build_connector(connector_type)
        except Exception as e:
            return ComponentResult.failed(f"Failed to build connector '{connector_type}': {e}")

        # ── 3. Build extraction query ─────────────────────────────────────
        custom_query = config.get("custom_query", "").strip()

        if not custom_query:
            # Use connector's build_extraction_config to construct the query
            ui_config = {
                "mode": config.get("mode", "basic"),
                "schema_name": config.get("schema_name", config.get("schema", "")),
                "table_name": config.get("table_name", config.get("table", "")),
                "data_selection": config.get("data_selection", ""),
                "data_source_filter": config.get("data_source_filter", ""),
                "row_limit": config.get("row_limit", ""),
                "sql_query": config.get("sql_query", ""),
            }
            extraction_config = connector.build_extraction_config(ui_config)
            custom_query = extraction_config.get("custom_query", "")

        if not custom_query:
            return ComponentResult.failed(
                "Could not build extraction query — missing schema_name/table_name or custom_query"
            )

        # Apply dry-run limit
        if context.is_dry_run:
            custom_query = (
                f"SELECT * FROM ({custom_query}) AS __dry_run_limit "
                f"LIMIT {context.dry_run_row_limit}"
            )

        # ── 4. Determine output path ─────────────────────────────────────
        output_path = context.output_path(node_id)

        # ── 5. Extract to Parquet via connector ───────────────────────────
        try:
            batch_size = config.get("batch_size", 250_000)
            cursor_column = config.get("cursor_column")
            partition_num = config.get("partition_num", 1)

            result = connector.extract_to_parquet(
                config=source_config,
                query=custom_query,
                output_path=output_path,
                row_group_size=batch_size,
                partition_column=cursor_column,
                partition_num=partition_num if cursor_column else 1,
            )
        except Exception as e:
            return ComponentResult.failed(f"Extraction failed: {e}")

        # ── 6. Return result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        if result.row_count == 0:
            logger.info(
                "[pg-source] node=%s — extraction returned 0 rows",
                node_id[:8],
            )
            return ComponentResult.success(
                output_artifacts=[output_path],
                metrics={
                    "row_count": 0,
                    "size_bytes": result.size_bytes,
                    "duration_ms": duration_ms,
                    "is_empty": True,
                },
            )

        logger.info(
            "[pg-source] node=%s — extracted %d rows (%d bytes) in %dms",
            node_id[:8], result.row_count, result.size_bytes, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[output_path],
            metrics={
                "row_count": result.row_count,
                "size_bytes": result.size_bytes,
                "duration_ms": duration_ms,
                "file_path": output_path,
                "partitions_used": result.partitions_used,
            },
        )
