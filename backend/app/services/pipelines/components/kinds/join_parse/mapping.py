# backend/app/services/pipelines/components/kinds/join_parse/mapping.py

from __future__ import annotations

import logging
import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component

logger = logging.getLogger(__name__)


@register_component("mapping")
class MappingComponent(BasePipelineComponent):
    """Mapping component — maps columns from source schema to target schema."""

    def get_component_type(self) -> str:
        return "mapping"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "join-parse"

    def get_supported_languages(self) -> list[str]:
        return ["sql", "python", "snowpark"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Mapping"

    def get_description(self) -> str:
        return "Map columns from source schema to target schema"

    def get_icon(self) -> str:
        return "mapping"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "sourceSchema", "type": "text", "label": "Source Schema", "description": "Schema of the source input", "validation": {"required": True}, "order": 1},
                {"name": "targetSchema", "type": "text", "label": "Target Schema", "description": "Schema of the target output", "validation": {"required": True}, "order": 2},
                {"name": "mappings", "type": "key-value-list", "label": "Column Mappings", "description": "Source to target column mappings", "validation": {"required": True}, "order": 3},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "sourceSchema": "",
            "targetSchema": "",
            "mappings": [],
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=True,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "SELECT {{column_mappings}} FROM {{source_schema}}.source_table;",
            "python": (
                "import pandas as pd\n\n\n"
                "def transform(df: pd.DataFrame) -> pd.DataFrame:\n"
                "{{python_mappings}}"
                "    return df"
            ),
            "snowpark": (
                "from snowflake.snowpark.functions import col\n\n"
                "result = df.select({{snowpark_columns}})"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        mapping_config = config.get("mappingConfig", {})
        source_schema = mapping_config.get("sourceSchema", "")
        mappings = mapping_config.get("mappings", [])

        if language == "sql":
            if mappings:
                column_exprs = []
                for m in mappings:
                    source_col = m.get("source", "")
                    target_col = m.get("target", "")
                    if source_col and target_col and source_col != target_col:
                        column_exprs.append(f"{source_col} AS {target_col}")
                    elif source_col:
                        column_exprs.append(source_col)
                column_mappings = ", ".join(column_exprs) if column_exprs else "*"
            else:
                column_mappings = "*"
            return {
                "column_mappings": column_mappings,
                "source_schema": source_schema or "source_schema",
            }
        elif language == "python":
            if mappings:
                lines = []
                rename_map = {}
                select_cols = []
                for m in mappings:
                    source_col = m.get("source", "")
                    target_col = m.get("target", "")
                    if source_col and target_col and source_col != target_col:
                        rename_map[source_col] = target_col
                    if source_col:
                        select_cols.append(source_col)
                if select_cols:
                    lines.append(f'    df = df[{select_cols}]\n')
                if rename_map:
                    lines.append(f'    df = df.rename(columns={rename_map})\n')
                python_mappings = "".join(lines) if lines else "    pass\n"
            else:
                python_mappings = "    pass\n"
            return {"python_mappings": python_mappings}
        elif language == "snowpark":
            if mappings:
                col_exprs = []
                for m in mappings:
                    source_col = m.get("source", "")
                    target_col = m.get("target", "")
                    if source_col and target_col and source_col != target_col:
                        col_exprs.append(f'col("{source_col}").alias("{target_col}")')
                    elif source_col:
                        col_exprs.append(f'col("{source_col}")')
                snowpark_columns = ", ".join(col_exprs) if col_exprs else '"*"'
            else:
                snowpark_columns = '"*"'
            return {"snowpark_columns": snowpark_columns}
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
            mapping_config: dict[str, Any] = {
                "sourceSchema": "",
                "targetSchema": "",
                "mappings": [],
            }
            from_match = re.search(r"FROM\s+(\w+)\.", code, re.IGNORECASE)
            if from_match:
                mapping_config["sourceSchema"] = from_match.group(1)

            select_match = re.search(r"SELECT\s+(.+?)\s+FROM", code, re.IGNORECASE | re.DOTALL)
            if select_match:
                cols_str = select_match.group(1).strip()
                if cols_str != "*":
                    for col_expr in cols_str.split(","):
                        col_expr = col_expr.strip()
                        as_match = re.match(r"(\w+)\s+AS\s+(\w+)", col_expr, re.IGNORECASE)
                        if as_match:
                            mapping_config["mappings"].append({
                                "source": as_match.group(1),
                                "target": as_match.group(2),
                            })
                        else:
                            mapping_config["mappings"].append({
                                "source": col_expr,
                                "target": col_expr,
                            })
            config["mappingConfig"] = mapping_config
        elif language == "python":
            mapping_config = {
                "sourceSchema": "",
                "targetSchema": "",
                "mappings": [],
            }
            rename_match = re.search(r"rename\(columns=(\{[^}]+\})\)", code)
            if rename_match:
                try:
                    import ast
                    rename_dict = ast.literal_eval(rename_match.group(1))
                    for src, tgt in rename_dict.items():
                        mapping_config["mappings"].append({"source": src, "target": tgt})
                except (ValueError, SyntaxError):
                    pass
            config["mappingConfig"] = mapping_config
        elif language == "snowpark":
            mapping_config = {
                "sourceSchema": "",
                "targetSchema": "",
                "mappings": [],
            }
            alias_matches = re.findall(r'col\("(\w+)"\)\.alias\("(\w+)"\)', code)
            for src, tgt in alias_matches:
                mapping_config["mappings"].append({"source": src, "target": tgt})
            col_matches = re.findall(r'col\("(\w+)"\)(?!\.alias)', code)
            for src in col_matches:
                mapping_config["mappings"].append({"source": src, "target": src})
            config["mappingConfig"] = mapping_config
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
        Stage upstream parquet and load into target table with column mapping.

        Flow:
        1. Take upstream parquet as-is (source column names)
        2. Stage to runtime
        3. COPY INTO target table using column mapping in the SQL
           (maps source parquet columns to target table columns)

        Config keys expected:
        - mappingConfig.mappings: list of {source, target} dicts
        - targetDatabase / target_database
        - targetSchema / target_schema
        - targetTable / target_table
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import os
        import time

        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # ── 1. Validate input ─────────────────────────────────────────────
        if not context.input_artifacts:
            return ComponentResult.failed("Mapping requires at least one input artifact")

        input_path = context.input_artifacts[0]

        # ── 2. Extract mapping configuration ──────────────────────────────
        mapping_config = config.get("mappingConfig") or config.get("mapping_config") or {}
        mappings = mapping_config.get("mappings", [])

        if not mappings:
            mappings = config.get("column_mappings") or config.get("column_mapping_pairs") or []

        # Debug: log full config keys to understand what the frontend sends
        logger.info(
            "[mapping] node=%s — config keys: %s",
            node_id[:8], list(config.keys()),
        )
        logger.info(
            "[mapping] node=%s — mappingConfig=%s",
            node_id[:8], mapping_config,
        )
        if not mappings:
            possible_keys = [
                "mappingConfig", "mapping_config", "columnMappings",
                "column_mappings", "columnMappingPairs", "column_mapping_pairs",
                "mappings", "columns", "pairs",
            ]
            for key in possible_keys:
                val = config.get(key)
                if val:
                    logger.info("[mapping] node=%s — found config[%s]=%s", node_id[:8], key, str(val)[:200])

        # ── 3. Detect artifact type: table_ref, stage_ref, or parquet file ────────────
        is_table_ref = input_path.startswith("table_ref::")
        is_stage_ref = input_path.startswith("stage_ref::")

        if is_table_ref:
            # Execute mapping as SQL on the runtime (INSERT INTO ... SELECT col AS target FROM source)
            return await self._execute_on_runtime(config, context, input_path, node_id, mappings, start_time)

        if is_stage_ref:
            # S3 Load upstream — execute COPY INTO from stage to target table
            return await self._execute_copy_from_stage(config, context, input_path, node_id, mappings, start_time)

        # ── Parquet path: stage and load with column mapping ──────────────
        if not os.path.exists(input_path):
            return ComponentResult.failed(f"Input artifact not found: {input_path}")


        # ── 3. Resolve target table ───────────────────────────────────────
        target_database = (
            config.get("targetDatabase") or config.get("target_database") or ""
        )
        target_schema = (
            config.get("targetSchema") or config.get("target_schema") or ""
        )
        target_table = (
            config.get("targetTable") or config.get("target_table") or ""
        )

        if not target_table:
            # No target — pass through parquet for downstream component
            return ComponentResult.success(
                output_artifacts=[input_path],
                metrics={"mode": "pass_through", "reason": "no_target_table"},
            )

        # ── 4. Connect to runtime ─────────────────────────────────────────
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Build target table ref using provider (runtime-agnostic)
        fq_target = provider.build_table_ref(target_database, target_schema, target_table)

        # ── 5. Stage the parquet file ─────────────────────────────────────
        stage_name = context.stage_name or f"pipeline_{context.pipeline_id[:8]}_stage"

        try:
            provider.ensure_staging_area(stage_name)
        except Exception as e:
            logger.warning("[mapping] node=%s — stage warning: %s", node_id[:8], e)

        try:
            provider.stage_file(
                local_path=input_path,
                stage_name=stage_name,
                overwrite=True,
            )
        except Exception as e:
            return ComponentResult.failed(f"Failed to stage parquet: {e}")

        # ── 6. COPY INTO with column mapping ──────────────────────────────
        # Build column mappings for load_from_stage.
        # sourceColumn = column name in the parquet file (original source names)
        # destinationColumn = column name in the target table
        sf_column_mappings = []
        if mappings:
            for m in mappings:
                source_col = m.get("sourceColumn") or m.get("source", "")
                target_col = m.get("targetColumn") or m.get("target", "") or source_col
                if source_col and target_col:
                    sf_column_mappings.append({
                        "sourceColumn": source_col,
                        "destinationColumn": target_col,
                        "mapped": True,
                    })

        # Debug: log parquet columns and mapping details
        import polars as pl
        try:
            parquet_cols = pl.read_parquet_schema(input_path)
            logger.info(
                "[mapping] node=%s — parquet columns: %s",
                node_id[:8], list(parquet_cols.keys()),
            )
        except Exception:
            pass

        logger.info(
            "[mapping] node=%s — sf_column_mappings: %s",
            node_id[:8], sf_column_mappings,
        )
        logger.info(
            "[mapping] node=%s — target_table=%s, stage=%s",
            node_id[:8], fq_target, stage_name,
        )

        try:
            load_result = provider.load_from_stage(
                stage_name=stage_name,
                target_table=fq_target,
                file_format={"type": "PARQUET"},
                options={
                    "column_mappings": sf_column_mappings if sf_column_mappings else [],
                },
            )
        except Exception as e:
            return ComponentResult.failed(f"Failed to load to {fq_target}: {e}")

        # Check if load actually succeeded
        if isinstance(load_result, dict) and load_result.get("status") == "failed":
            error_msg = load_result.get("error", "Unknown load error")
            return ComponentResult.failed(
                f"Failed to load to {fq_target}: {error_msg}"
            )

        # ── 7. Cleanup ────────────────────────────────────────────────────
        try:
            provider.cleanup_stage(stage_name)
        except Exception:
            pass

        # ── 8. Return result ──────────────────────────────────────────────
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        rows_loaded = 0
        if isinstance(load_result, dict):
            rows_loaded = load_result.get("rows_loaded", 0)
        elif hasattr(load_result, "rows_loaded"):
            rows_loaded = load_result.rows_loaded

        logger.info(
            "[mapping] node=%s — loaded %d rows to %s (mappings=%d) in %dms",
            node_id[:8], rows_loaded, fq_target, len(sf_column_mappings), duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[],
            metrics={
                "row_count": rows_loaded,
                "target_table": fq_target,
                "duration_ms": duration_ms,
                "mappings_applied": len(sf_column_mappings),
                "mode": "stage_and_load",
            },
        )

    async def _execute_copy_from_stage(
        self,
        config: dict[str, Any],
        context: "Any",
        stage_ref_artifact: str,
        node_id: str,
        mappings: list,
        start_time: float,
    ) -> "Any":
        """Execute COPY INTO from an S3 stage to the target table with column mapping."""
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time
        import logging

        logger = logging.getLogger(__name__)

        # Parse stage_ref artifact:
        # stage_ref::db.schema.stage/prefix|file_type|credential_id|force|purge|truncate|on_error
        ref_data = stage_ref_artifact.replace("stage_ref::", "")
        parts = ref_data.split("|")
        stage_path    = parts[0] if len(parts) > 0 else ""
        file_type     = parts[1] if len(parts) > 1 else "PARQUET"
        credential_id = parts[2] if len(parts) > 2 else ""
        # Copy options encoded by S3 Load node (fields 3-6)
        artifact_force    = parts[3] == "1" if len(parts) > 3 else False
        artifact_purge    = parts[4] == "1" if len(parts) > 4 else False
        artifact_truncate = parts[5] == "1" if len(parts) > 5 else False
        artifact_on_error = parts[6].strip() if len(parts) > 6 else ""

        # Resolve target table from Mapping node's own config
        target_database = config.get("targetDatabase") or config.get("target_database") or config.get("database", "")
        target_schema = config.get("targetSchema") or config.get("target_schema") or config.get("schema", "")
        target_table = config.get("targetTable") or config.get("target_table") or config.get("table", "")

        if not target_database or not target_schema or not target_table:
            return ComponentResult.failed(
                "Mapping: target database, schema, and table are required"
            )

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Build qualified stage source
        if "/" in stage_path:
            path_parts = stage_path.split("/", 1)
            base = path_parts[0]
            prefix = path_parts[1]
            base_quoted = ".".join(f'"{p}"' for p in base.split("."))
            stage_source = f"@{base_quoted}/{prefix}"
        else:
            stage_source = "@" + ".".join(f'"{p}"' for p in stage_path.split("."))

        target_fqn = f'"{target_database}"."{target_schema}"."{target_table}"'

        # Build COPY INTO with column mappings
        # Extract mappings from mappingConfig or direct mappings list
        if not mappings:
            mapping_config = config.get("mappingConfig") or config.get("mapping_config") or {}
            mappings = mapping_config.get("mappings", [])

        # Resolve copy options early — needed to choose SQL form below
        on_error = artifact_on_error or config.get("onError") or config.get("on_error", "")
        force = artifact_force or config.get("force", False)
        purge = artifact_purge or config.get("purge", False)
        truncate = artifact_truncate or config.get("truncateColumns") or config.get("truncate_columns", False)

        if mappings and file_type in ("PARQUET", "AVRO", "ORC"):
            # Snowflake FORCE = TRUE is silently ignored when using the transformation
            # subquery form (FROM (SELECT ... FROM @stage)).
            # When FORCE is requested, switch to the direct stage form with
            # MATCH_BY_COLUMN_NAME so Snowflake actually reloads the file.
            target_cols = []
            select_exprs = []
            for m in mappings:
                src_col = m.get("sourceColumn") or m.get("source_column", "")
                tgt_col = m.get("targetColumn") or m.get("target_column", "")
                if not src_col or not tgt_col:
                    continue
                target_cols.append(f'"{tgt_col}"')
                select_exprs.append(f'$1:"{src_col}"')

            if target_cols and select_exprs and not force:
                # Normal path: subquery form with explicit column mapping
                target_col_list = ", ".join(target_cols)
                select_list = ", ".join(select_exprs)
                copy_sql = (
                    f"COPY INTO {target_fqn} ({target_col_list})\n"
                    f"FROM (SELECT {select_list} FROM {stage_source})\n"
                    f"FILE_FORMAT = (TYPE = '{file_type}')"
                )
            else:
                # FORCE requested or no valid mappings — direct stage form so FORCE works
                copy_sql = (
                    f"COPY INTO {target_fqn}\n"
                    f"FROM {stage_source}\n"
                    f"FILE_FORMAT = (TYPE = '{file_type}')\n"
                    f"MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE"
                )
        elif mappings and file_type == "CSV":
            # CSV: map by position — columns are in order
            # Use explicit target column list so Snowflake maps positionally
            target_cols = []
            for m in mappings:
                tgt_col = m.get("targetColumn") or m.get("target_column", "")
                if tgt_col:
                    target_cols.append(f'"{tgt_col}"')

            if target_cols:
                target_col_list = ", ".join(target_cols)
                copy_sql = (
                    f"COPY INTO {target_fqn} ({target_col_list})\n"
                    f"FROM {stage_source}\n"
                    f"FILE_FORMAT = (TYPE = 'CSV'"
                )
            else:
                copy_sql = (
                    f"COPY INTO {target_fqn}\n"
                    f"FROM {stage_source}\n"
                    f"FILE_FORMAT = (TYPE = 'CSV'"
                )

            # CSV format options
            skip_header = config.get("skipHeader") or config.get("skip_header", 0)
            if skip_header:
                copy_sql += f", SKIP_HEADER = {skip_header}"
            field_delimiter = config.get("fieldDelimiter") or config.get("field_delimiter", "")
            if field_delimiter and field_delimiter != ",":
                copy_sql += f", FIELD_DELIMITER = '{field_delimiter}'"
            copy_sql += ")"
        else:
            # No mappings — use MATCH_BY_COLUMN_NAME for structured formats
            copy_sql = (
                f"COPY INTO {target_fqn}\n"
                f"FROM {stage_source}\n"
                f"FILE_FORMAT = (TYPE = '{file_type}')"
            )
            if file_type in ("PARQUET", "AVRO", "ORC"):
                copy_sql += "\nMATCH_BY_COLUMN_NAME = CASE_INSENSITIVE"

        # Apply copy options to SQL (on_error/force/purge/truncate resolved earlier)
        if on_error:
            copy_sql += f"\nON_ERROR = '{on_error.upper()}'"
        if force:
            copy_sql += "\nFORCE = TRUE"
        if purge:
            copy_sql += "\nPURGE = TRUE"
        if truncate:
            copy_sql += "\nTRUNCATECOLUMNS = TRUE"

        copy_sql += ";"

        # Resolve credentials via generic credential resolver
        if credential_id and context.db:
            from app.services.pipelines.credential_resolver import (
                resolve_cloud_credential,
                build_credentials_clause,
            )

            creds = resolve_cloud_credential(context.db, credential_id)
            cred_clause = build_credentials_clause(creds)
            if cred_clause:
                copy_sql = copy_sql.replace("FILE_FORMAT =", f"{cred_clause}\nFILE_FORMAT =")

        logger.info("[mapping] node=%s — executing COPY INTO: %s", node_id[:8], copy_sql[:400])

        # Execute
        try:
            # Send heartbeat before long-running query
            try:
                from temporalio import activity as _activity
                _activity.heartbeat(f"Executing COPY INTO for node {node_id[:8]}")
            except Exception:
                pass  # Not in activity context (e.g. direct orchestrator call)

            provider.execute_query(copy_sql)
        except Exception as e:
            return ComponentResult.failed(f"COPY INTO from stage failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)

        # Output: table_ref to the target table for downstream nodes
        output_artifact = f"table_ref::{target_database}.{target_schema}.{target_table}"

        logger.info("[mapping] node=%s — COPY INTO completed in %dms → %s", node_id[:8], duration_ms, target_fqn)

        return ComponentResult.success(
            output_artifacts=[output_artifact],
            metrics={"duration_ms": duration_ms, "mode": "copy_into_from_stage"},
        )

    async def _execute_on_runtime(
        self,
        config: dict[str, Any],
        context: "Any",
        input_artifact: str,
        node_id: str,
        mappings: list[dict],
        start_time: float,
    ) -> "Any":
        """
        Execute mapping as SQL on the runtime using provider methods.

        Uses provider.insert_into_table() for runtime-agnostic execution.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time

        # Extract source table reference
        source_ref = input_artifact.replace("table_ref::", "")

        # Resolve target table
        target_database = config.get("targetDatabase") or config.get("target_database") or ""
        target_schema = config.get("targetSchema") or config.get("target_schema") or ""
        target_table = config.get("targetTable") or config.get("target_table") or ""

        if not target_table:
            return ComponentResult.success(
                output_artifacts=[input_artifact],
                metrics={"mode": "pass_through", "reason": "no_target_table"},
            )

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Quote source ref if it's a staging table name (not already quoted or a subquery)
        if not source_ref.startswith("(") and not source_ref.startswith('"'):
            source_ref = provider.quote_identifier(source_ref)

        # Build fully qualified target using provider
        fq_target = provider.build_table_ref(target_database, target_schema, target_table)

        # Build SELECT with column mapping
        select_exprs = []
        target_cols = []
        for m in mappings:
            source_col = m.get("sourceColumn") or m.get("source", "")
            target_col = m.get("targetColumn") or m.get("target", "") or source_col
            if source_col and target_col:
                quoted_src = provider.quote_identifier(source_col)
                quoted_tgt = provider.quote_identifier(target_col)
                select_exprs.append(f"{quoted_src} AS {quoted_tgt}")
                target_cols.append(quoted_tgt)

        if select_exprs:
            select_sql = f"SELECT {', '.join(select_exprs)} FROM {source_ref}"
        else:
            select_sql = f"SELECT * FROM {source_ref}"
            target_cols = []

        # Execute using provider's insert_into_table
        logger.info("[mapping] node=%s — runtime SQL: INSERT INTO %s ... FROM %s", node_id[:8], fq_target, source_ref[:50])

        try:
            provider.insert_into_table(
                target_table=fq_target,
                select_sql=select_sql,
                target_columns=target_cols if target_cols else None,
                write_mode="append",
            )
        except Exception as e:
            return ComponentResult.failed(f"Mapping SQL failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[mapping] node=%s — executed mapping to %s (mappings=%d) in %dms",
            node_id[:8], fq_target, len(select_exprs), duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=[],
            metrics={
                "target_table": fq_target,
                "duration_ms": duration_ms,
                "mappings_applied": len(select_exprs),
                "mode": "runtime_sql",
            },
        )
