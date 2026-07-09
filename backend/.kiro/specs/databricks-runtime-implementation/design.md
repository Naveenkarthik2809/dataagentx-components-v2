# Design Document: Databricks Runtime Provider Implementation

## Overview

This document defines the technical design for the `DatabricksRuntimeProvider`, a concrete implementation of `RuntimeProviderBase` that enables Databricks SQL Warehouse connectivity within the DataAgentX platform. It covers session management, query execution via the SQL Statement Execution API, Unity Catalog discovery, error classification, time travel, identifier quoting, and pipeline integration — achieving feature parity with the existing `SnowflakeRuntimeProvider`.

## Architecture

The Databricks Runtime Provider (`DatabricksRuntimeProvider`) is a concrete implementation of `RuntimeProviderBase` that connects to Databricks SQL Warehouses via the `databricks-sdk` library. It follows the same architectural patterns established by `SnowflakeRuntimeProvider`: decorator-based registration, lazy SDK imports, session guard pattern, semicolon-split multi-statement execution, and per-statement query ID tracking.

The provider interacts with two primary Databricks APIs:
1. **SQL Statement Execution API** — for query execution, status polling, cancellation, and result retrieval
2. **Unity Catalog REST API** — for catalog/schema/table discovery

### System Context

```
┌─────────────────────────────────────────────────────────────┐
│                    Pipeline Orchestration                     │
│  (PipelineContext / Temporal Activities / SessionPoolManager) │
└──────────────────────┬──────────────────────────────────────┘
                       │ get_runtime_provider("databricks", config)
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                  Runtime Factory & Registry                   │
│    RUNTIME_PROVIDER_REGISTRY["databricks"] → class           │
└──────────────────────┬──────────────────────────────────────┘
                       │ DatabricksRuntimeProvider(config)
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              DatabricksRuntimeProvider                        │
│  ┌───────────────┐  ┌────────────────┐  ┌───────────────┐  │
│  │ Session Mgmt  │  │ Query Executor │  │ Schema Disco  │  │
│  │ _client       │  │ _execute_stmt  │  │ Unity Catalog │  │
│  │ _ensure_sess  │  │ _poll_status   │  │ list catalogs │  │
│  └───────┬───────┘  └───────┬────────┘  └───────┬───────┘  │
│          │                   │                    │           │
│  ┌───────┴───────────────────┴────────────────────┴───────┐  │
│  │              WorkspaceClient (databricks-sdk)           │  │
│  └────────────────────────────┬───────────────────────────┘  │
└───────────────────────────────┼──────────────────────────────┘
                                │ HTTPS (PAT / OAuth)
                                ▼
┌─────────────────────────────────────────────────────────────┐
│               Databricks Workspace                           │
│  ┌──────────────────┐  ┌──────────────────────────────────┐ │
│  │  SQL Warehouse   │  │  Unity Catalog                   │ │
│  │  (Statement API) │  │  (Catalogs/Schemas/Tables)       │ │
│  └──────────────────┘  └──────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. DatabricksRuntimeProvider Class

**File:** `app/services/runtimes/providers/databricks.py`

The single provider class implementing all `RuntimeProviderBase` abstract methods. Registered via `@register_runtime_provider("databricks")` decorator.

```python
import asyncio
import logging
import re
from datetime import datetime, timezone
from typing import Any, AsyncGenerator

from ..base import RuntimeProviderBase
from ..factory import register_runtime_provider

logger = logging.getLogger(__name__)

# Error classification patterns
TRANSIENT_PATTERNS = [
    "TEMPORARILY_UNAVAILABLE",
    "RESOURCE_EXHAUSTED",
    "rate limit",
    "throttl",
    "warehouse .* starting",
    "connection reset",
    "connection timed out",
    "503",
    "429",
]

PERMANENT_PATTERNS = [
    "PERMISSION_DENIED",
    "NOT_FOUND",
    "INVALID_PARAMETER_VALUE",
    "PARSE_SYNTAX_ERROR",
    "TABLE_OR_VIEW_NOT_FOUND",
    "SCHEMA_NOT_FOUND",
    "CATALOG_NOT_FOUND",
    "403",
    "404",
]

