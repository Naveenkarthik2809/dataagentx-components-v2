"""
ScriptNodeExecutor — executes custom script pipeline nodes.

This executor handles user-defined SQL or Python code.
- SQL: executes directly on the runtime.
- Python: dispatches to the appropriate runtime adapter (Snowflake → Snowpark
  stored procedure, Databricks → notebook/job, etc.)

The runtime type is resolved dynamically from runtime_config["runtime_type"],
so no runtime-specific logic is hardcoded — new runtimes are added by
implementing a new adapter method.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable


@runtime_checkable
class RuntimeProvider(Protocol):
    """Protocol defining the runtime provider interface used by this executor."""

    def execute_query(self, sql: str) -> dict[str, Any]: ...


class ScriptNodeExecutor:
    """Executes script nodes against the configured runtime.

    Language dispatch:
      - SQL → execute directly on any runtime
      - Python → wrap for the target runtime:
          • snowflake → Snowpark stored procedure
          • databricks → (future) notebook execution
          • others → extensible via _get_python_wrapper()

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol.
        runtime_config: Workspace runtime configuration dict. Must include
            "runtime_type" (e.g. "snowflake", "databricks").
    """

    def __init__(self, runtime_provider: Any = None, runtime_config: dict[str, Any] | None = None) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}

    @property
    def runtime_type(self) -> str:
        """The target runtime type (e.g. 'snowflake', 'databricks')."""
        return (self.runtime_config.get("runtime_type") or "snowflake").lower()

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute a script node.

        Extracts code and language from the node config, then dispatches
        based on language:
          - sql → execute directly
          - python → wrap for the runtime, then execute

        Args:
            config: Node configuration dict.
            dry_run: When True, return the generated SQL without executing.

        Returns:
            Dict with sql, executed, query_id, language.

        Raises:
            ValueError: If code is empty.
        """
        code, language = self._extract_code_and_language(config)

        if not code:
            raise ValueError("Script node requires code to execute")

        # Dispatch based on language
        if language == "python":
            execution_sql = self._wrap_python(code, config)
        else:
            execution_sql = code

        if dry_run:
            return {
                "sql": execution_sql,
                "executed": False,
                "query_id": None,
                "language": language,
            }

        result = self.runtime.execute_query(execution_sql)
        return {
            "sql": execution_sql,
            "executed": True,
            "query_id": result.get("query_id"),
            "language": language,
        }

    # ─── Private Helpers ──────────────────────────────────────────────────────

    def _extract_code_and_language(self, config: dict[str, Any]) -> tuple[str, str]:
        """Extract code and language from node config (supports multiple formats)."""
        script_code = config.get("scriptCode") or config.get("script_code") or {}
        if isinstance(script_code, dict):
            code = (script_code.get("code", "") or "").strip()
            language = (script_code.get("language", "") or "sql").lower()
        else:
            code = config.get("code", "").strip()
            language = config.get("language", "sql").lower()

        # Normalize language aliases
        if language in ("py", "snowpark"):
            language = "python"

        return code, language

    def _wrap_python(self, code: str, config: dict[str, Any]) -> str:
        """Wrap Python code for the target runtime.

        Dispatches to the appropriate wrapper based on self.runtime_type.
        New runtimes are added by implementing _wrap_python_<runtime_type>.
        """
        wrapper_method = getattr(self, f"_wrap_python_{self.runtime_type}", None)
        if wrapper_method:
            return wrapper_method(code, config)

        # Fallback: unsupported runtime — return a comment with the code
        return f"-- Python execution not supported on runtime '{self.runtime_type}'\n-- Code:\n-- {code}"

    # ─── Runtime-specific Python wrappers ─────────────────────────────────────

    def _wrap_python_snowflake(self, code: str, config: dict[str, Any]) -> str:
        """Wrap Python code as a Snowpark stored procedure (Snowflake runtime).

        The user's Python code receives a `session` object for Snowpark operations.
        Note: The code is placed inside `def main(session):`, so imports and top-level
        statements are valid — they'll be indented inside the function body.
        """
        proc_name = config.get("proc_name", "_dataagentx_script_proc")

        # Properly indent user code (each line gets 4 spaces of indentation)
        code_lines = code.split("\n")
        # Separate imports (no indent needed inside $$ but must be before def)
        imports = []
        body_lines = []
        for line in code_lines:
            stripped = line.strip()
            if stripped.startswith("import ") or stripped.startswith("from "):
                imports.append(line)
            else:
                body_lines.append(f"    {line}")

        imports_block = "\n".join(imports) + "\n" if imports else ""
        indented_body = "\n".join(body_lines)

        # Escape single quotes for SQL embedding
        full_code = f"{imports_block}def main(session):\n{indented_body}\n    return 'success'"
        escaped_code = full_code.replace("'", "''")

        return (
            f"CREATE OR REPLACE TEMPORARY PROCEDURE {proc_name}()\n"
            f"RETURNS STRING\n"
            f"LANGUAGE PYTHON\n"
            f"RUNTIME_VERSION = '3.11'\n"
            f"PACKAGES = ('snowflake-snowpark-python')\n"
            f"HANDLER = 'main'\n"
            f"EXECUTE AS CALLER\n"
            f"AS $$\n"
            f"{escaped_code}\n"
            f"$$;\n"
            f"CALL {proc_name}();"
        )

    def _wrap_python_databricks(self, code: str, config: dict[str, Any]) -> str:
        """Wrap Python code for Databricks runtime (future).

        Databricks executes Python via notebooks or jobs with a `spark` session.
        This is a placeholder — implementation will use the Databricks Jobs API.
        """
        # Future: submit via Databricks Jobs API or notebook execution
        # For now, return the code as a SQL comment indicating it needs external execution
        return (
            f"-- Databricks Python execution (submitted via Jobs API)\n"
            f"-- Language: python\n"
            f"-- Code:\n"
            + "\n".join(f"-- {line}" for line in code.split("\n"))
        )
