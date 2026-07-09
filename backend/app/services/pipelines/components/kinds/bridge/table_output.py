# backend/app/services/pipelines/components/kinds/bridge/table_output.py

from __future__ import annotations

import logging
import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("table-output")
class TableOutputComponent(BasePipelineComponent):
    """Bridge output component — writes data to a target table on the runtime."""

    def get_component_type(self) -> str:
        return "table-output"

    def get_execution_role(self) -> str:
        return "bridge_output"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Table Output"

    def get_description(self) -> str:
        return "Write data to a warehouse table"

    def get_icon(self) -> str:
        return "table-output"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "warehouse", "type": "string", "required": False, "label": "Warehouse"},
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "write_mode", "type": "string", "required": False, "default": "insert",
                 "label": "Write Mode", "options": ["insert", "merge", "truncate"]},
                {"name": "columns", "type": "array", "required": False, "default": [], "label": "Columns"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "warehouse": "",
            "database": "",
            "schema": "",
            "table": "",
            "write_mode": "insert",
            "columns": [],
        }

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
            "sql": "{{statement}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")
        write_mode = config.get("write_mode", "insert")
        columns = config.get("columns", [])
        columns_str = ", ".join(columns) if columns else "*"

        target = f"{database}.{schema}.{table}"

        if write_mode == "merge":
            statement = (
                f"MERGE INTO {target} AS target\n"
                f"USING source_data AS source\n"
                f"ON target.id = source.id\n"
                f"WHEN MATCHED THEN UPDATE SET {columns_str}\n"
                f"WHEN NOT MATCHED THEN INSERT ({columns_str}) VALUES ({columns_str});"
            )
        elif write_mode == "truncate":
            statement = (
                f"TRUNCATE TABLE {target};\n"
                f"INSERT INTO {target} ({columns_str})\nSELECT {columns_str} FROM source_data;"
            )
        else:
            statement = (
                f"INSERT INTO {target} ({columns_str})\nSELECT {columns_str} FROM source_data;"
            )

        return {"statement": statement}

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
            if "MERGE INTO" in code.upper():
                config["write_mode"] = "merge"
                match = re.search(r"MERGE\s+INTO\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE)
            elif "TRUNCATE" in code.upper():
                config["write_mode"] = "truncate"
                match = re.search(r"TRUNCATE\s+TABLE\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE)
            else:
                config["write_mode"] = "insert"
                match = re.search(r"INSERT\s+INTO\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE)

            if match:
                config["database"] = match.group(1)
                config["schema"] = match.group(2)
                config["table"] = match.group(3)

            col_match = re.search(r"INSERT\s+INTO\s+\S+\s*\((.+?)\)", code, re.IGNORECASE)
            if col_match:
                cols_str = col_match.group(1).strip()
                if cols_str != "*":
                    config["columns"] = [c.strip() for c in cols_str.split(",")]
                else:
                    config["columns"] = []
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
        Load data into the target table. Handles two input types:

        - table_ref:: → data is already on runtime, use provider.insert_into_table()
        - parquet file → stage file, then provider.load_from_stage()

        Fully runtime-agnostic — all SQL dialect handled by the provider.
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
            return ComponentResult.failed("Table Output requires input artifacts from upstream")

        input_artifact = context.input_artifacts[0]
        is_table_ref = input_artifact.startswith("table_ref::")

        # ── 2. Resolve target table config ────────────────────────────────
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")

        if not table:
            return ComponentResult.failed("Table Output requires 'table' in config")

        write_mode = config.get("write_mode") or config.get("writeMode") or "append"

        # ── 3. Connect to runtime ─────────────────────────────────────────
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Build target table reference using provider (runtime-agnostic quoting)
        target_table = provider.build_table_ref(database, schema, table)

        # ── 4. Execute based on artifact type ─────────────────────────────
        if is_table_ref:
            # Data is on the runtime — use provider.insert_into_table()
            source_ref = input_artifact.replace("table_ref::", "")
            if not source_ref.startswith("(") and not source_ref.startswith('"'):
                source_ref = provider.quote_identifier(source_ref)

            # Build SELECT with column mapping if configured
            column_mappings = self._resolve_column_mappings(config)
            if column_mappings:
                select_exprs = [
                    f"{provider.quote_identifier(m['source'])} AS {provider.quote_identifier(m['target'])}"
                    for m in column_mappings
                ]
                target_cols = [provider.quote_identifier(m["target"]) for m in column_mappings]
                select_sql = f"SELECT {', '.join(select_exprs)} FROM {source_ref}"
            else:
                select_sql = f"SELECT * FROM {source_ref}"
                target_cols = None

            logger.info(
                "[table-output] node=%s — %s INTO %s (mode=%s, mappings=%d)",
                node_id[:8], write_mode.upper(), target_table,
                write_mode, len(column_mappings),
            )

            try:
                provider.insert_into_table(
                    target_table=target_table,
                    select_sql=select_sql,
                    target_columns=target_cols,
                    write_mode=write_mode,
                )
            except Exception as e:
                return ComponentResult.failed(f"Table Output failed: {e}")

        else:
            # Parquet file — stage and load via provider
            for artifact in context.input_artifacts:
                if not os.path.exists(artifact):
                    return ComponentResult.failed(f"Input artifact not found: {artifact}")

            stage_name = context.stage_name or f"pipeline_{context.pipeline_id[:8]}_stage"

            try:
                provider.ensure_staging_area(stage_name)
            except Exception as e:
                logger.warning("[table-output] node=%s — stage warning: %s", node_id[:8], e)

            # Stage all parquet files
            for artifact_path in context.input_artifacts:
                try:
                    provider.stage_file(
                        local_path=artifact_path,
                        stage_name=stage_name,
                        overwrite=True,
                    )
                except Exception as e:
                    return ComponentResult.failed(f"Failed to stage file: {e}")

            # Load from stage using provider with column mappings
            column_mappings = self._resolve_column_mappings(config)
            options: dict[str, Any] = {}
            if column_mappings:
                options["column_mappings"] = [
                    {"sourceColumn": m["source"], "destinationColumn": m["target"], "mapped": True}
                    for m in column_mappings
                ]

            try:
                load_result = provider.load_from_stage(
                    stage_name=stage_name,
                    target_table=provider.build_table_ref(database, schema, table).replace('"', ''),
                    file_format={"type": "PARQUET"},
                    options=options,
                )
            except Exception as e:
                return ComponentResult.failed(f"Failed to load to {target_table}: {e}")

            # Check load status
            if isinstance(load_result, dict) and load_result.get("status") == "failed":
                return ComponentResult.failed(
                    f"Load failed: {load_result.get('error', 'Unknown')}"
                )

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

            logger.info(
                "[table-output] node=%s — staged and loaded to %s",
                node_id[:8], target_table,
            )

        # ── 5. Return result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[table-output] node=%s — completed to %s (mode=%s) in %dms",
            node_id[:8], target_table, write_mode, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[],
            metrics={
                "target_table": target_table,
                "write_mode": write_mode,
                "duration_ms": duration_ms,
                "mode": "runtime_sql" if is_table_ref else "stage_and_load",
            },
        )

    @staticmethod
    def _resolve_column_mappings(config: dict[str, Any]) -> list[dict[str, str]]:
        """
        Resolve column mappings from config.

        Supports multiple config formats:
        - column_mapping_pairs / columnMappingPairs: [{source, target}, ...]
        - columns: ["col1", "col2"] (same name source and target)
        - mappingConfig.mappings: [{sourceColumn, targetColumn}, ...]

        Returns list of {"source": ..., "target": ...} dicts.
        """
        # Explicit pairs
        pairs = config.get("column_mapping_pairs") or config.get("columnMappingPairs") or []
        if pairs:
            return [
                {"source": p.get("source", ""), "target": p.get("target", "") or p.get("source", "")}
                for p in pairs if p.get("source")
            ]

        # From mappingConfig (if table-output has one)
        mapping_config = config.get("mappingConfig") or config.get("mapping_config") or {}
        mappings = mapping_config.get("mappings", [])
        if mappings:
            return [
                {
                    "source": m.get("sourceColumn") or m.get("source", ""),
                    "target": m.get("targetColumn") or m.get("target", "") or m.get("sourceColumn") or m.get("source", ""),
                }
                for m in mappings if m.get("sourceColumn") or m.get("source")
            ]

        # Column list (same name for source and target)
        columns = config.get("columns", [])
        if columns:
            if isinstance(columns, str):
                columns = [c.strip() for c in columns.split(",") if c.strip()]
            result = []
            for col in columns:
                col_name = col if isinstance(col, str) else col.get("name", "")
                if col_name:
                    result.append({"source": col_name, "target": col_name})
            return result

        return []
