# backend/app/services/pipelines/components/kinds/ddl_transaction/begin.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transaction:begin")
class BeginTransactionComponent(BasePipelineComponent):
    """Begin Transaction — starts a database transaction with configurable isolation level."""

    def get_component_type(self) -> str:
        return "transaction:begin"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Begin Transaction"

    def get_description(self) -> str:
        return "Start a database transaction with a specified isolation level"

    def get_icon(self) -> str:
        return "transaction-begin"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "isolation_level",
                    "type": "string",
                    "required": False,
                    "default": "READ COMMITTED",
                    "label": "Isolation Level",
                    "options": [
                        "READ UNCOMMITTED",
                        "READ COMMITTED",
                        "REPEATABLE READ",
                        "SERIALIZABLE",
                    ],
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"subtype": "begin", "isolation_level": "READ COMMITTED"}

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
            "sql": "BEGIN TRANSACTION ISOLATION LEVEL {{isolation_level}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        isolation_level = config.get("isolation_level", "READ COMMITTED")
        return {
            "isolation_level": isolation_level,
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
        config: dict[str, Any] = {"subtype": "begin"}
        if language == "sql":
            match = re.search(
                r"BEGIN TRANSACTION ISOLATION LEVEL (.+?);", code, re.IGNORECASE
            )
            if match:
                config["isolation_level"] = match.group(1).strip()
        return config
