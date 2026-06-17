# backend/app/services/pipelines/components/kinds/ddl_transaction/create_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:create-table")
class CreateTableComponent(BasePipelineComponent):
    """DDL Create Table — generates CREATE TABLE statements."""

    def get_component_type(self) -> str:
        return "ddl:create-table"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Create Table"

    def get_description(self) -> str:
        return "Generate a CREATE TABLE DDL statement"

    def get_icon(self) -> str:
        return "create-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table", "validation": {"required": True, "minLength": 1, "maxLength": 128}, "order": 3},
                {"name": "tableType", "type": "select", "label": "Table Type", "options": [{"label": "Permanent", "value": "permanent"}, {"label": "Temporary", "value": "temporary"}, {"label": "Transient", "value": "transient"}], "defaultValue": "permanent", "validation": {"required": True}, "order": 4},
                {"name": "columns", "type": "column-definition-list", "label": "Columns", "validation": {"required": True}, "order": 5},
                {"name": "ddlCollation", "type": "text", "label": "Default DDL Collation", "order": 6},
                {"name": "primaryKeys", "type": "text", "label": "Primary Keys", "order": 7},
                {"name": "clusteringKeys", "type": "text", "label": "Clustering Keys", "order": 8},
                {"name": "dataRetention", "type": "number", "label": "Data Retention Time in Days", "description": "Number of days Snowflake retains historical data for Time Travel", "order": 9},
                {"name": "comment", "type": "text", "label": "Comment", "description": "Human-readable description stored as table metadata", "order": 10},
                {"name": "ifNotExists", "type": "boolean", "label": "IF NOT EXISTS", "defaultValue": True, "order": 11},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "create-table",
            "database": "",
            "schema": "",
            "tableName": "",
            "tableType": "permanent",
            "columns": [],
            "ddlCollation": "",
            "primaryKeys": "",
            "clusteringKeys": "",
            "dataRetention": None,
            "comment": "",
            "ifNotExists": True,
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
            "sql": "{{create_statement}}",
        }

    @staticmethod
    def _sanitize_identifier(value: str) -> str:
        """Remove characters that could be used for SQL injection in identifiers."""
        # Allow only alphanumeric, underscore, space, comma, dot, quotes
        import re
        return re.sub(r"[;'\"\-\-/\\]", "", value).strip()

    @staticmethod
    def _sanitize_string_literal(value: str) -> str:
        """Escape single quotes for safe use in SQL string literals."""
        return value.replace("'", "''")

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table_name = config.get("table_name") or config.get("tableName", "")
        columns = config.get("columns") or config.get("create_table_columns") or config.get("createTableColumns", [])
        if_not_exists = config.get("if_not_exists") if config.get("if_not_exists") is not None else config.get("ifNotExists", True)
        table_type = config.get("table_type") or config.get("tableType", "permanent")
        clustering_keys = self._sanitize_identifier(config.get("clustering_keys") or config.get("clusteringKeys", ""))
        primary_keys = self._sanitize_identifier(config.get("primary_keys") or config.get("primaryKeys", ""))
        comment = config.get("comment", "")
        data_retention = config.get("data_retention") or config.get("dataRetention")
        ddl_collation = self._sanitize_string_literal(config.get("ddl_collation") or config.get("ddlCollation", ""))
        masking_policy = self._sanitize_identifier(config.get("masking_policy") or config.get("maskingPolicy", ""))
        masking_policy = self._sanitize_identifier(config.get("masking_policy") or config.get("maskingPolicy", ""))

        # Build fully qualified table name
        parts = [p for p in (database, schema, table_name) if p]
        full_table_name = ".".join(f'"{p}"' for p in parts) if parts else f'"{table_name}"'

        # Create method (CREATE, CREATE OR REPLACE, CREATE IF NOT EXISTS)
        create_method = config.get("create_method") or config.get("createMethod", "")
        create_prefix = "CREATE"
        if create_method == "create_or_replace":
            create_prefix = "CREATE OR REPLACE"

        # Table type modifier
        type_modifier = ""
        if table_type == "temporary":
            type_modifier = "TEMPORARY "
        elif table_type == "transient":
            type_modifier = "TRANSIENT "

        # IF NOT EXISTS (not applicable for CREATE OR REPLACE)
        ine_clause = ""
        if if_not_exists and create_method != "create_or_replace":
            ine_clause = "IF NOT EXISTS "

        # Column definitions
        col_lines = []
        for col in columns:
            name = col.get("name", "")
            if not name:
                continue
            col_type = col.get("type") or col.get("data_type", "VARCHAR")

            # Precision/Scale
            size = col.get("size", "")
            precision = col.get("precision", "")
            if size and precision:
                col_type = f"{col_type}({size}, {precision})"
            elif size:
                col_type = f"{col_type}({size})"

            parts_col = [f"  {name} {col_type}"]

            # NOT NULL
            not_null = col.get("notNull") or col.get("not_null", False)
            nullable = col.get("nullable", True)
            if not_null or not nullable:
                parts_col.append("NOT NULL")

            # DEFAULT
            default_val = col.get("defaultValue") or col.get("default_value", "")
            if default_val:
                parts_col.append(f"DEFAULT {default_val}")

            # UNIQUE
            unique = col.get("unique", False)
            if unique:
                parts_col.append("UNIQUE")

            # Column comment
            col_comment = col.get("comment") or col.get("description", "")
            if col_comment:
                safe_col_comment = self._sanitize_string_literal(col_comment)
                parts_col.append(f"COMMENT '{safe_col_comment}'")

            # Column masking policy
            # Only apply if explicitly set on this specific column
            col_mask = col.get("maskingPolicy") or col.get("masking_policy", "")

            if col_mask and col_mask.lower() not in ("", "none"):
                # Build qualified policy name — always quote to handle spaces/special chars
                if database and schema:
                    qualified_policy = f'"{database}"."{schema}"."{col_mask}"'
                elif schema:
                    qualified_policy = f'"{schema}"."{col_mask}"'
                else:
                    qualified_policy = f'"{col_mask}"'
                parts_col.append(f"WITH MASKING POLICY {qualified_policy}")
            elif masking_policy and masking_policy.lower() not in ("", "none"):
                # Table-level masking policy applies to all columns
                if database and schema:
                    qualified_policy = f'"{database}"."{schema}"."{masking_policy}"'
                elif schema:
                    qualified_policy = f'"{schema}"."{masking_policy}"'
                else:
                    qualified_policy = f'"{masking_policy}"'
                parts_col.append(f"WITH MASKING POLICY {qualified_policy}")

            col_lines.append(" ".join(parts_col))

        column_defs = ",\n".join(col_lines) if col_lines else "  -- no columns defined"

        # Primary key constraint
        pk_clause = ""
        if primary_keys:
            pk_clause = f",\n  PRIMARY KEY ({primary_keys})"

        # Build full statement
        stmt_parts = [f"{create_prefix} {type_modifier}TABLE {ine_clause}{full_table_name} (\n{column_defs}{pk_clause}\n)"]

        # Clustering keys
        if clustering_keys:
            stmt_parts.append(f"CLUSTER BY ({clustering_keys})")

        # Default DDL Collation
        if ddl_collation:
            stmt_parts.append(f"DEFAULT_DDL_COLLATION = '{ddl_collation}'")

        # Data retention
        if data_retention:
            # Transient/temporary tables only support 0 or 1 days retention
            retention_val = int(data_retention)
            if table_type in ("transient", "temporary") and retention_val > 1:
                retention_val = 1
            stmt_parts.append(f"DATA_RETENTION_TIME_IN_DAYS = {retention_val}")

        # Table comment
        if comment:
            safe_comment = self._sanitize_string_literal(comment)
            stmt_parts.append(f"COMMENT = '{safe_comment}'")

        create_table_sql = "\n".join(stmt_parts) + ";"

        create_statement = create_table_sql

        return {"create_statement": create_statement}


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
        config: dict[str, Any] = {"subtype": "create-table"}
        if language == "sql":
            # Extract table name
            table_match = re.search(
                r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\.(\w+)\.(\w+)", code, re.IGNORECASE
            )
            if table_match:
                config["database"] = table_match.group(1)
                config["schema"] = table_match.group(2)
                config["tableName"] = table_match.group(3)
            else:
                two_part = re.search(
                    r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\.(\w+)", code, re.IGNORECASE
                )
                if two_part:
                    config["schema"] = two_part.group(1)
                    config["tableName"] = two_part.group(2)
                else:
                    simple_match = re.search(
                        r"CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)", code, re.IGNORECASE
                    )
                    if simple_match:
                        config["tableName"] = simple_match.group(1)

            config["ifNotExists"] = bool(re.search(r"IF NOT EXISTS", code, re.IGNORECASE))

            # Extract columns
            col_block = re.search(r"\(([\s\S]+?)\)", code)
            if col_block:
                columns = []
                for line in col_block.group(1).split(","):
                    line = line.strip()
                    col_match = re.match(r"(\w+)\s+(\w+(?:\(\d+(?:,\s*\d+)?\))?)\s*(NOT NULL)?", line)
                    if col_match:
                        columns.append({
                            "name": col_match.group(1),
                            "type": col_match.group(2),
                            "nullable": col_match.group(3) is None,
                        })
                config["columns"] = columns
        return config


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute CREATE TABLE DDL on the runtime.

        Runtime-agnostic — delegates DDL generation to provider.build_create_table_ddl()
        which handles all dialect-specific syntax (types, table modifiers, clustering, etc.)
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import time
        import logging

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Generate DDL via provider (runtime-specific dialect)
        try:
            logger.info("[create-table] node=%s — config keys: %s", node_id[:8], list(config.keys()))
            logger.info("[create-table] node=%s — columns: %s", node_id[:8], str(config.get("columns", config.get("createTableColumns", [])))[:200])
            ddl_sql = provider.build_create_table_ddl(config)
        except NotImplementedError:
            # Fallback: use component's own config_to_code (less agnostic but functional)
            try:
                ddl_sql = self.config_to_code(config, "sql").strip()
            except Exception as e:
                return ComponentResult.failed(f"Failed to generate DDL: {e}")
        except Exception as e:
            return ComponentResult.failed(f"Failed to generate DDL: {e}")

        if not ddl_sql or "no columns defined" in ddl_sql:
            # Log why DDL is invalid
            logger.warning(
                "[create-table] node=%s — DDL invalid: %r",
                node_id[:8], ddl_sql[:100] if ddl_sql else "empty",
            )
            return ComponentResult.failed("Create Table: no valid DDL generated from config")

        logger.info("[create-table] node=%s — executing DDL: %s", node_id[:8], ddl_sql[:200])

        try:
            provider.execute_query(ddl_sql)
        except Exception as e:
            return ComponentResult.failed(f"CREATE TABLE failed: {e}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)

        # Pass through any upstream artifacts (DDL nodes don't transform data)
        output_artifacts = context.input_artifacts if context.input_artifacts else []

        logger.info("[create-table] node=%s — DDL executed in %dms", node_id[:8], duration_ms)

        return ComponentResult.success(
            output_artifacts=output_artifacts,
            metrics={"duration_ms": duration_ms, "mode": "ddl"},
        )
