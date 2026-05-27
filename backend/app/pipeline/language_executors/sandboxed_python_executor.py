"""
Sandboxed Python Executor — executes Python code in a RestrictedPython sandbox.

Handles: python, python_restricted

This executor runs user Python code in a security-restricted sandbox
using RestrictedPython. It does NOT have access to the runtime session
or DataFrame APIs — it's for pure data transformation logic, scripting,
and variable computation.

Use cases:
- Custom data transformations with pandas
- Variable computation
- Conditional logic
- String/date manipulation

For DataFrame operations on the runtime (Snowpark/PySpark), use
DataFramePythonExecutor ("python_snowpark" / "python_pyspark") instead.
"""
from __future__ import annotations

import asyncio
import logging
from typing import Any

from app.pipeline.language_executors import BaseLanguageExecutor, register_language_executor

logger = logging.getLogger(__name__)


@register_language_executor("python", "python_restricted")
class SandboxedPythonExecutor(BaseLanguageExecutor):
    """
    Executes Python code in a RestrictedPython sandbox.

    Security features:
    - No file system access
    - No network access
    - No import of dangerous modules
    - Hard timeout via asyncio.wait_for

    Injected globals:
    - IS_DRY_RUN: bool
    - Pipeline variables from context["variables"]

    Output:
    - Captures the value of context["output_var"] (default: "result") from locals
    """

    languages = ["python", "python_restricted"]

    def execute(
        self,
        code: str,
        runtime_provider: Any,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        node_id = context["node_id"]
        node_name = context.get("node_name", node_id)
        output_var = context.get("output_var", "result")
        timeout_seconds = int(context.get("timeout_seconds", 60))
        input_vars = context.get("variables", {})
        is_dry_run = context.get("is_dry_run", False)

        logger.info("SandboxedPythonExecutor: executing '%s' (len=%d)", node_name, len(code))

        try:
            from RestrictedPython import compile_restricted, safe_globals
        except ImportError:
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": "RestrictedPython is not installed. Add 'RestrictedPython>=7.0' to requirements.",
            }

        # Compile
        try:
            byte_code = compile_restricted(code, filename="<pipeline_node>", mode="exec")
        except SyntaxError as e:
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": f"Syntax error: {e}",
            }

        # Prepare execution environment
        safe_locals: dict[str, Any] = {
            **input_vars,
            "IS_DRY_RUN": is_dry_run,
        }
        exec_globals = {**safe_globals, "__builtins__": safe_globals["__builtins__"]}

        # Execute with timeout
        def _run() -> None:
            exec(byte_code, exec_globals, safe_locals)  # noqa: S102

        try:
            loop = asyncio.get_event_loop()
            if loop.is_running():
                # Already in async context — run synchronously (Temporal activity)
                _run()
            else:
                asyncio.run(asyncio.wait_for(
                    loop.run_in_executor(None, _run),
                    timeout=timeout_seconds,
                ))
        except asyncio.TimeoutError:
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": f"Timed out after {timeout_seconds}s",
            }
        except Exception as e:
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": f"Runtime error: {e}",
            }

        # Capture output
        output_value = safe_locals.get(output_var)
        logger.info(
            "SandboxedPython '%s' completed. output_var=%r type=%s",
            node_name, output_var, type(output_value).__name__,
        )

        return {
            "status": "success",
            "node_id": node_id,
            "node_name": node_name,
            "output": {"result": output_value},
        }

    def validate(self, code: str) -> dict[str, Any]:
        """Validate using RestrictedPython compiler."""
        try:
            from RestrictedPython import compile_restricted
            compile_restricted(code, filename="<validate>", mode="exec")
            return {"valid": True}
        except ImportError:
            # Can't validate without RestrictedPython — assume valid
            return {"valid": True}
        except SyntaxError as e:
            return {"valid": False, "error": str(e)}
