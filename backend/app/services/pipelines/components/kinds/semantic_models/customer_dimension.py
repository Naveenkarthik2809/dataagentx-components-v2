# backend/app/services/pipelines/components/kinds/semantic_models/customer_dimension.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("semantic-model:customer-dimension")
class CustomerDimensionComponent(BasePipelineComponent):
    """Semantic model component for customer dimension schema definition."""

    def get_component_type(self) -> str:
        return "semantic-model:customer-dimension"

    def get_execution_role(self) -> str:
        return "transform"

    def get_category(self) -> str:
        return "semantic-models"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["transformation"]

    def get_label(self) -> str:
        return "Customer Dimension"

    def get_description(self) -> str:
        return "Define and apply customer dimension semantic model schema"

    def get_icon(self) -> str:
        return "semantic-model"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "modelId", "type": "text", "label": "Model ID", "validation": {"required": True}, "order": 1},
                {"name": "version", "type": "text", "label": "Version", "defaultValue": "latest", "validation": {"required": True}, "order": 2},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"modelId": "customer-dimension", "version": "1.0"}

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
            "sql": (
                "-- Semantic Model: {{modelId}} v{{version}}\n"
                "SELECT *\nFROM semantic_model_registry\n"
                "WHERE model_id = '{{modelId}}' AND version = '{{version}}';"
            ),
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "modelId": config.get("modelId", "customer-dimension"),
            "version": config.get("version", "1.0"),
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
        if language == "sql":
            model_match = re.search(r"model_id\s*=\s*'([^']+)'", code)
            if model_match:
                config["modelId"] = model_match.group(1)
            version_match = re.search(r"version\s*=\s*'([^']+)'", code)
            if version_match:
                config["version"] = version_match.group(1)
        return config
