# backend/app/services/pipelines/components/kinds/custom/todo.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:todo")
class TodoComponent(BasePipelineComponent):
    """Todo — placeholder node for planned but unimplemented pipeline steps."""

    def get_component_type(self) -> str:
        return "custom:todo"

    def get_execution_role(self) -> str:
        return "skip"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Todo"

    def get_description(self) -> str:
        return "Placeholder for a planned but unimplemented pipeline step"

    def get_icon(self) -> str:
        return "todo"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "taskDescription", "type": "textarea", "label": "Task Description", "description": "Description of the task", "validation": {"required": True}, "order": 1},
                {"name": "assignee", "type": "text", "label": "Assignee", "description": "Person assigned to this task", "order": 2},
                {"name": "priority", "type": "select", "label": "Priority", "description": "Task priority level", "options": [{"label": "Low", "value": "low"}, {"label": "Medium", "value": "medium"}, {"label": "High", "value": "high"}, {"label": "Critical", "value": "critical"}], "defaultValue": "medium", "validation": {"required": True}, "order": 3},
                {"name": "status", "type": "select", "label": "Status", "description": "Current task status", "options": [{"label": "Pending", "value": "pending"}, {"label": "In Progress", "value": "in-progress"}, {"label": "Done", "value": "done"}], "defaultValue": "pending", "validation": {"required": True}, "order": 4},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "taskDescription": "",
            "assignee": "",
            "priority": "medium",
            "status": "pending",
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=False,
            supported_pipeline_types=["orchestration", "transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "-- TODO: {{description}}{{assignee_comment}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        description = config.get("description", "")
        assignee = config.get("assignee", "")
        assignee_comment = f"\n-- Assignee: {assignee}" if assignee else ""

        return {
            "description": description or "Not specified",
            "assignee_comment": assignee_comment,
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
        desc_match = re.search(r"-- TODO:\s*(.+)", code)
        if desc_match:
            config["description"] = desc_match.group(1).strip()
        assignee_match = re.search(r"-- Assignee:\s*(.+)", code)
        if assignee_match:
            config["assignee"] = assignee_match.group(1).strip()
        return config