TIMEOUT_PATTERNS = [
    "STATEMENT_TIMEOUT",
    "cancelled due to timeout",
    "execution timeout",
    "408",
]


@register_runtime_provider("databricks")
class DatabricksRuntimeProvider(RuntimeProviderBase):
    """Databricks runtime provider using databricks-sdk.

    All databricks-sdk imports are lazy to allow the module to load
    even when the SDK is not installed.
    """

    def __init__(self, config: dict):
        self.config = config
        self._client = None  # WorkspaceClient instance
        self._warehouse_id: str | None = None
        self._statement_sql_cache: dict[str, str] = {}  # statement_id → SQL
```

### 2. Session Management

```python
    def create_session(self, config: dict) -> Any:
        """Create WorkspaceClient from config.

        Extracts warehouse_id from http_path (last segment after '/').
        Supports PAT (default) and OAuth authentication.
        """
        try:
            from databricks.sdk import WorkspaceClient
        except ImportError:
            raise ImportError(
                "databricks-sdk is required for DatabricksRuntimeProvider. "
                "Install it with: pip install databricks-sdk"
            )

        auth_method = config.get("auth_method", "pat")
        host = config["host"]

        if auth_method == "oauth":
            self._client = WorkspaceClient(
                host=host,
                client_id=config["client_id"],
                client_secret=config["client_secret"],
            )
        else:
            # Default: PAT authentication
            self._client = WorkspaceClient(
                host=host,
                token=config["token"],
            )

        # Extract warehouse_id from http_path
        # Format: /sql/1.0/warehouses/<warehouse_id>
        http_path = config.get("http_path", "")
        self._warehouse_id = http_path.rstrip("/").split("/")[-1] if http_path else None

        self.config = config
        logger.info("Databricks session created for host=%s", host)
        return self._client

    def close_session(self) -> None:
        """Release WorkspaceClient reference."""
        self._client = None
        self._warehouse_id = None
        self._statement_sql_cache.clear()
        logger.info("Databricks session closed.")

    def _ensure_session(self) -> None:
        """Guard: raise if no active session."""
        if self._client is None:
            raise RuntimeError(
                "No active Databricks session. Call create_session() first."
            )
```

### 3. Query Execution

```python
    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        """Execute SQL via SQL Statement Execution API.

        Splits multi-statement queries by semicolons (matching Snowflake pattern).
        Returns dict mapping statement indices to statement_ids.
        """
        self._ensure_session()

        statements = [s.strip() for s in query.split(";") if s.strip()]
        if not statements:
            return {}

        query_ids = {}
        for idx, stmt in enumerate(statements):
            try:
                response = self._client.statement_execution.execute_statement(
                    warehouse_id=self._warehouse_id,
                    statement=stmt,
                    catalog=self.config.get("catalog"),
                    schema=self.config.get("schema"),
                    wait_timeout="50s",
                )
                statement_id = response.statement_id
                query_ids[str(idx)] = statement_id
                # Cache SQL for retry support
                self._statement_sql_cache[statement_id] = stmt
                logger.debug("Statement %d executed, statement_id=%s", idx, statement_id)
            except Exception as e:
                logger.error("Statement %d failed: %s", idx, e)
                query_ids[str(idx)] = None
                raise

        return query_ids
