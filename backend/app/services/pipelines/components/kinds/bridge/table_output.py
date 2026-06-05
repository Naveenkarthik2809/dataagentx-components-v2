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
    """Bridge output component — generates INSERT/MERGE with write_mode."""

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
            # Default: insert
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
            # Detect write mode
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
        return {"requires_parquet": True, "min_inputs": 1}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False}

    async def execute(
        self,
        config: dict[str, Any],
        context: "Any",
    ) -> "Any":
        """
        Load upstream Parquet file(s) into the target warehouse table.

        Stages parquet files to the runtime's staging area, then bulk loads
        into the target table using the runtime provider's native COPY mechanism.

        Config keys expected:
        - database: target database
        - schema: target schema
        - table: target table name
        - write_mode: "insert" | "merge" | "truncate" (default: "insert")
        - columns: optional list of target columns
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
            return ComponentResult.failed("Table Output requires input artifacts (parquet files) from upstream")

        # Validate all input files exist
        for artifact in context.input_artifacts:
            if not os.path.exists(artifact):
                return ComponentResult.failed(f"Input artifact not found: {artifact}")

        # ── 2. Build target table reference ───────────────────────────────
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")

        if not table:
            return ComponentResult.failed("Table Output requires 'table' in config")

        if database and schema:
            target_table = f"{database}.{schema}.{table}"
        elif schema:
            target_table = f"{schema}.{table}"
        else:
            target_table = table

        write_mode = config.get("write_mode") or config.get("writeMode") or "insert"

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
            logger.warning("[table-output] node=%s — stage creation warning: %s", node_id[:8], e)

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

        # ── 6. Load from stage to target table ────────────────────────────
        try:
            # Build column mappings for COPY INTO.
            # Maps parquet source columns to target table columns.
            # column_mapping_pairs format: [{source: "src_col", target: "tgt_col"}, ...]
            column_mapping_pairs = (
                config.get("column_mapping_pairs")
                or config.get("columnMappingPairs")
                or []
            )
            configured_columns = config.get("columns", [])

            sf_column_mappings = []
            if column_mapping_pairs:
                # Explicit source → target mapping
                for pair in column_mapping_pairs:
                    src = pair.get("source", "")
                    tgt = pair.get("target", "") or src
                    if src and tgt:
                        sf_column_mappings.append({
                            "sourceColumn": src,
                            "destinationColumn": tgt,
                            "mapped": True,
                        })
            elif configured_columns:
                # Column list (same name source and target)
                for col in configured_columns:
                    col_name = col if isinstance(col, str) else col.get("name", "")
                    if col_name:
                        sf_column_mappings.append({
                            "sourceColumn": col_name,
                            "destinationColumn": col_name,
                            "mapped": True,
                        })

            load_result = provider.load_from_stage(
                stage_name=stage_name,
                target_table=target_table,
                file_format={"type": "PARQUET"},
                options={
                    "column_mappings": sf_column_mappings if sf_column_mappings else [],
                },
            )
        except Exception as e:
            return ComponentResult.failed(f"Failed to load from stage to {target_table}: {e}")

        # ── 7. Cleanup staged files ───────────────────────────────────────
        try:
            provider.cleanup_stage(stage_name)
        except Exception:
            pass  # Non-critical — files will be overwritten on next run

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
            "[table-output] node=%s — loaded %d rows to %s (mode=%s) in %dms",
            node_id[:8], rows_loaded, target_table, write_mode, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[],  # Sink — no downstream parquet
            metrics={
                "rows_loaded": rows_loaded,
                "target_table": target_table,
                "write_mode": write_mode,
                "staged_files": len(staged_files),
                "total_size_bytes": total_size,
                "duration_ms": duration_ms,
            },
        )
