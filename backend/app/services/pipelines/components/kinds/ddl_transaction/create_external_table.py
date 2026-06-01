# backend/app/services/pipelines/components/kinds/ddl_transaction/create_external_table.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:create-external-table")
class CreateExternalTableComponent(BasePipelineComponent):
    """DDL Create External Table — generates CREATE EXTERNAL TABLE statements."""

    def get_component_type(self) -> str:
        return "ddl:create-external-table"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Create External Table"

    def get_description(self) -> str:
        return "Generate a CREATE EXTERNAL TABLE DDL statement"

    def get_icon(self) -> str:
        return "create-external-table"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "database",
                    "type": "select",
                    "label": "Database",
                    "options": [
                        {"label": "SNOWFLAKE", "value": "SNOWFLAKE"},
                        {"label": "ANALYTICS_DB", "value": "ANALYTICS_DB"},
                        {"label": "RAW_DB", "value": "RAW_DB"},
                        {"label": "STAGING_DB", "value": "STAGING_DB"},
                    ],
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "schema",
                    "type": "select",
                    "label": "Schema",
                    "options": [
                        {"label": "[Environment Default]", "value": "environment-default"},
                        {"label": "PUBLIC", "value": "PUBLIC"},
                        {"label": "STAGING", "value": "STAGING"},
                        {"label": "RAW", "value": "RAW"},
                        {"label": "ANALYTICS", "value": "ANALYTICS"},
                        {"label": "MARTS", "value": "MARTS"},
                    ],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "tableName",
                    "type": "text",
                    "label": "Table",
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "location",
                    "type": "text",
                    "label": "Location",
                    "description": "S3/GCS/Azure path",
                    "validation": {"required": True},
                    "order": 4,
                },
                {
                    "name": "fileFormat",
                    "type": "select",
                    "label": "File Format",
                    "options": [
                        {"label": "CSV", "value": "csv"},
                        {"label": "JSON", "value": "json"},
                        {"label": "Parquet", "value": "parquet"},
                        {"label": "Avro", "value": "avro"},
                        {"label": "ORC", "value": "orc"},
                    ],
                    "validation": {"required": True},
                    "order": 5,
                },
                {
                    "name": "partitionColumns",
                    "type": "text",
                    "label": "Partition Columns",
                    "validation": {"required": False},
                    "order": 6,
                },
                {
                    "name": "autoRefresh",
                    "type": "boolean",
                    "label": "Auto Refresh",
                    "defaultValue": False,
                    "order": 7,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "create-external-table",
            "database": "",
            "schema": "",
            "tableName": "",
            "location": "",
            "fileFormat": "",
            "partitionColumns": "",
            "autoRefresh": False,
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
            "sql": "CREATE EXTERNAL TABLE {{fullTableName}}{{partitionClause}}\nWITH LOCATION = '{{location}}'\nFILE_FORMAT = (FORMAT_NAME = '{{fileFormat}}'){{autoRefreshClause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        table_name = config.get("tableName", "")
        location = config.get("location", "")
        file_format = config.get("fileFormat", "")
        partition_columns = config.get("partitionColumns", "")
        auto_refresh = config.get("autoRefresh", False)

        parts = [p for p in (database, schema, table_name) if p]
        full_table_name = ".".join(parts)

        partition_clause = f"\nPARTITION BY ({partition_columns})" if partition_columns else ""
        auto_refresh_clause = "\nAUTO_REFRESH = TRUE" if auto_refresh else ""

        return {
            "fullTableName": full_table_name,
            "partitionClause": partition_clause,
            "location": location,
            "fileFormat": file_format,
            "autoRefreshClause": auto_refresh_clause,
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
        config: dict[str, Any] = {"subtype": "create-external-table"}
        if language == "sql":
            table_match = re.search(
                r"CREATE EXTERNAL TABLE\s+(?:(\w+)\.)?(?:(\w+)\.)?(\w+)", code, re.IGNORECASE
            )
            if table_match:
                groups = [g for g in table_match.groups() if g]
                if len(groups) == 3:
                    config["database"] = groups[0]
                    config["schema"] = groups[1]
                    config["tableName"] = groups[2]
                elif len(groups) == 2:
                    config["schema"] = groups[0]
                    config["tableName"] = groups[1]
                elif len(groups) == 1:
                    config["tableName"] = groups[0]

            loc_match = re.search(r"LOCATION\s*=\s*'([^']+)'", code, re.IGNORECASE)
            if loc_match:
                config["location"] = loc_match.group(1)

            fmt_match = re.search(r"FORMAT_NAME\s*=\s*'([^']+)'", code, re.IGNORECASE)
            if fmt_match:
                config["fileFormat"] = fmt_match.group(1)

            partition_match = re.search(r"PARTITION BY\s*\(([^)]+)\)", code, re.IGNORECASE)
            if partition_match:
                config["partitionColumns"] = partition_match.group(1).strip()

            config["autoRefresh"] = bool(re.search(r"AUTO_REFRESH\s*=\s*TRUE", code, re.IGNORECASE))
        return config
