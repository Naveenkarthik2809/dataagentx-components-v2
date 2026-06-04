# backend/app/services/pipelines/components/kinds/custom/script.py

from __future__ import annotations

from typing import Any

from ...base import BasePipelineComponent, ComponentCapabilities
from ...factory import register_component


@register_component("custom:script")
class ScriptComponent(BasePipelineComponent):
    """Custom Script — executes a user-defined script in the target language.

    The script node supports any language the runtime can execute.
    For Snowflake: SQL runs directly, Python runs via Snowpark stored procedure.
    The language is determined dynamically from the user's code editor selection.
    """

    def get_component_type(self) -> str:
        return "custom:script"

    def get_execution_role(self) -> str:
        return "action"

    def get_category(self) -> str:
        return "custom"

    def get_supported_languages(self) -> list[str]:
        # Script nodes support SQL and Python — execution runtime handles the dispatch
        return ["sql", "python"]

    def get_supported_pipeline_types(self) -> list[str]:
        return ["orchestration", "transformation"]

    def get_label(self) -> str:
        return "Script"

    def get_description(self) -> str:
        return "Execute a user-defined script"

    def get_icon(self) -> str:
        return "script"

    def get_config_schema(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "scriptCode", "type": "code-editor", "label": "Script Code", "description": "Write your script using the code editor (language selectable inside)", "validation": {"required": True}, "order": 1},
                {"name": "timeout", "type": "number", "label": "Timeout (seconds)", "description": "Maximum execution time", "defaultValue": 300, "order": 2},
                {"name": "environmentVariables", "type": "key-value-list", "label": "Environment Variables", "description": "Environment variables as key-value pairs", "order": 3},
            ]
        }

    def get_default_config(self) -> dict[str, Any]:
        return {
            "scriptCode": {"code": "", "language": "sql"},
            "timeout": 300,
            "environmentVariables": [],
        }

    def get_capabilities(self) -> ComponentCapabilities:
        return ComponentCapabilities(
            can_generate_code=True,
            can_preview=False,
            supports_dry_run=True,
            is_executable=True,
            supported_pipeline_types=["orchestration", "transformation"],
        )

    def get_templates(self) -> dict[str, str]:
        return {
            "sql": "{{script}}",
            "python": "{{script}}",
        }

    def build_placeholders(self, config: dict[str, Any], language: str) -> dict[str, str]:
        # Extract code from the scriptCode field (code-editor stores {code, language})
        script_code = config.get("script_code") or config.get("scriptCode") or {}
        if isinstance(script_code, dict):
            code = script_code.get("code", "")
        elif isinstance(script_code, str):
            code = script_code
        else:
            code = ""

        # Fallback: check for raw "code" or "script" fields
        if not code:
            code = config.get("code", "") or config.get("script", "")

        return {"script": code}

    def config_to_code(self, config: dict[str, Any], language: str) -> str:
        """Return the user's script code directly — no template wrapping needed.

        The language parameter determines how the code will be executed:
        - sql: executed directly on the runtime
        - python/snowpark: wrapped in a Snowpark stored procedure by the executor
        """
        # Extract code and language from scriptCode field
        script_code = config.get("script_code") or config.get("scriptCode") or {}
        if isinstance(script_code, dict):
            code = script_code.get("code", "")
            code_language = (script_code.get("language", "") or "").lower()
        elif isinstance(script_code, str):
            code = script_code
            code_language = ""
        else:
            code = config.get("code", "") or config.get("script", "")
            code_language = ""

        if not code:
            # Return a comment placeholder
            return f"-- Script node ({language})\n-- No code configured"

        # If the requested language matches the code's language, return as-is
        # If mismatched (e.g. asking for SQL but code is Python), still return the code
        # — the executor will handle wrapping for the target runtime
        return code.strip()

    def code_to_config(self, code: str, language: str) -> dict[str, Any]:
        return {
            "scriptCode": {"code": code.strip(), "language": language},
        }

    def get_execution_language(self, config: dict[str, Any]) -> str:
        """Determine the actual execution language from the scriptCode config.

        This is used by the execution engine to decide how to run the code:
        - "sql" → execute directly on runtime
        - "python" → wrap in Snowpark stored procedure
        """
        script_code = config.get("script_code") or config.get("scriptCode") or {}
        if isinstance(script_code, dict):
            lang = (script_code.get("language", "") or "").lower()
            if lang in ("python", "snowpark"):
                return "python"
            return "sql"
        return "sql"
