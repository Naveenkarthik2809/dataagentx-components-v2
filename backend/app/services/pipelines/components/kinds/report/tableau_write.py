# backend/app/services/pipelines/components/kinds/report/tableau_write.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:tableau-write")
class TableauWriteComponent(BasePipelineComponent):
    """Tableau Write — publishes data to a Tableau datasource."""

    def get_component_type(self) -> str:
        return "custom:tableau-write"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "report"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Tableau Write"

    def get_description(self) -> str:
        return "Publish data to a Tableau datasource"

    def get_icon(self) -> str:
        return "tableau-write"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "serverUrl", "type": "text", "label": "Server URL", "description": "Tableau Server or Online URL", "validation": {"required": True}, "order": 1},
                {"name": "projectName", "type": "text", "label": "Project Name", "description": "Target project name", "validation": {"required": True}, "order": 2},
                {"name": "datasourceName", "type": "text", "label": "Datasource Name", "description": "Target datasource name", "validation": {"required": True}, "order": 3},
                {"name": "writeMode", "type": "select", "label": "Write Mode", "description": "How to write data", "options": [{"label": "Append", "value": "append"}, {"label": "Overwrite", "value": "overwrite"}, {"label": "Replace", "value": "replace"}], "defaultValue": "append", "validation": {"required": True}, "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "serverUrl": "",
            "projectName": "",
            "datasourceName": "",
            "writeMode": "overwrite",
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
                "-- Tableau Write\n"
                "-- Project: {{project_name}}\n"
                "-- Datasource: {{datasource_name}}\n"
                "-- Write Mode: {{write_mode}}\n"
                "CALL tableau_write('{{project_name}}', '{{datasource_name}}', '{{write_mode}}');"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "project_name": config.get("project_name", ""),
            "datasource_name": config.get("datasource_name", ""),
            "server_url": config.get("server_url", ""),
            "write_mode": config.get("write_mode", "overwrite"),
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
            match = re.search(r"tableau_write\('([^']*)',\s*'([^']*)',\s*'([^']*)'\)", code)
            if match:
                config["project_name"] = match.group(1)
                config["datasource_name"] = match.group(2)
                config["write_mode"] = match.group(3)
        return config
