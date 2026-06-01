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
                {"name": "schema", "type": "string", "required": True, "label": "Schema"},
                {"name": "stream_name", "type": "string", "required": True, "label": "Stream Name"},
                {"name": "source_table", "type": "string", "required": True, "label": "Source Table"},
                {
                    "name": "append_only",
                    "type": "boolean",
                    "required": False,
                    "default": False,
                    "label": "Append Only",
                },
                {
                    "name": "show_initial_rows",
                    "type": "boolean",
                    "required": False,
                    "default": False,
                    "label": "Show Initial Rows",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "create-stream",
            "schema": "",
            "stream_name": "",
            "source_table": "",
            "append_only": False,
            "show_initial_rows": False,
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
            "sql": "CREATE STREAM {{full_stream_name}} ON TABLE {{source_table}}{{append_only_clause}}{{show_initial_clause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        schema = config.get("schema", "")
        stream_name = config.get("stream_name", "")
        source_table = config.get("source_table", "")
        append_only = config.get("append_only", False)
        show_initial_rows = config.get("show_initial_rows", False)

        full_stream_name = f"{schema}.{stream_name}" if schema else stream_name
        append_only_clause = " APPEND_ONLY = TRUE" if append_only else ""
        show_initial_clause = " SHOW_INITIAL_ROWS = TRUE" if show_initial_rows else ""

        return {
            "full_stream_name": full_stream_name,
            "source_table": source_table,
            "append_only_clause": append_only_clause,
            "show_initial_clause": show_initial_clause,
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
                r"CREATE STREAM\s+(\w+)\.(\w+)\s+ON TABLE\s+(\S+)", code, re.IGNORECASE
            )
            if stream_match:
                config["schema"] = stream_match.group(1)
                config["stream_name"] = stream_match.group(2)
                config["source_table"] = stream_match.group(3).rstrip(";")
            else:
                simple_match = re.search(
                    r"CREATE STREAM\s+(\w+)\s+ON TABLE\s+(\S+)", code, re.IGNORECASE
                )
                if simple_match:
                    config["stream_name"] = simple_match.group(1)
                    config["source_table"] = simple_match.group(2).rstrip(";")

            config["append_only"] = bool(re.search(r"APPEND_ONLY\s*=\s*TRUE", code, re.IGNORECASE))
            config["show_initial_rows"] = bool(re.search(r"SHOW_INITIAL_ROWS\s*=\s*TRUE", code, re.IGNORECASE))
        return config
