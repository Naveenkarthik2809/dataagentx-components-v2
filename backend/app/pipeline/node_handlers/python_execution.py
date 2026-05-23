"""
PythonNodeHandler — executes user-defined Python code in a RestrictedPython sandbox.
node_types: ["python-execution"]
"""
from __future__ import annotations

import asyncio
import logging
from typing import Any, Optional

from temporalio import activity

from app.pipeline.node_handlers import (
    BaseNodeHandler, NodeExecutionError, PythonNodeConfig, NodeConfigUnion
)

logger = logging.getLogger(__name__)


class PythonNodeHandler(BaseNodeHandler):
    """Executes Python code nodes using RestrictedPython for sandboxed execution."""

    node_types = ["python-execution"]
    activity_label = "python-execution"

    def prepare(
        self, node: dict, component: Any, context: "PipelineContext"
    ) -> Optional[PythonNodeConfig]:
        node_id   = node.get("id", "")
        node_name = node.get("label", "") or node.get("name", "") or node_id
        node_cfg  = node.get("config", {})

        code = (
            (getattr(component, "code", None) or "").strip()
            or node_cfg.get("code", "").strip()
        )
        if not code:
            logger.warning("Python node '%s' has no code defined — skipping.", node_name)
            return None

        return PythonNodeConfig(
            node_id=node_id,
            node_name=node_name,
            node_type="python-execution",
            is_dry_run=context.is_dry_run,
            code=code,
            input_vars=node_cfg.get("inputVars", {}),
            output_var=node_cfg.get("outputVar", None),
            timeout_seconds=int(node_cfg.get("timeoutSeconds", 60)),
            runtime_type=context.runtime_type,
            runtime_config=context.runtime_config,
        )

    @activity.defn(name="execute_python_node_handler")
    async def execute(self, config: PythonNodeConfig, context: Any) -> dict:
        """
        Execute Python code in a RestrictedPython sandbox.
        - Injects input_vars as locals
        - Injects IS_DRY_RUN flag
        - Captures output_var from local scope
        - Hard timeout via asyncio.wait_for
        """
        try:
            from RestrictedPython import compile_restricted, safe_globals
        except ImportError:
            raise NodeExecutionError(
                "RestrictedPython is not installed. Add 'RestrictedPython>=7.0' to requirements.txt."
            )

        safe_locals: dict[str, Any] = {**config.input_vars, "IS_DRY_RUN": config.is_dry_run}

        try:
            byte_code = compile_restricted(config.code, filename="<pipeline_node>", mode="exec")
        except SyntaxError as e:
            raise NodeExecutionError(
                f"Python node '{config.node_name}' syntax error: {e}"
            ) from e

        exec_globals = {**safe_globals, "__builtins__": safe_globals["__builtins__"]}

        def _run() -> None:
            exec(byte_code, exec_globals, safe_locals)  # noqa: S102

        try:
            loop = asyncio.get_event_loop()
            await asyncio.wait_for(
                loop.run_in_executor(None, _run),
                timeout=config.timeout_seconds,
            )
        except asyncio.TimeoutError:
            raise NodeExecutionError(
                f"Python node '{config.node_name}' timed out after {config.timeout_seconds}s"
            )
        except Exception as e:
            raise NodeExecutionError(
                f"Python node '{config.node_name}' runtime error: {e}"
            ) from e

        output_value = safe_locals.get(config.output_var) if config.output_var else None
        logger.info(
            "Python node '%s' completed. output_var=%r value_type=%s",
            config.node_name,
            config.output_var,
            type(output_value).__name__,
        )

        return {
            "status": "success",
            "node_id": config.node_id,
            "node_name": config.node_name,
            "output": {"result": output_value},
        }
