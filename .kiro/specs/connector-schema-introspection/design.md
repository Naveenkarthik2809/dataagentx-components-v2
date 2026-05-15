# Design Document: Connector Schema Introspection

## Overview

This design extends the existing connector framework with schema introspection capabilities. The changes span three layers: the abstract base class (new abstract methods), the PostgresConnector (concrete psycopg2 implementations), and the REST API (new POST endpoints in the connections router accepting raw connection config).

## Architecture

### Layer 1: BaseConnector Extension

Add four new abstract methods to `BaseConnector` in `backend/app/services/connectors/base.py`:

```python
@abstractmethod
def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
    """Return list of schemas: [{"schema_name": "public"}, ...]"""

@abstractmethod
def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
    """Return list of tables in a schema: [{"table_name": "users", "table_type": "BASE TABLE"}, ...]"""

@abstractmethod
def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
    """Return column metadata: {"schema_name": ..., "table_name": ..., "columns": [...]}"""

@abstractmethod
def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
    """Return combined dump: {"schemas": [{"schema_name": ..., "tables": [...]}]}"""
```

### Layer 2: PostgresConnector Implementation

Implement all methods in `backend/app/services/connectors/kinds/postgres_connector.py` using `psycopg2`.

**Connection helper pattern:**
```python
import psycopg2
import time

def _get_connection(self, config: dict[str, Any]):
    """Build psycopg2 connection from config dict."""
    return psycopg2.connect(
        host=config["host"],
        port=config.get("port", 5432),
        database=config["database"],
        user=config["username"],
        password=config["password"],
        sslmode=config.get("ssl_mode", "prefer"),
        connect_timeout=10,
    )
```

**SQL queries used:**
- `fetch_schemas`: `SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN ('pg_catalog', 'pg_toast', 'information_schema') AND schema_name NOT LIKE 'pg_temp_%' AND schema_name NOT LIKE 'pg_toast_temp_%'`
- `list_tables`: `SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = %s ORDER BY table_name`
- `get_table_metadata`: Join `information_schema.columns` with `information_schema.key_column_usage` + `information_schema.table_constraints` to get column details and primary key info, ordered by `ordinal_position`
- `get_full_metadata`: Combines fetch_schemas + list_tables + get_table_metadata in a single connection

**Resource management:** All methods use `try/finally` to ensure `connection.close()` is called.

### Layer 3: REST API Endpoints

Add new POST endpoints to `backend/app/routers/connections.py` (the existing connections router).

**Request models** (new Pydantic schemas in `backend/app/schemas/connectors.py`):

```python
from pydantic import BaseModel
from typing import Any

class IntrospectionRequest(BaseModel):
    connector_type: str
    config: dict[str, Any]

class SchemaIntrospectionRequest(IntrospectionRequest):
    schema_name: str

class TableIntrospectionRequest(IntrospectionRequest):
    schema_name: str
    table_name: str
```

**Endpoint pattern:**
```python
@router.post("/test")
async def test_connection_raw(
    body: IntrospectionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    try:
        connector = build_connector(body.connector_type)
    except ValueError as e:
        return error_response(message=str(e), status_code=400)
    
    try:
        result = connector.test_connection(body.config)
        return success_response(data=result)
    except Exception as e:
        return error_response(message=str(e), status_code=400)
```

### File Changes Summary

| File | Change |
|------|--------|
| `backend/app/services/connectors/base.py` | Add 4 abstract methods |
| `backend/app/services/connectors/kinds/postgres_connector.py` | Implement all 4 methods + real `test_connection` + `_get_connection` helper |
| `backend/app/schemas/connectors.py` | New file — Pydantic request models |
| `backend/app/routers/connections.py` | Add 6 POST endpoints for introspection |
| `frontend/stores/connection-introspection-store.ts` | New file — Zustand store for introspection API calls |
| `frontend/stores/connection-wizard-store.ts` | Wire introspection store into wizard steps |

### Dependencies

- `psycopg2-binary` — PostgreSQL adapter (add to requirements if not present)

### Layer 4: Frontend Zustand Integration

A new Zustand store (`frontend/stores/connection-introspection-store.ts`) wraps the 6 introspection endpoints using the existing `apiClient` from `@/lib/api/client`. The store follows the same pattern as `data-sources-store.ts`:

- Each action sets `loading: true`, calls `apiClient.post(...)`, checks `res.success`, and sets either `data` or `error` state.
- The `apiClient` automatically handles the `Authorization` header, `X-Workspace-Id` header, and the `ApiEnvelope<T>` response format.
- The connection wizard store (`connection-wizard-store.ts`) is updated to call introspection actions during Step 2 (test connection) and Step 3 (schema discovery).

## Correctness Properties

### Property 1: Internal Schema Exclusion (Req 2.2, 5.3)

For any valid connection config, the result of `fetch_schemas` and `get_full_metadata` SHALL never contain schemas named `pg_catalog`, `pg_toast`, or `information_schema`, nor temporary schemas matching `pg_temp_*` or `pg_toast_temp_*`.

**Test approach:** Mock psycopg2 cursor to return a mix of internal and user schemas. Verify output never contains internal schemas regardless of input ordering or count.

### Property 2: Connection Cleanup (Req 2.4, 3.4, 4.6, 5.6, 12.5)

For any call to `fetch_schemas`, `list_tables`, `get_table_metadata`, `get_full_metadata`, or `test_connection`, the database connection SHALL be closed after the method returns, whether it succeeds or raises an exception.

**Test approach:** Mock psycopg2.connect, verify `connection.close()` is called in all code paths (success, query error, connection error).

### Property 3: Table Metadata Structure Consistency (Req 4.2, 5.2)

For any table returned by `get_table_metadata` or within `get_full_metadata`, each column entry SHALL contain exactly the keys: `column_name`, `data_type`, `is_nullable`, `column_default`, `is_primary_key`.

**Test approach:** Mock cursor results with varied column counts. Verify every column dict has exactly the required keys with correct types.

### Property 4: Endpoint Auth Guard (Req 6.5, 7.5, 8.6, 9.6, 10.5, 11.6)

All 6 introspection endpoints SHALL return 401 when no Authorization header is provided.

**Test approach:** Use FastAPI TestClient without auth headers, verify all endpoints return 401.

### Property 5: Endpoint Validation (Req 8.3, 9.3, 11.3)

Endpoints requiring `schema_name` or `table_name` SHALL return 422 when those fields are missing from the request body.

**Test approach:** Send requests with missing required fields, verify 422 response.

## Error Handling Strategy

- **Connection failures** (unreachable host, bad credentials): Caught at connector level, returned as `{"success": false, "message": "..."}` for test endpoint, or raised as exception for introspection endpoints which the router catches and wraps in `error_response`.
- **Unregistered connector type**: Factory raises `ValueError`, router catches and returns 400.
- **Missing request fields**: Pydantic validation returns 422 automatically.
- **Query errors** (permission denied, timeout): Caught in connector methods, re-raised with descriptive message.
