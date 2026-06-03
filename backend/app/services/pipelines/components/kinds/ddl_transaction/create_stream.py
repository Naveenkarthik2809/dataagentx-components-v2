# backend/app/services/pipelines/components/kinds/ddl_transaction/create_stream.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("ddl:create-stream")
class CreateStreamComponent(BasePipelineComponent):
    """DDL Create Stream — generates CREATE STREAM statements for change tracking."""

    def get_component_type(self) -> str:
        return "ddl:create-stream"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Create Stream"

    def get_description(self) -> str:
        return "Generate a CREATE STREAM DDL statement for change data capture"

    def get_icon(self) -> str:
        return "create-stream"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "streamName", "type": "text", "label": "Stream Name", "validation": {"required": True}, "order": 3},
                {"name": "sourceObject", "type": "text", "label": "Source Object", "description": "Table or view name", "validation": {"required": True}, "order": 4},
                {"name": "appendOnly", "type": "boolean", "label": "Append Only", "defaultValue": False, "order": 5},
                {"name": "showInitialRows", "type": "boolean", "label": "Show Initial Rows", "defaultValue": False, "order": 6},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "create-stream",
            "database": "",
            "schema": "",
            "streamName": "",
            "sourceObject": "",
            "appendOnly": False,
            "showInitialRows": False,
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
            "sql": "CREATE STREAM {{fullStreamName}} ON TABLE {{sourceObject}}{{appendOnlyClause}}{{showInitialClause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        streamName = config.get("streamName", "")
        sourceObject = config.get("sourceObject", "")
        appendOnly = config.get("appendOnly", False)
        showInitialRows = config.get("showInitialRows", False)

        parts = [p for p in (database, schema, streamName) if p]
        fullStreamName = ".".join(parts) if parts else streamName
        appendOnlyClause = " APPEND_ONLY = TRUE" if appendOnly else ""
        showInitialClause = " SHOW_INITIAL_ROWS = TRUE" if showInitialRows else ""

        return {
            "fullStreamName": fullStreamName,
            "sourceObject": sourceObject,
            "appendOnlyClause": appendOnlyClause,
            "showInitialClause": showInitialClause,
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
        config: dict[str, Any] = {"subtype": "create-stream"}
        if language == "sql":
            stream_match = re.search(
                r"CREATE STREAM\s+(?:(\w+)\.)?(?:(\w+)\.)?(\w+)\s+ON TABLE\s+(\S+)", code, re.IGNORECASE
            )
            if stream_match:
                groups = [g for g in stream_match.groups()[:3] if g]
                if len(groups) == 3:
                    config["database"] = groups[0]
                    config["schema"] = groups[1]
                    config["streamName"] = groups[2]
                elif len(groups) == 2:
                    config["schema"] = groups[0]
                    config["streamName"] = groups[1]
                elif len(groups) == 1:
                    config["streamName"] = groups[0]
                config["sourceObject"] = stream_match.group(4).rstrip(";") if stream_match.group(4) else ""

            config["appendOnly"] = bool(re.search(r"APPEND_ONLY\s*=\s*TRUE", code, re.IGNORECASE))
            config["showInitialRows"] = bool(re.search(r"SHOW_INITIAL_ROWS\s*=\s*TRUE", code, re.IGNORECASE))
        return config
