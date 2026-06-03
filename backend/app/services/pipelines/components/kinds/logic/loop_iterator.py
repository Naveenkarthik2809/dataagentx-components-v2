# backend/app/services/pipelines/components/kinds/logic/loop_iterator.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("logic:loop-iterator")
class LoopIteratorComponent(BasePipelineComponent):
    """Loop Iterator — iterates with a numeric loop from start to end with a step."""

    def get_component_type(self) -> str:
        return "logic:loop-iterator"

    def get_execution_role(self) -> str:
        return "logic"

    def get_category(self) -> str:
        return "logic"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Loop Iterator"

    def get_description(self) -> str:
        return "Iterate with a numeric loop from start to end with a step"

    def get_icon(self) -> str:
        return "loop-iterator"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {
                    "name": "variableName",
                    "type": "text",
                    "label": "Variable Name",
                    "description": "Loop variable name",
                    "defaultValue": "i",
                    "validation": {"required": True},
                    "order": 1,
                },
                {
                    "name": "startValue",
                    "type": "number",
                    "label": "Start Value",
                    "description": "Starting value",
                    "defaultValue": 0,
                    "validation": {"required": True},
                    "order": 2,
                },
                {
                    "name": "endValue",
                    "type": "number",
                    "label": "End Value",
                    "description": "Ending value",
                    "defaultValue": 10,
                    "validation": {"required": True},
                    "order": 3,
                },
                {
                    "name": "step",
                    "type": "number",
                    "label": "Step",
                    "description": "Increment per iteration",
                    "defaultValue": 1,
                    "validation": {"required": True},
                    "order": 4,
                },
                {
                    "name": "breakCondition",
                    "type": "textarea",
                    "label": "Break Condition",
                    "description": "Expression that stops the loop when true",
                    "order": 5,
                },
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "variableName": "i",
            "startValue": 0,
            "endValue": 10,
            "step": 1,
            "breakCondition": "",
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
            "sql": "-- Loop Iterator: {{variableName}} from {{startValue}} to {{endValue}} step {{step}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        return {
            "variableName": config.get("variableName", "i"),
            "startValue": str(config.get("startValue", 0)),
            "endValue": str(config.get("endValue", 10)),
            "step": str(config.get("step", 1)),
            "breakCondition": config.get("breakCondition", ""),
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
        match = re.search(r"-- Loop Iterator: (\w+) from (\d+) to (\d+) step (\d+)", code)
        if match:
            config["variableName"] = match.group(1)
            config["startValue"] = int(match.group(2))
            config["endValue"] = int(match.group(3))
            config["step"] = int(match.group(4))
        return config