```

### 4. Status, Cancellation, and Metrics

```python
    def get_query_status(self, query_id: str) -> dict:
        """Poll statement status via SQL Statement Execution API."""
        self._ensure_session()
        try:
            response = self._client.statement_execution.get_statement(query_id)
            status = response.status
            state = status.state.value.upper() if status.state else "UNKNOWN"
            error_msg = None
            if status.error:
                error_msg = status.error.message
            return {
                "query_id": query_id,
                "status": state,
                "error_message": error_msg,
            }
        except Exception as e:
            logger.warning("Failed to get status for statement_id=%s: %s", query_id, e)
            return {
                "query_id": query_id,
                "status": "UNKNOWN",
                "error_message": None,
            }

    def cancel_query(self, query_id: str) -> bool:
        """Cancel a running statement."""
        self._ensure_session()
        try:
            self._client.statement_execution.cancel_execution(query_id)
            logger.info("Cancel submitted for statement_id=%s", query_id)
            return True
        except Exception as e:
            logger.error("Failed to cancel statement_id=%s: %s", query_id, e)
            return False

    def get_execution_metrics(self, query_id: str) -> dict:
        """Retrieve metrics from statement result metadata."""
        self._ensure_session()
        try:
            response = self._client.statement_execution.get_statement(query_id)
            manifest = response.manifest
            status = response.status

            return {
                "query_id": query_id,
                "rows_produced": manifest.total_row_count if manifest else 0,
                "bytes_scanned": None,  # Not directly available in statement API
                "execution_time_ms": None,  # Computed from status timestamps if available
                "status": status.state.value.upper() if status and status.state else "UNKNOWN",
                "start_time": None,
                "end_time": None,
            }
        except Exception as e:
            logger.error("Failed to get metrics for statement_id=%s: %s", query_id, e)
            return {
                "query_id": query_id,
                "error": f"Metrics not available: {e}",
            }
```

### 5. Result Preview

```python
    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        """Retrieve limited result set from a completed statement."""
        self._ensure_session()
        try:
            response = self._client.statement_execution.get_statement(query_id)
            manifest = response.manifest
            result = response.result

            columns = []
            column_types = []
            if manifest and manifest.schema and manifest.schema.columns:
                for col in manifest.schema.columns:
                    columns.append(col.name)
                    column_types.append(str(col.type_name) if col.type_name else "STRING")

            rows = []
            if result and result.data_array:
                for row_data in result.data_array[:limit]:
                    row_dict = {}
                    for i, value in enumerate(row_data):
                        col_name = columns[i] if i < len(columns) else f"col_{i}"
                        # Truncate long strings
                        if isinstance(value, str) and len(value) > 1000:
                            value = value[:1000] + "…"
                        row_dict[col_name] = value
                    rows.append(row_dict)

            return {
                "node_id": node_id,
                "columns": columns,
                "column_types": column_types,
                "rows": rows,
                "row_count": len(rows),
            }
        except Exception as e:
            logger.error("Failed to preview results for statement_id=%s: %s", query_id, e)
            raise
```

### 6. Connection and Query Validation

```python
    def validate_connection(self) -> bool:
        """Test connectivity by executing SELECT 1."""
        self._ensure_session()
        try:
            self._client.statement_execution.execute_statement(
                warehouse_id=self._warehouse_id,
                statement="SELECT 1",
                wait_timeout="10s",
            )
            return True
        except Exception as e:
            logger.error("Connection validation failed: %s", e)
            return False

    def validate_query(self, query: str) -> dict:
        """Validate via EXPLAIN on each statement."""
        self._ensure_session()
        statements = [s.strip() for s in query.split(";") if s.strip()]
        results = []

        for idx, stmt in enumerate(statements):
            try:
                self._client.statement_execution.execute_statement(
                    warehouse_id=self._warehouse_id,
                    statement=f"EXPLAIN {stmt}",
                    catalog=self.config.get("catalog"),
                    schema=self.config.get("schema"),
                    wait_timeout="30s",
                )
                results.append({"statement_index": idx, "valid": True})
            except Exception as e:
                results.append({
                    "statement_index": idx,
                    "valid": False,
                    "error": str(e),
                })

        return {
            "valid": all(r["valid"] for r in results),
            "statements": results,
        }
