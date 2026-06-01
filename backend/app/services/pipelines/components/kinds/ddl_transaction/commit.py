# backend/app/services/pipelines/components/kinds/ddl_transaction/commit.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("transaction:commit")
class CommitTransactionComponent(BasePipelineComponent):
    """Commit Transaction — commits the current database transaction."""

    def get_component_type(self) -> str:
        return "transaction:commit"

    def get_execution_role(self) -> str:
        return "ddl"

    def get_category(self) -> str:
        return "ddl-transaction"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Commit Transaction"

    def get_description(self) -> str:
        return "Commit the current database transaction"

    def get_icon(self) -> str:
        return "transaction-commit"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "comment",
                    "type": "text",
                    "label": "Comment",
                    "description": "Optional commit comment for audit logging",
                    "validation": {"required": False},
                    "order": 1,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "subtype": "commit",
            "comment": "",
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
            "sql": "COMMIT{{commentClause}};",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        comment = config.get("comment", "")
        comment_clause = f" /* {comment} */" if comment else ""
        return {
            "commentClause": comment_clause,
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

        config: dict[str, Any] = {"subtype": "commit"}
        if language == "sql":
            comment_match = re.search(r"/\*\s*(.+?)\s*\*/", code)
            if comment_match:
                config["comment"] = comment_match.group(1)
        return config
