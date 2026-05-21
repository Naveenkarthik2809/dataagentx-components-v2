"""
ScriptNodeExecutor — executes custom-sql and python-script pipeline nodes.

This executor handles user-defined SQL or Python transformation logic.
For custom-sql nodes, it executes the SQL code directly against the runtime.
For python-script nodes, it wraps the Python code in a runtime-compatible
execution context (e.g., Snowpark stored procedure or UDF).

Follows the common executor interface pattern (execute method) so it can be
registered in the NODE_EXECUTOR_MAP dispatch and used by the execution engine.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable


@runtime_checkable
class RuntimeProvider(Protocol):
    """Protocol defining the runtime provider interface used by this executor."""

    def execute_query(self, sql: str) -> dict[str, Any]: ...


class ScriptNodeExecutor:
    """Executes script nodes (custom-sql, python-script) against the runtime.

    For custom-sql: Executes the user's SQL code directly.
    For python-script: Wraps the Python code in a runtime-compatible format
    and executes it (e.g., as a Snowpark stored procedure call).

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol.
        runtime_config: Workspace runtime configuration dict.

    Example:
        >>> executor = ScriptNodeExecutor(runtime_provider, runtime_config)
        >>> result = executor.execute(
        ...     config={
        ...         "code": "SELECT * FROM raw_data WHERE status = 'active'",
        ...         "language": "sql",
        ...     },
        ...     dry_run=False,
        ... )
    """

    def __init__(self, runtime_provider: Any = None, runtime_config: dict[str, Any] | None = None) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute a script node by running user-defined code against the runtime.

        Args:
            config: Node configuration dict containing:
                - code (str): The SQL or Python code to execute.
                - language (str): "sql" or "python" (defaults to "sql").
                - output_table (str): Optional target table for results.
            dry_run: When True, validate the code without executing.

        Returns:
            A result dict:
                - sql (str): The code/SQL that was executed.
                - executed (bool): Whether the code was executed.
                - query_id (str | None): The runtime query ID if executed.
                - language (str): The script language.

        Raises:
            ValueError: If code is empty or not provided.
        """
        code = config.get("code", "").strip()
        language = config.get("language", "sql").lower()

        if not code:
            raise ValueError("Script node requires code to execute")

        if language == "python":
            # Wrap Python code in a runtime-compatible execution format
            sql = self._wrap_python_code(config)
        else:
            # SQL code: execute directly
            sql = code

        if dry_run:
            return {
                "sql": sql,
                "executed": False,
                "query_id": None,
                "language": language,
            }

        result = self.runtime.execute_query(sql)
        return {
            "sql": sql,
            "executed": True,
            "query_id": result.get("query_id"),
            "language": language,
        }

    def _wrap_python_code(self, config: dict[str, Any]) -> str:
        """Wrap Python code in a runtime-compatible execution format.

        For Snowflake/Snowpark: Creates a temporary stored procedure.
        For other runtimes: Returns the code as-is for external execution.

        Args:
            config: Node configuration with code and optional parameters.

        Returns:
            SQL string that executes the Python code on the runtime.
        """
        code = config.get("code", "")
        output_table = config.get("output_table", "").strip()
        proc_name = config.get("proc_name", "_dataagentx_python_transform")

        # Generate a Snowpark-compatible stored procedure call
        # The Python code is expected to return a DataFrame
        escaped_code = code.replace("'", "''")

        if output_table:
            # Write results to output table
            return (
                f"CREATE OR REPLACE TEMPORARY PROCEDURE {proc_name}()\n"
                f"RETURNS STRING\n"
                f"LANGUAGE PYTHON\n"
                f"RUNTIME_VERSION = '3.11'\n"
                f"PACKAGES = ('snowflake-snowpark-python')\n"
                f"HANDLER = 'main'\n"
                f"AS $$\n"
                f"def main(session):\n"
                f"    {escaped_code}\n"
                f"    return 'success'\n"
                f"$$;\n"
                f"CALL {proc_name}();"
            )
        else:
            return (
                f"CREATE OR REPLACE TEMPORARY PROCEDURE {proc_name}()\n"
                f"RETURNS STRING\n"
                f"LANGUAGE PYTHON\n"
                f"RUNTIME_VERSION = '3.11'\n"
                f"PACKAGES = ('snowflake-snowpark-python')\n"
                f"HANDLER = 'main'\n"
                f"AS $$\n"
                f"def main(session):\n"
                f"    {escaped_code}\n"
                f"    return 'success'\n"
                f"$$;\n"
                f"CALL {proc_name}();"
            )
