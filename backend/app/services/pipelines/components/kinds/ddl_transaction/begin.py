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
                    "name": "isolationLevel",
                    "type": "select",
                    "label": "Isolation Level",
                    "options": [
                        {"label": "Read Committed", "value": "read-committed"},
                        {"label": "Repeatable Read", "value": "repeatable-read"},
                        {"label": "Serializable", "value": "serializable"},
                    ],
                    "defaultValue": "read-committed",
                    "order": 1,
                },
                {
                    "name": "readOnly",
                    "type": "boolean",
                    "label": "Read Only",
                    "defaultValue": False,
                    "order": 2,
                },
                {
                    "name": "timeoutSeconds",
                    "type": "number",
                    "label": "Timeout (seconds)",
                    "defaultValue": 300,
                    "order": 3,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "begin",
            "isolationLevel": "read-committed",
            "readOnly": False,
            "timeoutSeconds": 300,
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
            "sql": "BEGIN TRANSACTION ISOLATION LEVEL {{isolationLevel}}{{readOnlyClause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        isolation_level = config.get("isolationLevel", "read-committed")
        read_only = config.get("readOnly", False)

        # Map camelCase values to SQL syntax
        level_map = {
            "read-committed": "READ COMMITTED",
            "repeatable-read": "REPEATABLE READ",
            "serializable": "SERIALIZABLE",
        }
        sql_level = level_map.get(isolation_level, isolation_level.upper())
        read_only_clause = " READ ONLY" if read_only else ""

        return {
            "isolationLevel": sql_level,
            "readOnlyClause": read_only_clause,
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
                r"BEGIN TRANSACTION ISOLATION LEVEL (.+?)(?:\s+READ ONLY)?;", code, re.IGNORECASE
            )
            if match:
                level_str = match.group(1).strip()
                # Map SQL syntax back to camelCase values
                level_map = {
                    "READ COMMITTED": "read-committed",
                    "REPEATABLE READ": "repeatable-read",
                    "SERIALIZABLE": "serializable",
                }
                config["isolationLevel"] = level_map.get(level_str.upper(), level_str.lower())
            config["readOnly"] = bool(re.search(r"READ ONLY", code, re.IGNORECASE))
        return config
