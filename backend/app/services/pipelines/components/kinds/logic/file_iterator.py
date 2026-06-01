# backend/app/services/pipelines/components/kinds/logic/file_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:file-iterator")
class FileIteratorComponent(BasePipelineComponent):
    """File Iterator — iterates over files matching a pattern."""

    def get_component_type(self) -> str:
        return "logic:file-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "File Iterator"

    def get_description(self) -> str:
        return "Iterate over files matching a pattern in a stage or directory"

    def get_icon(self) -> str:
        return "file-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "filePathPattern",
                    "type": "text",
                    "label": "File Path Pattern",
                    "description": "Glob pattern for matching files",
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "storageLocation",
                    "type": "select",
                    "label": "Storage Location",
                    "description": "Where to look for files",
                    "options": [
                        {"label": "Local", "value": "local"},
                        {"label": "S3", "value": "s3"},
                        {"label": "GCS", "value": "gcs"},
                        {"label": "Azure Blob", "value": "azure-blob"},
                        {"label": "SFTP", "value": "sftp"},
                    ],
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "fileTypeFilter",
                    "type": "text",
                    "label": "File Type Filter",
                    "description": "Filter by file extension (e.g., .csv, .json)",
                    "order": 3,
                },
                {
                    "name": "recursive",
                    "type": "boolean",
                    "label": "Recursive",
                    "description": "Search subdirectories recursively",
                    "defaultValue": False,
                    "order": 4,
                },
                {
                    "name": "variableName",
                    "type": "text",
                    "label": "Variable Name",
                    "description": "Variable name for the current file path",
                    "defaultValue": "current_file",
                    "validation": {"required": True},
                    "order": 5,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "filePathPattern": "",
            "storageLocation": "",
            "fileTypeFilter": "",
            "recursive": False,
            "variableName": "current_file",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=1,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- File Iterator: pattern='{{filePathPattern}}', storage='{{storageLocation}}', var='{{variableName}}'",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "filePathPattern": config.get("filePathPattern", ""),
            "storageLocation": config.get("storageLocation", ""),
            "fileTypeFilter": config.get("fileTypeFilter", ""),
            "recursive": str(config.get("recursive", False)),
            "variableName": config.get("variableName", "current_file"),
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
        pattern_match = re.search(r"pattern='([^']*)'", code)
        if pattern_match:
            config["filePathPattern"] = pattern_match.group(1)
        storage_match = re.search(r"storage='([^']*)'", code)
        if storage_match:
            config["storageLocation"] = storage_match.group(1)
        var_match = re.search(r"var='([^']*)'", code)
        if var_match:
            config["variableName"] = var_match.group(1)
        return config
