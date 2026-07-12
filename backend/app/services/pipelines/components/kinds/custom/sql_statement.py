# backend/app/services/pipelines/components/kinds/custom/sql_statement.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:sql-statement")
class SqlStatementComponent(BasePipelineComponent):
    """SQL Statement — executes a custom SQL statement."""

    def get_component_type(self) -> str:
        return "custom:sql-statement"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "SQL Statement"

    def get_description(self) -> str:
        return "Execute a custom SQL statement"

    def get_icon(self) -> str:
        return "sql-statement"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "sqlCode", "type": "code-editor", "label": "SQL Code", "description": "Click to open code editor and write SQL", "validation": {"required": True}, "order": 3},
                {"name": "executionMode", "type": "select", "label": "Execution Mode", "description": "How to execute the statement", "options": [{"label": "Sequential", "value": "sequential"}, {"label": "Parallel", "value": "parallel"}], "defaultValue": "sequential", "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "database": "",
            "schema": "",
            "sqlCode": "",
            "executionMode": "sequential",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "{{use_clause}}{{statement}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        statement = config.get("statement", "")

        use_clause = ""
        if database and schema:
            use_clause = f"USE {database}.{schema};\n"
        elif database:
            use_clause = f"USE {database};\n"

        return {
            "use_clause": use_clause,
            "statement": statement,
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
        import re

        config: dict[str, Any] = {}
        use_match = re.search(r"USE\s+(\w+)(?:\.(\w+))?;", code, re.IGNORECASE)
        if use_match:
            config["database"] = use_match.group(1)
            if use_match.group(2):
                config["schema"] = use_match.group(2)
            # FIX: use "sqlCode" to match the config schema field name
            config["sqlCode"] = code[use_match.end():].strip()
        else:
            config["sqlCode"] = code.strip()
        return config

    # ─── Input/Output Contracts ───────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False, "produces_table_ref": True}

    # ─── Component Execution ──────────────────────────────────────────────

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """Execute the SQL statement on the runtime.

        Connects to the configured runtime (e.g., Snowflake), sets the database/schema
        context, and runs the user-provided SQL code via provider.execute_query().

        For SELECT/WITH queries, creates a staging table and passes a table_ref downstream.
        For DDL/DML statements, executes in place and passes through input artifacts.

        In dry_run mode, generates the code and returns success without executing.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import logging
        import time

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # Validate: extract the actual SQL statement first
        raw_sql = config.get("sqlCode", "") or config.get("statement", "") or config.get("sql_code", "")
        logger.info(
            "[sql-statement] node=%s config keys=%s, raw_sql type=%s, raw_sql=%r",
            node_id[:8] if node_id else "?",
            list(config.keys()),
            type(raw_sql).__name__,
            raw_sql if not isinstance(raw_sql, str) or len(raw_sql) < 200 else raw_sql[:200],
        )

        if isinstance(raw_sql, dict):
            sql_code = raw_sql.get("code", "")
        else:
            sql_code = raw_sql if isinstance(raw_sql, str) else ""

        # Skip if no actual SQL statement to execute
        if not sql_code.strip():
            return ComponentResult.skipped(reason="empty_sql_statement")

        # Generate the full SQL (includes USE clause + statement)
        try:
            code = self.config_to_code(config, "sql").strip()
        except Exception as e:
            return ComponentResult.failed(f"Failed to generate SQL from config: {e}")

        if not code:
            return ComponentResult.skipped(reason="no_sql_code")

        # In dry_run mode, return success with generated code (no actual execution)
        if getattr(context, "is_dry_run", False):
            duration_ms = (time.perf_counter() - start_time) * 1000
            return ComponentResult.success(
                output_artifacts=context.input_artifacts or [],
                metrics={
                    "duration_ms": round(duration_ms, 2),
                    "row_count": 0,
                    "execution_mode": config.get("executionMode", "sequential"),
                    "dry_run": True,
                    "generated_sql": code,
                },
                metadata={"generated_sql": code},
            )

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Replace source_data placeholder if input is a table reference
        if context.input_artifacts:
            input_artifact = context.input_artifacts[0]
            if input_artifact.startswith("table_ref::"):
                source_ref = input_artifact.replace("table_ref::", "")
                if not source_ref.startswith("(") and not source_ref.startswith('"'):
                    source_ref = provider.quote_identifier(source_ref)
                code = code.replace("source_data", source_ref)

        # Execute the SQL
        logger.info(
            "[sql-statement] node=%s — executing SQL (%d chars)",
            node_id[:8], len(code),
        )
        try:
            provider.execute_query(code)
        except Exception as e:
            duration_ms = (time.perf_counter() - start_time) * 1000
            return ComponentResult.failed(
                f"SQL Statement execution failed: {e}",
                metrics={"duration_ms": round(duration_ms, 2)},
            )

        duration_ms = (time.perf_counter() - start_time) * 1000

        # Determine output based on query type
        code_upper = sql_code.strip().upper()
        if code_upper.startswith("SELECT") or code_upper.startswith("WITH"):
            # SELECT-producing query → create a staging table for downstream
            safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
            staging_name = f"__stage_{context.run_id.replace('-', '')[:8]}_{safe_node}"
            try:
                result = provider.create_staging_table(staging_name, sql_code.strip())
                row_count = result.get("row_count", 0)
                output = [f"table_ref::{staging_name}"]
            except Exception:
                # If staging fails, the query already executed — pass through
                output = context.input_artifacts or []
                row_count = 0
        else:
            # DDL/DML (CREATE, INSERT, UPDATE, DELETE, DROP, etc.)
            output = context.input_artifacts or []
            row_count = 0

        return ComponentResult.success(
            output_artifacts=output,
            metrics={
                "duration_ms": round(duration_ms, 2),
                "row_count": row_count,
                "execution_mode": config.get("executionMode", "sequential"),
            },
        )