```

### 7. Schema Discovery via Unity Catalog

```python
    def discover_schema(
        self,
        level: str,
        database: str | None = None,
        schema: str | None = None,
        table: str | None = None,
    ) -> dict:
        """Introspect Unity Catalog at the specified level."""
        self._ensure_session()

        if level == "databases":
            catalogs = list(self._client.catalogs.list())
            return {
                "level": "databases",
                "items": [c.name for c in catalogs],
            }
        elif level == "schemas":
            if not database:
                raise ValueError("Parameter 'database' is required for level 'schemas'")
            schemas = list(self._client.schemas.list(catalog_name=database))
            return {
                "level": "schemas",
                "database": database,
                "items": [s.name for s in schemas],
            }
        elif level == "tables":
            if not database:
                raise ValueError("Parameter 'database' is required for level 'tables'")
            if not schema:
                raise ValueError("Parameter 'schema' is required for level 'tables'")
            tables = list(self._client.tables.list(
                catalog_name=database, schema_name=schema
            ))
            return {
                "level": "tables",
                "database": database,
                "schema": schema,
                "items": [t.name for t in tables],
            }
        elif level == "table_details":
            if not database:
                raise ValueError("Parameter 'database' is required for level 'table_details'")
            if not schema:
                raise ValueError("Parameter 'schema' is required for level 'table_details'")
            if not table:
                raise ValueError("Parameter 'table' is required for level 'table_details'")
            table_info = self._client.tables.get(
                full_name=f"{database}.{schema}.{table}"
            )
            columns = []
            if table_info.columns:
                for col in table_info.columns:
                    columns.append({
                        "name": col.name,
                        "data_type": str(col.type_name) if col.type_name else "STRING",
                        "nullable": col.nullable if col.nullable is not None else True,
                        "comment": col.comment or "",
                    })
            return {
                "level": "table_details",
                "database": database,
                "schema": schema,
                "table": table,
                "columns": columns,
            }
        else:
            raise ValueError(
                f"Invalid level '{level}'. Must be: databases, schemas, tables, table_details"
            )
```

### 8. DDL Execution (Delta Lake Syntax)

```python
    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        """Generate and execute Databricks DDL using Delta Lake syntax."""
        self._ensure_session()
        sql = self._generate_ddl_sql(operation, target, definition)

        if definition.get("dry_run"):
            return {
                "status": "dry_run",
                "sql": sql,
                "operation": operation,
                "target": target,
            }

        try:
            self._client.statement_execution.execute_statement(
                warehouse_id=self._warehouse_id,
                statement=sql,
                catalog=self.config.get("catalog"),
                schema=self.config.get("schema"),
                wait_timeout="50s",
            )
            return {
                "status": "success",
                "sql": sql,
                "operation": operation,
                "target": target,
            }
        except Exception as e:
            logger.error("DDL execution failed: %s", e)
            return {
                "status": "failed",
                "sql": sql,
                "operation": operation,
                "target": target,
                "error": str(e),
            }

    def _generate_ddl_sql(self, operation: str, target: str, definition: dict) -> str:
        """Generate DDL SQL with Delta Lake syntax."""
        if operation == "create":
            return self._generate_create_sql(target, definition)
        elif operation == "alter":
            return self._generate_alter_sql(target, definition)
        elif operation == "drop":
            return self._generate_drop_sql(target, definition)
        else:
            raise ValueError(f"Invalid operation '{operation}'. Must be: create, alter, drop")

    def _generate_create_sql(self, target: str, definition: dict) -> str:
        """Generate CREATE DDL with Delta Lake format."""
        if target == "database":
            # In Databricks, "database" maps to either catalog or schema
            name = definition.get("database") or definition.get("name")
            db_type = definition.get("type", "schema")  # "catalog" or "schema"
            if db_type == "catalog":
                return f"CREATE CATALOG IF NOT EXISTS `{name}`"
            return f"CREATE SCHEMA IF NOT EXISTS `{name}`"

        elif target == "table":
            database = definition.get("database", "")
            schema_name = definition.get("schema", "")
            table_name = definition.get("table_name") or definition.get("tableName", "")
            columns = definition.get("columns", [])
            if_not_exists = definition.get("if_not_exists", True)
            partitioned_by = definition.get("partitioned_by") or definition.get("partitionedBy", "")
            tbl_properties = definition.get("tblproperties") or definition.get("tblProperties", {})
            comment = definition.get("comment", "")

            # Build fully qualified name
            parts = [p for p in (database, schema_name, table_name) if p]
            full_name = ".".join(f"`{p}`" for p in parts)

            ine = "IF NOT EXISTS " if if_not_exists else ""

            # Column definitions
            col_defs = []
            for col in columns:
                name = col.get("name", "")
                if not name:
                    continue
                col_type = col.get("type") or col.get("data_type", "STRING")
                not_null = col.get("notNull") or col.get("not_null", False)
                col_comment = col.get("comment") or col.get("description", "")

                col_line = f"  `{name}` {col_type}"
                if not_null:
                    col_line += " NOT NULL"
                if col_comment:
                    safe = col_comment.replace("'", "\\'")
                    col_line += f" COMMENT '{safe}'"
                col_defs.append(col_line)

            columns_sql = ",\n".join(col_defs) if col_defs else "  -- no columns"

            sql = f"CREATE TABLE {ine}{full_name} (\n{columns_sql}\n)\nUSING DELTA"

            if partitioned_by:
                sql += f"\nPARTITIONED BY ({partitioned_by})"
            if tbl_properties:
                props = ", ".join(f"'{k}' = '{v}'" for k, v in tbl_properties.items())
                sql += f"\nTBLPROPERTIES ({props})"
            if comment:
                safe = comment.replace("'", "\\'")
                sql += f"\nCOMMENT '{safe}'"

            return sql

        raise ValueError(f"Unsupported target '{target}' for create")

    def _generate_alter_sql(self, target: str, definition: dict) -> str:
        """Generate ALTER DDL."""
        name = definition.get("full_name") or definition.get("table_name", "")
        action = definition.get("action", "")
        return f"ALTER TABLE `{name}` {action}"

    def _generate_drop_sql(self, target: str, definition: dict) -> str:
        """Generate DROP DDL."""
        name = definition.get("full_name") or definition.get("name", "")
        if_exists = "IF EXISTS " if definition.get("if_exists", True) else ""
        if target == "table":
            return f"DROP TABLE {if_exists}`{name}`"
        elif target == "database":
            db_type = definition.get("type", "schema")
            if db_type == "catalog":
                return f"DROP CATALOG {if_exists}`{name}`"
            return f"DROP SCHEMA {if_exists}`{name}`"
        raise ValueError(f"Unsupported target '{target}' for drop")
