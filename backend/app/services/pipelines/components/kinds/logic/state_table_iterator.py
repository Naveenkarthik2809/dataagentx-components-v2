# backend/app/services/pipelines/components/kinds/logic/state_table_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:state-table-iterator")
class StateTableIteratorComponent(BasePipelineComponent):
    """State Table Iterator — iterates over a numeric sequence with start, end, and step."""

    def get_component_type(self) -> str:
        return "logic:state-table-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "State Table Iterator"

    def get_description(self) -> str:
        return "Iterate over a numeric sequence with start, end, and step values"

    def get_icon(self) -> str:
        return "state-table-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "startValue",
                    "type": "number",
                    "label": "Start Value",
                    "description": "Starting value of the sequence",
                    "defaultValue": 0,
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "endValue",
                    "type": "number",
                    "label": "End Value",
                    "description": "Ending value of the sequence",
                    "defaultValue": 10,
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "step",
                    "type": "number",
                    "label": "Step",
                    "description": "Increment between values",
                    "defaultValue": 1,
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "variableName",
                    "type": "text",
                    "label": "Variable Name",
                    "description": "Variable name for the current value",
                    "defaultValue": "i",
                    "validation": {"required": True},
                    "order": 4,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "startValue": 0,
            "endValue": 10,
            "step": 1,
            "variableName": "i",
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
            "sql": "-- State Table Iterator: {{variableName}} from {{startValue}} to {{endValue}} step {{step}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "startValue": str(config.get("startValue", 0)),
            "endValue": str(config.get("endValue", 10)),
            "step": str(config.get("step", 1)),
            "variableName": config.get("variableName", "i"),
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
        match = re.search(r"-- State Table Iterator: (\w+) from (\d+) to (\d+) step (\d+)", code)
        if match:
            config["variableName"] = match.group(1)
            config["startValue"] = int(match.group(2))
            config["endValue"] = int(match.group(3))
            config["step"] = int(match.group(4))
        return config
