"""
JVM Language Executor — executes Java/Scala code on the runtime.

Handles: java, scala

JVM languages (Java, Scala) execute on the runtime as:
- Stored Procedures (Snowflake Java/Scala UDFs)
- Spark jobs (Databricks Scala)
- Inline procedure calls

The "code" for JVM nodes is typically:
1. A CREATE PROCEDURE / CREATE FUNCTION statement + CALL
2. A pre-registered procedure name to CALL
3. Scala Spark code submitted via Databricks Jobs API

For Snowflake: Java/Scala runs as stored procedures or UDFs.
For Databricks: Scala runs as Spark jobs.

The executor wraps the code appropriately and delegates to
provider.execute_query() for SQL-based invocation, or a future
provider.submit_job() for async job submission.
"""
from __future__ import annotations

import logging
from typing import Any

from app.pipeline.language_executors import BaseLanguageExecutor, register_language_executor

logger = logging.getLogger(__name__)


@register_language_executor("java", "scala")
class JvmExecutor(BaseLanguageExecutor):
    """
    Executes Java/Scala code on the runtime.

    Strategy:
    - If code starts with CREATE/CALL/ALTER → execute as SQL (procedure management)
    - If code is a procedure name → wrap in CALL statement
    - Otherwise → attempt to execute as-is via provider.execute_query()

    Future: For Databricks Scala jobs, this will use provider.submit_job()
    when that method is implemented.
    """

    languages = ["java", "scala"]

    def execute(
        self,
        code: str,
        runtime_provider: Any,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        node_id = context["node_id"]
        node_name = context.get("node_name", node_id)

        logger.info("JvmExecutor: executing '%s' (language=%s, len=%d)",
                    node_name, self._detect_language(code), len(code))

        # Determine execution strategy
        stripped = code.strip()
        upper = stripped.upper()

        if any(upper.startswith(prefix) for prefix in (
            "CREATE ", "CALL ", "ALTER ", "DROP ", "EXECUTE ",
        )):
            # SQL-based procedure management or invocation
            sql = stripped
        elif "\n" not in stripped and "(" not in stripped:
            # Looks like a bare procedure name — wrap in CALL
            sql = f"CALL {stripped}()"
        else:
            # Multi-line code — assume it's a CREATE + CALL pattern
            sql = stripped

        try:
            result = runtime_provider.execute_query(sql)
            query_ids = result if isinstance(result, dict) else {}
            logger.info("JvmExecutor '%s' complete: %s", node_name, query_ids)
            return {
                "status": "success",
                "node_id": node_id,
                "node_name": node_name,
                "query_ids": query_ids,
            }
        except Exception as e:
            logger.error("JvmExecutor '%s' failed: %s", node_name, e)
            return {
                "status": "failed",
                "node_id": node_id,
                "node_name": node_name,
                "error": str(e),
            }

    def validate(self, code: str) -> dict[str, Any]:
        """Basic validation — check for empty code."""
        if not code.strip():
            return {"valid": False, "error": "Empty code"}
        return {"valid": True}

    def _detect_language(self, code: str) -> str:
        """Heuristic to detect Java vs Scala from code content."""
        if "public class" in code or "public static" in code:
            return "java"
        if "def " in code and "val " in code:
            return "scala"
        return "jvm"
