# backend/app/services/pipelines/components/kinds/custom/run_stored_procedure.py

from __future__ import annotations

import re
from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:run-stored-procedure")
class RunStoredProcedureComponent(BasePipelineComponent):
    """Run Stored Procedure — executes a stored procedure with parameters."""

    def get_component_type(self) -> str:
        return "custom:run-stored-procedure"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        return ["sql"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration"]

    def get_label(self) -> str:
        return "Run Stored Procedure"

    def get_description(self) -> str:
        return "Execute a stored procedure with optional parameters"

    def get_icon(self) -> str:
        return "stored-procedure"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
                {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
                {"name": "procedureName", "type": "text", "label": "Procedure Name", "description": "Name of the stored procedure", "validation": {"required": True}, "order": 3},
                {"name": "parameters", "type": "textarea", "label": "Parameters", "description": "Procedure parameters", "order": 4},
                {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Maximum execution time", "defaultValue": 300, "order": 5},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "database": "",
            "schema": "",
            "procedureName": "",
            "parameters": "",
            "timeout": 300,
        }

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
            "sql": "CALL {{full_procedure_name}}({{params}});",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        database = config.get("database", "")
        schema = config.get("schema", "")
        procedure_name = config.get("procedure_name", "")
        parameters = config.get("parameters", [])

        parts = [p for p in (database, schema, procedure_name) if p]
        full_procedure_name = ".".join(parts)

        param_values = []
        for param in parameters:
            val = param.get("value", "")
            param_type = param.get("type", "string")
            if param_type == "string":
                param_values.append(f"'{val}'")
            else:
                param_values.append(str(val))

        return {
            "full_procedure_name": full_procedure_name,
            "params": ", ".join(param_values),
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
        match = re.search(r"CALL\s+(\S+)\((.*?)\);", code, re.IGNORECASE)
        if match:
            full_name = match.group(1)
            name_parts = full_name.split(".")
            if len(name_parts) == 3:
                config["database"] = name_parts[0]
                config["schema"] = name_parts[1]
                config["procedure_name"] = name_parts[2]
            elif len(name_parts) == 2:
                config["schema"] = name_parts[0]
                config["procedure_name"] = name_parts[1]
            else:
                config["procedure_name"] = name_parts[0]
        return config
