# backend/app/services/pipelines/components/kinds/custom/macro.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:macro")
class MacroComponent(BasePipelineComponent):
    """Custom macro — executes a reusable macro definition within the pipeline."""

    def get_component_type(self) -> str:
        return "custom:macro"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Macro"

    def get_description(self) -> str:
        return "Execute a reusable macro definition within the pipeline"

    def get_icon(self) -> str:
        return "macro"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "macro_name",
                    "type": "string",
                    "required": True,
                    "label": "Macro Name",
                },
                {
                    "name": "macro_parameters",
                    "type": "object",
                    "required": False,
                    "label": "Macro Parameters",
                    "default": {},
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"macro_name": "", "macro_parameters": {}}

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
            "sql": "-- MACRO: {{macro_name}}\n{{macro_body}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        macro_name = config.get("macro_name", "")
        params = config.get("macro_parameters", {})
        param_str = ", ".join(f"{k}={v}" for k, v in params.items()) if params else ""
        return {
            "macro_name": macro_name,
            "macro_body": f"CALL {macro_name}({param_str});" if macro_name else "",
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
        config: dict[str, Any] = {}
        match = re.search(r"-- MACRO: (.+)", code)
        if match:
            config["macro_name"] = match.group(1).strip()
        call_match = re.search(r"CALL (\w+)\(([^)]*)\)", code)
        if call_match:
            config["macro_name"] = call_match.group(1)
            params_str = call_match.group(2).strip()
            if params_str:
                params = {}
                for pair in params_str.split(","):
                    if "=" in pair:
                        k, v = pair.split("=", 1)
                        params[k.strip()] = v.strip()
                config["macro_parameters"] = params
        return config
