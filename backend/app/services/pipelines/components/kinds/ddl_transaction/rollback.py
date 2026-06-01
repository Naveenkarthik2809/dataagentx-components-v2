# backend/app/services/pipelines/components/kinds/ddl_transaction/rollback.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transaction:rollback")
class RollbackTransactionComponent(BasePipelineComponent):
    """Rollback Transaction — rolls back the current database transaction."""

    def get_component_type(self) -> str:
        return "transaction:rollback"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Rollback Transaction"

    def get_description(self) -> str:
        return "Roll back the current database transaction"

    def get_icon(self) -> str:
        return "transaction-rollback"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "savepoint",
                    "type": "text",
                    "label": "Savepoint",
                    "validation": {"required": False},
                    "order": 1,
                },
                {
                    "name": "reason",
                    "type": "textarea",
                    "label": "Reason",
                    "description": "Reason for rollback (for audit logging)",
                    "validation": {"required": False},
                    "order": 2,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"subtype": "rollback", "savepoint": "", "reason": ""}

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
            "sql": "ROLLBACK{{savepointClause}};{{reasonComment}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        savepoint = config.get("savepoint", "")
        reason = config.get("reason", "")
        savepoint_clause = f" TO SAVEPOINT {savepoint}" if savepoint else ""
        reason_comment = f" /* {reason} */" if reason else ""
        return {
            "savepointClause": savepoint_clause,
            "reasonComment": reason_comment,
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

        config: dict[str, Any] = {"subtype": "rollback"}
        sp_match = re.search(r"TO SAVEPOINT\s+(\w+)", code, re.IGNORECASE)
        if sp_match:
            config["savepoint"] = sp_match.group(1)
        reason_match = re.search(r"/\*\s*(.+?)\s*\*/", code)
        if reason_match:
            config["reason"] = reason_match.group(1)
        return config
