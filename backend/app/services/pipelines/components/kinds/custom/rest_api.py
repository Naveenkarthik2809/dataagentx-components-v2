# backend/app/services/pipelines/components/kinds/custom/rest_api.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:rest-api")
class RestApiComponent(BasePipelineComponent):
    """Custom REST API — executes an HTTP request to an external REST endpoint."""

    def get_component_type(self) -> str:
        return "custom:rest-api"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "REST API"

    def get_description(self) -> str:
        return "Execute an HTTP request to an external REST endpoint"

    def get_icon(self) -> str:
        return "rest-api"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "url",
                    "type": "string",
                    "required": True,
                    "label": "URL",
                },
                {
                    "name": "method",
                    "type": "string",
                    "required": True,
                    "label": "HTTP Method",
                    "options": ["GET", "POST", "PUT", "DELETE", "PATCH"],
                    "default": "GET",
                },
                {
                    "name": "headers",
                    "type": "object",
                    "required": False,
                    "label": "Headers",
                    "default": {},
                },
                {
                    "name": "body",
                    "type": "string",
                    "required": False,
                    "label": "Request Body",
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"url": "", "method": "GET", "headers": {}, "body": ""}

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
            "sql": "-- REST API {{method}}: {{url}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "url": config.get("url", ""),
            "method": config.get("method", "GET"),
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
        match = re.search(r"-- REST API (\w+): (.+)", code)
        if match:
            config["method"] = match.group(1).strip()
            config["url"] = match.group(2).strip()
        return config
