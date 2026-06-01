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
            "fields": []
        }

    def get_default_config(self) -> dict[str, Any]:
        return {"subtype": "rollback"}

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
            "sql": "ROLLBACK;",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {}

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        if language not in self.get_supported_languages():
            raise ValueError(
                f"Language '{language}' not supported by {self.get_component_type()}. "
                f"Supported: {self.get_supported_languages()}"
            )
        return "ROLLBACK;"

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        return {"subtype": "rollback"}