```

### 9. Error Classification

```python
    def classify_error(self, error: Exception) -> str:
        """Classify Databricks errors into transient/permanent/timeout.

        Inspects HTTP status codes, Databricks error codes, and message patterns.
        Defaults to 'transient' for unrecognized errors (safe for retry logic).
        """
        msg = str(error).lower()

        # Check timeout patterns first (most specific)
        for pattern in TIMEOUT_PATTERNS:
            if re.search(pattern.lower(), msg):
                return "timeout"

        # Check permanent patterns
        for pattern in PERMANENT_PATTERNS:
            if re.search(pattern.lower(), msg):
                return "permanent"

        # Check transient patterns
        for pattern in TRANSIENT_PATTERNS:
            if re.search(pattern.lower(), msg):
                return "transient"

        # Default: transient (safe for retry)
        return "transient"
```

### 10. Execution Log Streaming

```python
    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        """Poll SQL Statement API for state transitions, yield log entries."""
        last_states: dict[str, str] = {}
        terminal_states = {"SUCCEEDED", "FAILED", "CANCELLED", "CLOSED"}
        poll_interval = self.config.get("poll_interval", 2.0)

        while True:
            all_terminal = True

            for node_id, statement_id in query_ids.items():
                if not statement_id:
                    continue

                try:
                    status_info = self.get_query_status(statement_id)
                    current_state = status_info.get("status", "UNKNOWN")

                    if current_state != last_states.get(node_id):
                        last_states[node_id] = current_state
                        yield {
                            "query_id": statement_id,
                            "node_id": node_id,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                            "state": current_state,
                            "error_message": status_info.get("error_message"),
                        }

                    if current_state not in terminal_states:
                        all_terminal = False
                except Exception as e:
                    logger.warning(
                        "Error polling status for node=%s: %s", node_id, e
                    )
                    all_terminal = False

            if all_terminal:
                break

            await asyncio.sleep(poll_interval)
