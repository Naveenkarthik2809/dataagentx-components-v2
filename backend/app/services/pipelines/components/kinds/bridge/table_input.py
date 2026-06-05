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
        return {"produces_parquet": False, "produces_table_ref": True}

    async def execute(
        self,
        config: dict[str, Any],
        context: "Any",
    ) -> "Any":
        """
        Return a table reference for downstream components to use.

        Table Input reads from a table already on the runtime — no extraction needed.
        It passes the fully qualified table reference as an artifact so downstream
        components (Filter, Mapping, Table Output) can operate on it directly.

        Output artifact format: "table_ref::<DATABASE>.<SCHEMA>.<TABLE>"
        Downstream components detect the "table_ref::" prefix and use SQL on the
        runtime instead of reading a local parquet file.

        Config keys expected:
        - database: database name
        - schema: schema name
        - table: table name
        - columns: column selection (stored for downstream use)
        """
        from app.pipeline.component_context import ComponentResult
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Resolve table reference ────────────────────────────────────
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")

        if not table:
            return ComponentResult.failed("Table Input requires 'table' in config")

        # Build fully qualified table reference (quoted to preserve case)
        def _quote(name: str) -> str:
            if not name:
                return name
            if name.startswith('"') and name.endswith('"'):
                return name
            return f'"{name}"'

        if database and schema:
            table_ref = f"{_quote(database)}.{_quote(schema)}.{_quote(table)}"
        elif schema:
            table_ref = f"{_quote(schema)}.{_quote(table)}"
        else:
            table_ref = _quote(table)

        # Handle columns config
        columns = config.get("columns", [])
        if isinstance(columns, str):
            columns = [c.strip() for c in columns.split(",") if c.strip()]
        elif isinstance(columns, list):
            columns = [c.strip() for c in columns if c and str(c).strip()]
        else:
            columns = []

        duration_ms = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[table-input] node=%s — table_ref=%s columns=%s",
            node_id[:8], table_ref, columns or "*",
        )

        # ── 2. Return table reference as artifact ─────────────────────────
        # Format: "table_ref::<fully_qualified_table>"
        # Downstream components detect this prefix and execute SQL on runtime
        # instead of reading local parquet.
        artifact = f"table_ref::{table_ref}"

        return ComponentResult.success(
            output_artifacts=[artifact],
            metrics={
                "duration_ms": duration_ms,
                "source_table": table_ref,
                "columns": columns,
            },
            metadata={
                "artifact_type": "table_ref",
                "table_ref": table_ref,
                "columns": columns,
            },
        )
