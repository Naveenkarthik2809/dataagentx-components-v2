# backend/app/services/pipelines/components/kinds/report/powerbi_write.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:powerbi-write")
class PowerBIWriteComponent(BasePipelineComponent):
    """Power BI Write — pushes data to a Power BI dataset."""

    def get_component_type(self) -> str:
        return "custom:powerbi-write"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "report"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Power BI Write"

    def get_description(self) -> str:
        return "Push data to a Power BI dataset"

    def get_icon(self) -> str:
        return "powerbi-write"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "workspaceName", "type": "text", "label": "Workspace Name", "description": "PowerBI workspace name", "validation": {"required": True}, "order": 1},
                {"name": "datasetName", "type": "text", "label": "Dataset Name", "description": "Target dataset name", "validation": {"required": True}, "order": 2},
                {"name": "tableName", "type": "text", "label": "Table Name", "description": "Target table within the dataset", "validation": {"required": True}, "order": 3},
                {"name": "writeMode", "type": "select", "label": "Write Mode", "description": "How to write data to the dataset", "options": [{"label": "Append", "value": "append"}, {"label": "Overwrite", "value": "overwrite"}], "defaultValue": "append", "validation": {"required": True}, "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "workspaceName": "",
            "datasetName": "",
            "tableName": "",
            "writeMode": "append",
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
            "sql": (
                "-- Power BI Write\n"
                "-- Dataset: {{dataset_id}}\n"
                "-- Table: {{table_name}}\n"
                "-- Write Mode: {{write_mode}}\n"
                "CALL powerbi_write('{{dataset_id}}', '{{table_name}}', '{{write_mode}}');"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "dataset_id": config.get("dataset_id", ""),
            "table_name": config.get("table_name", ""),
            "workspace_id": config.get("workspace_id", ""),
            "write_mode": config.get("write_mode", "append"),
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
        if language == "sql":
            match = re.search(r"powerbi_write\('([^']*)',\s*'([^']*)',\s*'([^']*)'\)", code)
            if match:
                config["dataset_id"] = match.group(1)
                config["table_name"] = match.group(2)
                config["write_mode"] = match.group(3)
        return config