```

### 11. Query Retry

```python
    def retry_query(self, query_id: str, node_id: str) -> dict:
        """Re-execute a failed statement using cached SQL."""
        self._ensure_session()

        original_sql = self._statement_sql_cache.get(query_id)
        if not original_sql:
            return {
                "node_id": node_id,
                "new_query_id": None,
                "status": "failed",
                "error": f"Original SQL not found for statement_id: {query_id}",
                "original_query_id": query_id,
            }

        try:
            response = self._client.statement_execution.execute_statement(
                warehouse_id=self._warehouse_id,
                statement=original_sql,
                catalog=self.config.get("catalog"),
                schema=self.config.get("schema"),
                wait_timeout="50s",
            )
            new_id = response.statement_id
            self._statement_sql_cache[new_id] = original_sql
            return {
                "node_id": node_id,
                "new_query_id": new_id,
                "status": "submitted",
                "original_query_id": query_id,
            }
        except Exception as e:
            logger.error("Retry failed for statement_id=%s: %s", query_id, e)
            return {
                "node_id": node_id,
                "new_query_id": None,
                "status": "failed",
                "error": str(e),
                "original_query_id": query_id,
            }
```

### 12. Time Travel and Identifier Quoting

```python
    def build_time_travel_clause(self, time_offset: str) -> str:
        """Build Databricks time travel clause.

        Formats:
          - Numeric string (version): " VERSION AS OF {n}"
          - Timestamp string:         " TIMESTAMP AS OF '{ts}'"
          - Empty/None:               ""
        """
        if not time_offset:
            return ""

        stripped = time_offset.strip()
        if not stripped:
            return ""

        # Numeric → version
        try:
            version = int(stripped)
            return f" VERSION AS OF {version}"
        except ValueError:
            pass

        # Otherwise → timestamp
        return f" TIMESTAMP AS OF '{stripped}'"

    def quote_identifier(self, name: str) -> str:
        """Quote with backticks (Databricks convention).

        Returns unchanged if already backtick-quoted or empty.
        """
        if not name:
            return name
        if name.startswith("`") and name.endswith("`"):
            return name
        return f"`{name}`"

    def build_table_ref(self, database: str = "", schema: str = "", table: str = "") -> str:
        """Build fully qualified, backtick-quoted table reference."""
        parts = [self.quote_identifier(p) for p in (database, schema, table) if p]
        return ".".join(parts)
```

### 13. Provider Status

```python
    def get_status(self) -> dict:
        """Return provider health information."""
        connected = False
        if self._client is not None:
            try:
                self._client.statement_execution.execute_statement(
                    warehouse_id=self._warehouse_id,
                    statement="SELECT 1",
                    wait_timeout="5s",
                )
                connected = True
            except Exception:
                connected = False

        return {
            "provider": "databricks",
            "connected": connected,
            "host": self.config.get("host"),
            "session_active": self._client is not None,
        }
