# backend/app/services/pipelines/components/kinds/bridge/s3_load.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("s3-load")
class S3LoadComponent(BasePipelineComponent):
    """Bridge load component — generates COPY INTO statement for S3 data loading."""

    def get_component_type(self) -> str:
        return "s3-load"

    def get_execution_role(self) -> str:
        return "s3_load"

    def get_category(self) -> str:
        return "bridge"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "S3 Load"

    def get_description(self) -> str:
        return "Load data from S3 into a warehouse table using COPY INTO"

    def get_icon(self) -> str:
        return "s3-load"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "table", "type": "string", "required": True, "label": "Table"},
                {"name": "stage_name", "type": "string", "required": True, "label": "Stage Name"},
                {"name": "s3_prefix", "type": "string", "required": False, "default": "",
                 "label": "S3 Prefix"},
                {"name": "pattern", "type": "string", "required": False, "default": "",
                 "label": "File Pattern"},
                {"name": "file_type", "type": "string", "required": False, "default": "CSV",
                 "label": "File Type", "options": ["CSV", "JSON", "PARQUET", "AVRO", "ORC"]},
                {"name": "compression", "type": "string", "required": False, "default": "AUTO",
                 "label": "Compression", "options": ["AUTO", "GZIP", "BZ2", "BROTLI", "ZSTD", "NONE"]},
                {"name": "skip_header", "type": "integer", "required": False, "default": 0,
                 "label": "Skip Header"},
                {"name": "field_delimiter", "type": "string", "required": False, "default": ",",
                 "label": "Field Delimiter"},
                {"name": "record_delimiter", "type": "string", "required": False, "default": "\\n",
                 "label": "Record Delimiter"},
                {"name": "on_error", "type": "string", "required": False, "default": "ABORT_STATEMENT",
                 "label": "On Error",
                 "options": ["ABORT_STATEMENT", "CONTINUE", "SKIP_FILE"]},
                {"name": "purge", "type": "boolean", "required": False, "default": False,
                 "label": "Purge After Load"},
                {"name": "force", "type": "boolean", "required": False, "default": False,
                 "label": "Force Reload"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "database": "",
            "schema": "",
            "table": "",
            "stage_name": "",
            "s3_prefix": "",
            "pattern": "",
            "file_type": "CSV",
            "compression": "AUTO",
            "skip_header": 0,
            "field_delimiter": ",",
            "record_delimiter": "\\n",
            "on_error": "ABORT_STATEMENT",
            "purge": False,
            "force": False,
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
            max_inputs=0,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "{{copy_statement}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table = config.get("table", "")
        stage_name = config.get("stage_name", "")
        s3_prefix = config.get("s3_prefix", "")
        pattern = config.get("pattern", "")
        file_type = config.get("file_type", "CSV")
        compression = config.get("compression", "AUTO")
        skip_header = config.get("skip_header", 0)
        field_delimiter = config.get("field_delimiter", ",")
        record_delimiter = config.get("record_delimiter", "\\n")
        on_error = config.get("on_error", "ABORT_STATEMENT")
        purge = config.get("purge", False)
        force = config.get("force", False)

        target = f"{database}.{schema}.{table}"
        source = f"@{stage_name}"
        if s3_prefix:
            source = f"{source}/{s3_prefix}"

        # Build file format options
        format_options = [f"TYPE = '{file_type}'"]
        if compression and compression != "AUTO":
            format_options.append(f"COMPRESSION = '{compression}'")
        if file_type == "CSV":
            if skip_header:
                format_options.append(f"SKIP_HEADER = {skip_header}")
            if field_delimiter and field_delimiter != ",":
                format_options.append(f"FIELD_DELIMITER = '{field_delimiter}'")
            if record_delimiter and record_delimiter != "\\n":
                format_options.append(f"RECORD_DELIMITER = '{record_delimiter}'")

        file_format_str = ", ".join(format_options)

        # Build copy options
        copy_options = []
        if on_error and on_error != "ABORT_STATEMENT":
            copy_options.append(f"ON_ERROR = '{on_error}'")
        if purge:
            copy_options.append("PURGE = TRUE")
        if force:
            copy_options.append("FORCE = TRUE")

        # Build COPY INTO statement
        lines = [f"COPY INTO {target}"]
        lines.append(f"FROM '{source}'")
        lines.append(f"CREDENTIALS = (AWS_KEY_ID = '{{{{AWS_KEY_ID}}}}' AWS_SECRET_KEY = '{{{{AWS_SECRET_KEY}}}}')")
        if pattern:
            lines.append(f"PATTERN = '{pattern}'")
        lines.append(f"FILE_FORMAT = ({file_format_str})")
        if copy_options:
            lines.append(" ".join(copy_options))
        lines[-1] += ";"

        copy_statement = "\n".join(lines)
        return {"copy_statement": copy_statement}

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
            # Extract target table
            target_match = re.search(
                r"COPY\s+INTO\s+(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE
            )
            if target_match:
                config["database"] = target_match.group(1)
                config["schema"] = target_match.group(2)
                config["table"] = target_match.group(3)

            # Extract stage/source
            from_match = re.search(r"FROM\s+'@([^']+)'", code, re.IGNORECASE)
            if from_match:
                source_path = from_match.group(1)
                if "/" in source_path:
                    parts = source_path.split("/", 1)
                    config["stage_name"] = parts[0]
                    config["s3_prefix"] = parts[1]
                else:
                    config["stage_name"] = source_path

            # Extract pattern
            pattern_match = re.search(r"PATTERN\s*=\s*'([^']+)'", code, re.IGNORECASE)
            if pattern_match:
                config["pattern"] = pattern_match.group(1)

            # Extract file type
            type_match = re.search(r"TYPE\s*=\s*'(\w+)'", code, re.IGNORECASE)
            if type_match:
                config["file_type"] = type_match.group(1).upper()

            # Extract compression
            comp_match = re.search(r"COMPRESSION\s*=\s*'(\w+)'", code, re.IGNORECASE)
            if comp_match:
                config["compression"] = comp_match.group(1).upper()

            # Extract on_error
            error_match = re.search(r"ON_ERROR\s*=\s*'(\w+)'", code, re.IGNORECASE)
            if error_match:
                config["on_error"] = error_match.group(1).upper()

            # Extract purge
            if re.search(r"PURGE\s*=\s*TRUE", code, re.IGNORECASE):
                config["purge"] = True

            # Extract force
            if re.search(r"FORCE\s*=\s*TRUE", code, re.IGNORECASE):
                config["force"] = True

        return config

    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute S3 Load — validates stage access and produces a stage_ref artifact
        so the downstream Mapping node can build the COPY INTO statement.

        S3 Load doesn't write to a target table directly — it provides the stage
        reference and file format metadata for the Mapping node to consume.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time
        import logging

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # Resolve config keys (frontend uses camelCase)
        stage_name = config.get("stageName") or config.get("stage_name", "")
        stage_database = config.get("stageDatabase") or config.get("database", "")
        stage_schema = config.get("stageSchema") or config.get("schema", "")
        s3_prefix = config.get("s3Prefix") or config.get("s3_prefix", "")
        file_type = config.get("fileType") or config.get("file_type", "PARQUET")
        credential_id = config.get("credentialId") or config.get("credential_id", "")

        if not stage_name:
            return ComponentResult.failed("S3 Load: stage name is required")

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Validate stage exists by listing files
        qualified_stage = f'@"{stage_database}"."{stage_schema}"."{stage_name}"'
        if s3_prefix:
            qualified_stage += f"/{s3_prefix}"

        try:
            list_sql = f"LIST {qualified_stage}"
            logger.info("[s3-load] node=%s — validating stage: %s", node_id[:8], list_sql)
            result = provider.execute_query(list_sql)
            # Count files found
            file_count = len(result) if isinstance(result, list) else 0
            logger.info("[s3-load] node=%s — stage valid, %d files found", node_id[:8], file_count)
        except Exception as e:
            return ComponentResult.failed(f"S3 Load: stage validation failed — {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)

        # Produce a stage_ref artifact for downstream Mapping node
        # Format: stage_ref::database.schema.stage_name/prefix|file_type|credential_id
        stage_ref = f"{stage_database}.{stage_schema}.{stage_name}"
        if s3_prefix:
            stage_ref += f"/{s3_prefix}"
        artifact = f"stage_ref::{stage_ref}|{file_type}|{credential_id}"
        output_artifacts = [artifact]

        logger.info("[s3-load] node=%s — completed in %dms → %s", node_id[:8], duration_ms, stage_ref)

        return ComponentResult.success(
            output_artifacts=output_artifacts,
            metrics={
                "duration_ms": duration_ms,
                "mode": "stage_validation",
                "file_count": file_count,
                "stage": qualified_stage,
            },
        )
