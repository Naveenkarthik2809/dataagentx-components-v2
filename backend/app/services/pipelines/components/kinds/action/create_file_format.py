# backend/app/services/pipelines/components/kinds/action/create_file_format.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:create-file-format")
class CreateFileFormatComponent(BasePipelineComponent):
    """Create File Format — creates a named file format for data loading."""

    def get_component_type(self) -> str:
        return "custom:create-file-format"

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
                {"name": "action", "type": "string", "required": True, "default": "create-file-format", "label": "Action"},
                {"name": "format_name", "type": "string", "required": True, "label": "Format Name"},
                {"name": "format_type", "type": "string", "required": True, "label": "Format Type",
                 "options": ["CSV", "JSON", "AVRO", "ORC", "PARQUET", "XML"]},
                {"name": "database", "type": "string", "required": False, "label": "Database"},
                {"name": "schema", "type": "string", "required": False, "label": "Schema"},
                {"name": "options", "type": "object", "required": False, "label": "Format Options"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "create-file-format",
            "format_name": "",
            "format_type": "CSV",
            "database": "",
            "schema": "",
            "options": {},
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
            "sql": "CREATE OR REPLACE FILE FORMAT {{full_format_name}}\n  TYPE = '{{format_type}}'{{format_options}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        format_name = config.get("format_name", "")
        format_type = config.get("format_type", "CSV")
        options = config.get("options", {})

        parts = [p for p in (database, schema, format_name) if p]
        full_format_name = ".".join(parts)

        option_lines = ""
        if options:
            option_parts = [f"\n  {k.upper()} = {repr(v) if isinstance(v, str) else str(v)}" for k, v in options.items()]
            option_lines = "".join(option_parts)

        return {
            "full_format_name": full_format_name,
            "format_type": format_type,
            "format_options": option_lines,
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
            name_parts = match.group(1).split(".")
            if len(name_parts) == 3:
                config["database"] = name_parts[0]
                config["schema"] = name_parts[1]
                config["format_name"] = name_parts[2]
            elif len(name_parts) == 2:
                config["schema"] = name_parts[0]
                config["format_name"] = name_parts[1]
            else:
                config["format_name"] = name_parts[0]
        type_match = re.search(r"TYPE\s*=\s*'(\w+)'", code, re.IGNORECASE)
        if type_match:
            config["format_type"] = type_match.group(1)
        return config