```

## Interfaces

### Configuration Schema

```python
# Required config keys for DatabricksRuntimeProvider
DatabricksConfig = {
    "host": str,            # e.g., "https://adb-1234567890.1.azuredatabricks.net"
    "token": str,           # Personal Access Token
    "http_path": str,       # e.g., "/sql/1.0/warehouses/abc123def456"
    "catalog": str,         # Default Unity Catalog catalog
    "schema": str,          # Default schema (default: "default")
    "auth_method": str,     # "pat" (default) or "oauth"
    # OAuth-only:
    "client_id": str,       # Service principal client ID
    "client_secret": str,   # Service principal secret
    # Optional:
    "poll_interval": float, # Log streaming poll interval (default: 2.0)
}
```

### Return Value Contracts

All methods return the same dict shapes as `SnowflakeRuntimeProvider`:

| Method | Return Type | Key Fields |
|--------|-------------|------------|
| `execute_query` | `dict[str, str\|None]` | Statement indices → statement_ids |
| `get_query_status` | `dict` | `query_id`, `status`, `error_message` |
| `cancel_query` | `bool` | True/False |
| `get_execution_metrics` | `dict` | `query_id`, `rows_produced`, `status`, ... |
| `preview_results` | `dict` | `node_id`, `columns`, `column_types`, `rows`, `row_count` |
| `validate_connection` | `bool` | True/False |
| `validate_query` | `dict` | `valid`, `statements` |
| `discover_schema` | `dict` | `level`, `items`/`columns` |
| `execute_ddl` | `dict` | `status`, `sql`, `operation`, `target` |
| `get_status` | `dict` | `provider`, `connected`, `host`, `session_active` |
| `classify_error` | `str` | "transient"/"permanent"/"timeout" |
| `build_time_travel_clause` | `str` | Clause string or "" |
| `quote_identifier` | `str` | Backtick-quoted identifier |

## Data Models

### Statement SQL Cache

The provider maintains an in-memory cache mapping `statement_id` → original SQL text. This supports `retry_query()` without requiring a separate query history API call. The cache is cleared on `close_session()`.

### Warehouse ID Extraction

The `warehouse_id` is derived from `http_path` by extracting the last path segment:
```
/sql/1.0/warehouses/abc123def456 → abc123def456
```

### Error Classification Map

| Category | HTTP Codes | Error Codes / Patterns |
|----------|-----------|------------------------|
| transient | 429, 503 | TEMPORARILY_UNAVAILABLE, RESOURCE_EXHAUSTED, rate limit, throttle, warehouse starting, connection reset |
| permanent | 403, 404 | PERMISSION_DENIED, NOT_FOUND, PARSE_SYNTAX_ERROR, TABLE_OR_VIEW_NOT_FOUND |
| timeout | 408 | STATEMENT_TIMEOUT, cancelled due to timeout |

## Error Handling

1. **Import Errors**: Lazy import of `databricks.sdk` in `create_session()`. If unavailable, raises `ImportError` with install instructions.
2. **Session Guard**: `_ensure_session()` called at the top of every method that needs a client. Raises `RuntimeError` if None.
3. **API Errors**: Caught per-statement in `execute_query`. The failed index gets `None`, error is logged, then re-raised.
4. **Classification**: `classify_error()` inspects exception string against pattern lists. Unknown errors default to "transient" (safe for retry).
5. **Cancellation Failures**: Return `False` rather than raising. Statement may already be completed.
6. **Discovery Errors**: Missing required parameters raise `ValueError` before any API call.

## Dependency and Configuration

### requirements.txt Addition

```
databricks-sdk>=0.20.0
```

### Environment Variables (system mode)

| Variable | Purpose |
|----------|---------|
| `DATABRICKS_HOST` | Workspace URL |
| `DATABRICKS_TOKEN` | Personal Access Token |
| `DATABRICKS_HTTP_PATH` | SQL Warehouse HTTP path |
| `DATABRICKS_CATALOG` | Default catalog |
| `DATABRICKS_SCHEMA` | Default schema (defaults to "default") |

These are already handled in `resolver.py`'s `_build_config_from_env("databricks")`.

## Thread Safety

The `WorkspaceClient` from `databricks-sdk` is designed for concurrent use — it creates a new HTTP session per request. The provider stores only the client reference and config (both immutable after `create_session`). The `_statement_sql_cache` dict is the only mutable shared state; for production concurrent access, it could be wrapped in a `threading.Lock`, though in practice each Temporal activity worker gets its own provider instance via `SessionPoolManager`.

## Testing Strategy

### Unit Tests
- Verify registration in `RUNTIME_PROVIDER_REGISTRY`
- Verify PAT and OAuth auth paths via mocked `WorkspaceClient`
- Verify `validate_connection` returns True/False based on mock responses
- Verify `discover_schema` at each level with mocked Unity Catalog responses
- Verify DDL generation for Delta Lake syntax with concrete examples
- Verify `get_status()` return values with and without session

### Property Tests
- **Session round-trip**: random configs → create + close → _client is None
- **Session guard**: all session-requiring methods raise RuntimeError without session
- **Query splitting**: random multi-statement SQL → correct dict key count
- **Empty queries**: whitespace-only strings → empty dict
- **Preview truncation**: strings > 1000 chars truncated; row count ≤ limit
- **Error classification**: pattern-based classification is correct and deterministic
- **Time travel clauses**: numeric → VERSION AS OF, non-numeric → TIMESTAMP AS OF, empty → ""
- **Identifier quoting**: idempotent backtick wrapping
- **DDL generation**: USING DELTA, PARTITIONED BY, TBLPROPERTIES presence
- **Schema discovery validation**: missing required params → ValueError
- **Status shape**: always returns required keys with provider="databricks"

### Integration Tests
- End-to-end execution against a real Databricks SQL Warehouse (gated by env vars)
- Verify log streaming produces correct state transitions
- Verify thread-safe concurrent access from multiple threads

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Session round-trip yields None

*For any* valid configuration dict, calling `create_session(config)` followed by `close_session()` SHALL result in the internal `_client` attribute being `None`.

**Validates: Requirements 1.2, 1.5**

### Property 2: Session guard on all methods

*For any* method of `DatabricksRuntimeProvider` that requires an active session (execute_query, get_query_status, cancel_query, get_execution_metrics, preview_results, validate_connection, validate_query, discover_schema, execute_ddl, stream_execution_logs, retry_query, get_status with connectivity check), calling it on a provider instance without a prior `create_session()` SHALL raise a `RuntimeError`.

**Validates: Requirements 1.7**

### Property 3: Query splitting preserves statement count

*For any* SQL string containing N non-empty statements separated by semicolons, `execute_query(query)` SHALL return a dict with exactly N keys (string indices "0" through "N-1"), each mapping to a statement_id or None.

**Validates: Requirements 2.1, 2.4**

### Property 4: Empty query produces empty result

*For any* string composed entirely of whitespace characters (or the empty string), `execute_query(query)` SHALL return an empty dict `{}` without making any API calls.

**Validates: Requirements 2.6**

### Property 5: Preview results correctness

*For any* result set, `preview_results(query_id, node_id, limit)` SHALL return at most `limit` rows, and *for any* string value in the result longer than 1000 characters, it SHALL be truncated to exactly 1000 characters followed by an ellipsis character.

**Validates: Requirements 6.3, 6.4**

### Property 6: Error classification completeness and determinism

*For any* exception whose string representation contains a known transient pattern, `classify_error` SHALL return "transient"; *for any* exception containing a known permanent pattern, it SHALL return "permanent"; *for any* exception containing a timeout pattern, it SHALL return "timeout"; and *for any* exception matching no known pattern, it SHALL default to "transient".

**Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.5**

### Property 7: Time travel clause generation

*For any* numeric string N, `build_time_travel_clause(N)` SHALL return `" VERSION AS OF {N}"`; *for any* non-numeric non-empty string T, it SHALL return `" TIMESTAMP AS OF '{T}'"`; and *for any* empty or None input, it SHALL return the empty string `""`.

**Validates: Requirements 15.1, 15.2, 15.3**

### Property 8: Identifier quoting idempotence

*For any* non-empty string S, `quote_identifier(quote_identifier(S))` SHALL equal `quote_identifier(S)` (idempotence). Additionally, *for any* non-empty string not already wrapped in backticks, `quote_identifier(S)` SHALL return `` `S` ``.

**Validates: Requirements 16.1, 16.2, 16.3**

### Property 9: DDL generates Delta Lake syntax

*For any* valid table definition with columns, `_generate_create_sql("table", definition)` SHALL produce SQL containing "USING DELTA", and *for any* definition with `partitioned_by`, it SHALL contain "PARTITIONED BY", and *for any* definition with `tblproperties`, it SHALL contain "TBLPROPERTIES".

**Validates: Requirements 10.1, 10.2**

### Property 10: Schema discovery parameter validation

*For any* discovery level requiring specific parameters (schemas requires database; tables requires database+schema; table_details requires database+schema+table), calling `discover_schema` with the required parameter missing SHALL raise a `ValueError`.

**Validates: Requirements 9.5**

### Property 11: Status return shape invariant

*For any* state of the provider (with or without active session), `get_status()` SHALL return a dict containing exactly the keys `provider`, `connected`, `host`, and `session_active`, where `provider` is always "databricks".

**Validates: Requirements 12.1, 12.2, 12.3**
