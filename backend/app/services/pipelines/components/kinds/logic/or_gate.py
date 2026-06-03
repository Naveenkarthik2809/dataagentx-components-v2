# backend/app/services/pipelines/components/kinds/logic/or_gate.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:or")
class OrGateComponent(BasePipelineComponent):
    """OR gate — logical combinator that requires any input to succeed."""

    def get_component_type(self) -> str:
        return "logic:or"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "OR Gate"

    def get_description(self) -> str:
        return "Logical OR combinator — any input succeeding allows continuation"

    def get_icon(self) -> str:
        return "or-gate"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "description",
                    "type": "text",
                    "label": "Description",
                    "description": "Description of this Or gate",
                    "order": 1,
                },
                {
                    "name": "timeout",
                    "type": "number",
                    "label": "Timeout (seconds)",
                    "description": "Maximum time to wait for any input",
                    "defaultValue": 300,
                    "order": 2,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"description": "", "timeout": 300}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration"],
            max_inputs=10,
            max_outputs=1,
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- OR Gate: {{description}}, timeout={{timeout}}s",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "description": config.get("description", ""),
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

        config: dict[str, Any] = {}
        desc_match = re.search(r"-- OR Gate: (.+?), timeout=", code)
        if desc_match:
            config["description"] = desc_match.group(1).strip()
        timeout_match = re.search(r"timeout=(\d+)s", code)
        if timeout_match:
            config["timeout"] = int(timeout_match.group(1))
        return config
