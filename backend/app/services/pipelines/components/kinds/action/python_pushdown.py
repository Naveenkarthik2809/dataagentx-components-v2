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
                {"name": "action", "type": "string", "required": True, "default": "python-pushdown", "label": "Action"},
                {"name": "script", "type": "string", "required": False, "default": "", "label": "Python Script"},
                {"name": "handler", "type": "string", "required": False, "default": "", "label": "Handler Function"},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"action": "python-pushdown", "script": "", "handler": ""}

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
            "sql": "-- Python Pushdown: {{handler}}\nCALL SYSTEM$PYTHON_PUSHDOWN('{{script}}');",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "script": config.get("script", ""),
            "handler": config.get("handler", "main"),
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
            config["script"] = match.group(1)
        return config
