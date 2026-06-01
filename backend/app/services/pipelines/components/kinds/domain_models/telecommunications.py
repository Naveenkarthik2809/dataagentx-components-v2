# backend/app/services/pipelines/components/kinds/domain_models/telecommunications.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("domain-model:telecommunications")
class TelecommunicationsDomainModelComponent(BasePipelineComponent):
    """Telecommunications domain model — industry-specific data model for telecommunications."""

    def get_component_type(self) -> str:
        return "domain-model:telecommunications"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "domain-models"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Telecommunications Domain Model"

    def get_description(self) -> str:
        return "Industry-specific data model for telecommunications"

    def get_icon(self) -> str:
        return "domain-model-telecommunications"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "industry",
                    "type": "string",
                    "required": True,
                    "default": "telecommunications",
                    "label": "Industry",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"industry": "telecommunications"}

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- Telecommunications domain model\nSELECT * FROM {{industry}}_model;",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {"industry": config.get("industry", "telecommunications")}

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
            match = re.search(r"FROM (\w+)_model", code)
            if match:
                config["industry"] = match.group(1)
        return config
