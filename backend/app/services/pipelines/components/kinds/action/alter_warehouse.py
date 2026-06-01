# backend/app/services/pipelines/components/kinds/action/alter_warehouse.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:alter-warehouse")
class AlterWarehouseComponent(BasePipelineComponent):
    """Alter Warehouse — modifies warehouse configuration settings."""

    def get_component_type(self) -> str:
        return "custom:alter-warehouse"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Alter Warehouse"

    def get_description(self) -> str:
        return "Modify warehouse configuration settings such as size, auto-suspend, and scaling"

    def get_icon(self) -> str:
        return "alter-warehouse"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "action", "type": "string", "required": True, "default": "alter-warehouse", "label": "Action"},
                {"name": "warehouse_name", "type": "string", "required": True, "label": "Warehouse Name"},
                {"name": "warehouse_size", "type": "string", "required": False, "label": "Warehouse Size",
                 "options": ["X-Small", "Small", "Medium", "Large", "X-Large"]},
                {"name": "auto_suspend", "type": "integer", "required": False, "label": "Auto Suspend (seconds)"},
                {"name": "auto_resume", "type": "boolean", "required": False, "default": True, "label": "Auto Resume"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "action": "alter-warehouse",
            "warehouse_name": "",
            "warehouse_size": "",
            "auto_suspend": 300,
            "auto_resume": True,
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
            "sql": "ALTER WAREHOUSE {{warehouse_name}} SET WAREHOUSE_SIZE = '{{warehouse_size}}' AUTO_SUSPEND = {{auto_suspend}} AUTO_RESUME = {{auto_resume}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "warehouse_name": config.get("warehouse_name", ""),
            "warehouse_size": config.get("warehouse_size", ""),
            "auto_suspend": str(config.get("auto_suspend", 300)),
            "auto_resume": str(config.get("auto_resume", True)).upper(),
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

        config: dict[str, Any] = {"action": "alter-warehouse"}
        match = re.search(r"ALTER WAREHOUSE (\S+)", code)
        if match:
            config["warehouse_name"] = match.group(1)
        size_match = re.search(r"WAREHOUSE_SIZE\s*=\s*'([^']*)'", code)
        if size_match:
            config["warehouse_size"] = size_match.group(1)
        suspend_match = re.search(r"AUTO_SUSPEND\s*=\s*(\d+)", code)
        if suspend_match:
            config["auto_suspend"] = int(suspend_match.group(1))
        return config
