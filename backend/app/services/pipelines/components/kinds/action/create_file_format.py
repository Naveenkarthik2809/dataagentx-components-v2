# backend/app/services/pipelines/components/kinds/action/create_file_format.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("action:create-file-format")
class CreateFileFormatComponent(BasePipelineComponent):
    """Create File Format — creates a named file format for data loading."""

    def get_component_type(self) -> str:
        return "action:create-file-format"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Create File Format"

    def get_description(self) -> str:
        return "Create a named file format for data loading operations"

    def get_icon(self) -> str:
        return "create-file-format"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "formatName", "type": "text", "label": "Format Name", "description": "Name for the file format", "validation": {"required": True}, "order": 1},
                {"name": "formatType", "type": "select", "label": "Format Type", "description": "Type of file format", "options": [{"label": "CSV", "value": "csv"}, {"label": "JSON", "value": "json"}, {"label": "Parquet", "value": "parquet"}, {"label": "Avro", "value": "avro"}, {"label": "ORC", "value": "orc"}, {"label": "XML", "value": "xml"}], "validation": {"required": True}, "order": 2},
                {"name": "compression", "type": "select", "label": "Compression", "description": "Compression algorithm", "options": [{"label": "None", "value": "none"}, {"label": "GZIP", "value": "gzip"}, {"label": "Snappy", "value": "snappy"}, {"label": "ZSTD", "value": "zstd"}, {"label": "LZO", "value": "lzo"}], "defaultValue": "none", "order": 3},
                {"name": "fieldDelimiter", "type": "text", "label": "Field Delimiter", "description": "Delimiter between fields", "defaultValue": ",", "visibleWhen": {"field": "formatType", "operator": "eq", "value": "csv"}, "order": 4},
                {"name": "recordDelimiter", "type": "text", "label": "Record Delimiter", "description": "Delimiter between records", "defaultValue": "\\n", "visibleWhen": {"field": "formatType", "operator": "eq", "value": "csv"}, "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "create-file-format",
            "formatName": "",
            "formatType": "CSV",
            "compression": "none",
            "fieldDelimiter": ",",
            "recordDelimiter": "\\n",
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
            "sql": "CREATE OR REPLACE FILE FORMAT {{formatName}}\n  TYPE = '{{formatType}}'\n  COMPRESSION = '{{compression}}'\n  FIELD_DELIMITER = '{{fieldDelimiter}}'\n  RECORD_DELIMITER = '{{recordDelimiter}}';",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "formatName": config.get("formatName", ""),
            "formatType": config.get("formatType", "CSV"),
            "compression": config.get("compression", "none"),
            "fieldDelimiter": config.get("fieldDelimiter", ","),
            "recordDelimiter": config.get("recordDelimiter", "\\n"),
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

        config: dict[str, Any] = {"action": "create-file-format"}
        match = re.search(r"FILE FORMAT\s+(\S+)", code, re.IGNORECASE)
        if match:
            config["formatName"] = match.group(1)
        type_match = re.search(r"TYPE\s*=\s*'(\w+)'", code, re.IGNORECASE)
        if type_match:
            config["formatType"] = type_match.group(1)
        compression_match = re.search(r"COMPRESSION\s*=\s*'(\w+)'", code, re.IGNORECASE)
        if compression_match:
            config["compression"] = compression_match.group(1)
        field_delim_match = re.search(r"FIELD_DELIMITER\s*=\s*'([^']*)'", code, re.IGNORECASE)
        if field_delim_match:
            config["fieldDelimiter"] = field_delim_match.group(1)
        record_delim_match = re.search(r"RECORD_DELIMITER\s*=\s*'([^']*)'", code, re.IGNORECASE)
        if record_delim_match:
            config["recordDelimiter"] = record_delim_match.group(1)
        return config
