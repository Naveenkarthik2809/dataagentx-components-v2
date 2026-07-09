# Language Executors

A factory-pattern registry for multi-language code execution in pipeline nodes.

## Architecture

```
Language Executor (HOW to run)  ×  Runtime Provider (WHERE to run)
─────────────────────────────      ──────────────────────────────
SqlExecutor                        SnowflakeRuntimeProvider
DataFramePythonExecutor            DatabricksRuntimeProvider
SandboxedPythonExecutor            BigQueryRuntimeProvider
JvmExecutor                        PostgresRuntimeProvider
YourNewExecutor                    YourNewProvider
```

Language executors know **how** to run code in a specific language.
Runtime providers know **where** to run it and provide the session/context.
They compose via the provider interface.

## Supported Languages

| Language ID | Executor | Description |
|-------------|----------|-------------|
| `sql` | SqlExecutor | Standard SQL on any runtime |
| `snowsql` | SqlExecutor | Snowflake-specific SQL dialect |
| `python_snowpark` | DataFramePythonExecutor | Python with Snowpark session |
| `python_pyspark` | DataFramePythonExecutor | Python with PySpark session |
| `python_dataframe` | DataFramePythonExecutor | Generic DataFrame Python |
| `python` | SandboxedPythonExecutor | RestrictedPython sandbox (no runtime) |
| `python_restricted` | SandboxedPythonExecutor | Alias for sandboxed Python |
| `java` | JvmExecutor | Java stored procedures / UDFs |
| `scala` | JvmExecutor | Scala Spark jobs / procedures |

## Adding a New Language

### Step 1: Create the executor file

Create `backend/app/pipeline/language_executors/my_language_executor.py`:

```python
"""
My Language Executor — executes MyLang code on the runtime.
"""
from __future__ import annotations

import logging
from typing import Any

from app.pipeline.language_executors import BaseLanguageExecutor, register_language_executor

logger = logging.getLogger(__name__)


@register_language_executor("my_language", "my_alias")
class MyLanguageExecutor(BaseLanguageExecutor):
    """Executes MyLang code."""

    languages = ["my_language", "my_alias"]

    def execute(
        self,
        code: str,
        runtime_provider: Any,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        node_id = context["node_id"]
        node_name = context.get("node_name", node_id)

        # Your execution logic here
        # Use runtime_provider methods:
        #   - runtime_provider.execute_query(sql)
        #   - runtime_provider.get_python_execution_context()
        #   - runtime_provider.write_dataframe_to_table(df, table, mode)
        #   - runtime_provider.execute_scalar_query(sql)
        #   - runtime_provider.execute_query_to_rows(sql)

        result = runtime_provider.execute_query(code)

        return {
            "status": "success",
            "node_id": node_id,
            "node_name": node_name,
            "query_ids": result,
        }

    def validate(self, code: str) -> dict[str, Any]:
        """Optional: syntax validation without execution."""
        if not code.strip():
            return {"valid": False, "error": "Empty code"}
        return {"valid": True}
```

### Step 2: Register the import

Add to `__init__.py`:

```python
from app.pipeline.language_executors.my_language_executor import *  # noqa: F401, F403, E402
```

### Step 3: Done

The executor is now available via:
```python
from app.pipeline.language_executors import get_language_executor

executor = get_language_executor("my_language")
result = executor.execute(code, provider, context)
```

The unified `execute_node_code` Temporal activity will automatically dispatch to it.

## Execution Context

Every executor receives a `context` dict with these keys:

| Key | Type | Description |
|-----|------|-------------|
| `node_id` | str | Unique node identifier |
| `node_name` | str | Human-readable node name |
| `source_table` | str | Upstream table reference (may be empty) |
| `target_table` | str | Where to write results (may be empty) |
| `write_mode` | str | "overwrite" or "append" |
| `variables` | dict | Pipeline variables (user-defined) |
| `is_dry_run` | bool | Whether this is a dry run |
| `output_var` | str | Variable name to capture from locals |
| `post_processing` | dict | Scalar/grid variable definitions |
| `timeout_seconds` | int | Execution timeout |

## Runtime Provider Methods Available

Executors can use any method from the runtime provider:

| Method | Use Case |
|--------|----------|
| `execute_query(sql)` | Run SQL, get query IDs |
| `execute_scalar_query(sql)` | Get single value |
| `execute_query_to_rows(sql)` | Get rows as list[dict] |
| `get_python_execution_context()` | Get session + functions for DataFrame Python |
| `write_dataframe_to_table(df, table, mode)` | Write DataFrame to table |
| `validate_query(sql)` | Validate without executing |

## Temporal Activity

The unified activity `execute_node_code` (in `activity.py`) handles all languages:

```python
# Workflow calls:
result = await workflow.execute_activity(
    "execute_node_code",
    {
        "node_id": "abc123",
        "node_name": "My Transform",
        "code": "SELECT * FROM source WHERE active = true",
        "language": "sql",
        "runtime_type": "snowflake",
        "runtime_config": {...},
        "target_table": "ANALYTICS.dim_users",
        "post_processing": {"scalarVariables": [...]},
    },
    ...
)
```

## Testing

```python
from app.pipeline.language_executors import get_language_executor, list_supported_languages

# List all registered languages
print(list_supported_languages())
# ['java', 'python', 'python_dataframe', 'python_pyspark', 'python_restricted', 'python_snowpark', 'scala', 'snowsql', 'sql']

# Get executor
executor = get_language_executor("sql")
assert executor.validate("SELECT 1")["valid"] is True

# Execute (requires a runtime provider)
result = executor.execute("SELECT 1", mock_provider, {"node_id": "test"})
assert result["status"] == "success"
```

## File Structure

```
backend/app/pipeline/language_executors/
├── __init__.py                      # Registry + BaseLanguageExecutor
├── activity.py                      # Unified Temporal activity
├── sql_executor.py                  # SQL + SnowSQL
├── dataframe_python_executor.py     # Snowpark / PySpark / DataFrame Python
├── sandboxed_python_executor.py     # RestrictedPython sandbox
├── jvm_executor.py                  # Java / Scala
└── README.md                        # This file
```
