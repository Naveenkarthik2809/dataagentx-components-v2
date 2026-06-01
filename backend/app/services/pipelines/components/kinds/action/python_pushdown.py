# backend/app/services/pipelines/components/kinds/action/python_pushdown.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:python-pushdown")
class PythonPushdownComponent(BasePipelineComponent):
    """Python Pushdown — executes Python code pushed down to the warehouse runtime."""

    def get_component_type(self) -> str:
        return "custom:python-pushdown"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "action"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Python Pushdown"

    def get_description(self) -> str:
        return "Execute Python code pushed down to the warehouse runtime"

    def get_icon(self) -> str:
        return "python-pushdown"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "scriptCode", "type": "textarea", "label": "Script Code", "description": "Python script to execute", "validation": {"required": True}, "order": 1},
                {"name": "pythonVersion", "type": "select", "label": "Python Version", "description": "Python runtime version", "options": [{"label": "3.8", "value": "3.8"}, {"label": "3.9", "value": "3.9"}, {"label": "3.10", "value": "3.10"}, {"label": "3.11", "value": "3.11"}], "defaultValue": "3.10", "validation": {"required": True}, "order": 2},
                {"name": "packages", "type": "textarea", "label": "Packages", "description": "Required packages, one per line", "order": 3},
                {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Maximum execution time", "defaultValue": 300, "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "python-pushdown", "scriptCode": "", "pythonVersion": "3.10", "packages": "", "timeout": 300}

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
            "sql": "-- Python Pushdown (v{{pythonVersion}})\nCALL SYSTEM$PYTHON_PUSHDOWN('{{scriptCode}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "scriptCode": config.get("scriptCode", ""),
            "pythonVersion": config.get("pythonVersion", "3.10"),
            "packages": config.get("packages", ""),
            "timeout": str(config.get("timeout", 300)),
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

        config: dict[str, Any] = {"action": "python-pushdown"}
        match = re.search(r"PYTHON_PUSHDOWN\('(.*)'\)", code)
        if match:
            config["scriptCode"] = match.group(1)
        return config
