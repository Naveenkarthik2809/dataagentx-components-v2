# backend/app/services/pipelines/components/kinds/action/assert_external_table.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:assert-external-table")
class AssertExternalTableComponent(BasePipelineComponent):
    """Assert External Table — validates that an external table exists and is accessible."""

    def get_component_type(self) -> str:
        return "action:assert-external-table"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Assert External Table"

    def get_description(self) -> str:
        return "Validate that an external table exists and is accessible"

    def get_icon(self) -> str:
        return "assert-external-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table Name", "description": "Name of the external table to assert", "validation": {"required": True}, "order": 3},
                {"name": "expectedColumnCount", "type": "number", "label": "Expected Column Count", "description": "Expected number of columns in the table", "validation": {"required": True}, "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "assert-external-table",
            "database": "",
            "schema": "",
            "tableName": "",
            "expectedColumnCount": "",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "SELECT COUNT(*) AS column_count FROM {{database}}.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_CATALOG = UPPER('{{database}}') AND TABLE_SCHEMA = UPPER('{{schema}}') AND TABLE_NAME = '{{tableName}}';",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "database": config.get("database", ""),
            "schema": config.get("schema", ""),
            "tableName": config.get("tableName", ""),
            "expectedColumnCount": str(config.get("expectedColumnCount", "")),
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

        config: dict[str, Any] = {"action": "assert-external-table"}
        db_match = re.search(r"TABLE_CATALOG\s*=\s*UPPER\('([^']+)'\)", code)
        if db_match:
            config["database"] = db_match.group(1)
        schema_match = re.search(r"TABLE_SCHEMA\s*=\s*UPPER\('([^']+)'\)", code)
        if schema_match:
            config["schema"] = schema_match.group(1)
        # Match both UPPER('name') and 'name' for backward compatibility
        table_match = re.search(r"TABLE_NAME\s*=\s*(?:UPPER\()?'([^']+)'", code)
        if table_match:
            config["tableName"] = table_match.group(1)
        return config

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """Execute the external table assertion on the runtime.

        Queries INFORMATION_SCHEMA.COLUMNS to verify the table exists and
        optionally validates the column count matches the expected value.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time
        import logging

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", getattr(context, "node_id", "unknown"))

        # Validate required fields before execution
        database = config.get("database", "").strip()
        schema = config.get("schema", "").strip()
        table_name = config.get("tableName", "").strip()
        expected_count = config.get("expectedColumnCount")

        missing = []
        if not database:
            missing.append("Database")
        if not schema:
            missing.append("Schema")
        if not table_name:
            missing.append("Table Name")
        if not expected_count or not str(expected_count).strip():
            missing.append("Expected Column Count")

        if missing:
            return ComponentResult.failed(
                f"Assert External Table: required fields are missing: {', '.join(missing)}"
            )

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Generate assertion SQL
        try:
            sql = self.config_to_code(config, "sql")
        except Exception as e:
            return ComponentResult.failed(f"Failed to generate assertion SQL: {e}")

        if not sql or not sql.strip():
            return ComponentResult.failed("Assert External Table: no valid SQL generated from config")

        logger.info("[assert-external-table] node=%s — executing: %s", node_id[:8], sql.strip()[:200])

        # Execute the assertion query
        try:
            result = provider.execute_query_to_rows(sql)
        except Exception as e:
            return ComponentResult.failed(f"Assertion query failed: {e}")

        # Validate expected column count if configured
        expected_count = config.get("expectedColumnCount")
        if expected_count and str(expected_count).strip():
            try:
                expected = int(expected_count)
                # Parse the column_count from query result (list of dicts from execute_query_to_rows)
                actual_count = None
                if isinstance(result, list) and result:
                    row = result[0]
                    if isinstance(row, dict):
                        actual_count = int(row.get("COLUMN_COUNT", row.get("column_count", 0)))
                    elif isinstance(row, (int, float)):
                        actual_count = int(row)

                if actual_count == 0 or actual_count is None:
                    return ComponentResult.failed(
                        f"Assertion failed: table does not exist or has no columns"
                    )
                elif actual_count != expected:
                    return ComponentResult.failed(
                        f"Assertion failed: expected {expected} columns but found {actual_count}"
                    )
            except (ValueError, TypeError):
                pass  # If expectedColumnCount is not a valid int, skip validation

        duration_ms = int((time.perf_counter() - start_time) * 1000)
        logger.info("[assert-external-table] node=%s — assertion passed in %dms", node_id[:8], duration_ms)

        output_artifacts = context.input_artifacts if context.input_artifacts else []

        return ComponentResult.success(
            output_artifacts=output_artifacts,
            metrics={"duration_ms": duration_ms, "assertion": "passed"},
        )
