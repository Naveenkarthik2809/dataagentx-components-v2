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


    # ─── Component Execution ──────────────────────────────────────────────

    def get_input_contract(self) -> dict[str, Any]:
        return {"requires_parquet": False, "min_inputs": 0}

    def get_output_contract(self) -> dict[str, Any]:
        return {"produces_parquet": False, "produces_table_ref": True}

    async def execute(self, config: dict[str, Any], context: "Any") -> "Any":
        """
        Execute user script on the runtime. Fully runtime-agnostic.

        Handles both SQL and Python dynamically:
        - SQL: executes via provider.execute_query()
        - Python: executes via provider.get_python_execution_context()

        The language is determined from the scriptCode config field.
        If input is table_ref, replaces source_data in the code.
        """
        from app.pipeline.component_context import ComponentResult
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.activities._session import create_provider_session
        import logging
        import time

        logger = logging.getLogger(__name__)
        start_time = time.perf_counter()
        node_id = config.get("node_id", context.node_id)

        # Determine execution language dynamically from config
        exec_language = self.get_execution_language(config)

        # Get the code
        code = self.config_to_code(config, exec_language).strip()
        if not code or code.startswith("-- Script node"):
            return ComponentResult.success(
                output_artifacts=context.input_artifacts or [],
                metrics={"mode": "pass_through", "reason": "no_code"},
            )

        # Connect to runtime
        try:
            provider = get_runtime_provider(context.runtime_type, context.runtime_config)
            create_provider_session(provider, context.runtime_config)
        except Exception as e:
            return ComponentResult.failed(f"Failed to connect to runtime: {e}")

        # Replace source_data placeholder if input is a table reference
        if context.input_artifacts:
            input_artifact = context.input_artifacts[0]
            if input_artifact.startswith("table_ref::"):
                source_ref = input_artifact.replace("table_ref::", "")
                if not source_ref.startswith("(") and not source_ref.startswith('"'):
                    source_ref = provider.quote_identifier(source_ref)
                code = code.replace("source_data", source_ref)

        # Execute based on language
        if exec_language == "sql":
            # SQL: execute directly on runtime
            logger.info("[script] node=%s — executing SQL (%d chars)", node_id[:8], len(code))

            try:
                provider.execute_query(code)
            except Exception as e:
                return ComponentResult.failed(f"Script SQL execution failed: {e}")

            # If the SQL was a SELECT-producing query, create a staging table
            # Otherwise (DDL, DML), just pass through
            code_upper = code.upper().strip()
            if code_upper.startswith("SELECT") or code_upper.startswith("WITH"):
                safe_node = node_id.replace("-", "_").replace("::", "_")[:20]
                staging_name = f"__stage_{context.run_id.replace('-', '')[:8]}_{safe_node}"
                try:
                    result = provider.create_staging_table(staging_name, code)
                    row_count = result.get("row_count", 0)
                    output = [f"table_ref::{staging_name}"]
                except Exception:
                    # If staging fails, it's likely a DML that already executed
                    output = context.input_artifacts or []
                    row_count = 0
            else:
                output = context.input_artifacts or []
                row_count = 0

        elif exec_language == "python":
            # Python: execute via provider's Python execution context
            logger.info("[script] node=%s — executing Python (%d chars)", node_id[:8], len(code))

            try:
                exec_context = provider.get_python_execution_context()
                # Add input table reference to context if available
                if context.input_artifacts:
                    input_artifact = context.input_artifacts[0]
                    if input_artifact.startswith("table_ref::"):
                        source_ref = input_artifact.replace("table_ref::", "")
                        exec_context["source_table"] = source_ref

                # Execute the Python code
                exec(code, exec_context)

                # Check if the code produced a result DataFrame
                result_df = exec_context.get("result") or exec_context.get("df")
                if result_df is not None:
                    # Write result to target table if configured
                    target_table = config.get("target_table", "")
                    if target_table:
                        provider.write_dataframe_to_table(result_df, target_table, mode="overwrite")

                output = context.input_artifacts or []
                row_count = 0
            except Exception as e:
                return ComponentResult.failed(f"Script Python execution failed: {e}")
        else:
            return ComponentResult.failed(f"Unsupported script language: {exec_language}")

        duration_ms = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[script] node=%s — %s script executed in %dms",
            node_id[:8], exec_language, duration_ms,
        )

        return ComponentResult.success(
            output_artifacts=output,
            metrics={
                "duration_ms": duration_ms,
                "language": exec_language,
                "code_length": len(code),
                "mode": "runtime_sql" if exec_language == "sql" else "runtime_python",
            },
        )
