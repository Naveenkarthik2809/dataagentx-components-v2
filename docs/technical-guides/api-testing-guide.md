# DataAgentX API — Swagger Testing Guide

Swagger UI: **http://localhost:8000/api/docs**  
OpenAPI schema: **http://localhost:8000/api/schema**

All responses follow the envelope format:
```json
{ "success": true, "data": {}, "message": "Success", "metadata": null }
```

---

## Authentication

Most endpoints require a Keycloak Bearer token. In Swagger UI click **Authorize** (top right) and enter:
```
Bearer <your_keycloak_access_token>
```

To get a token from Keycloak (local):
```bash
curl -s -X POST http://localhost:8080/realms/dataagentx/protocol/openid-connect/token \
  -d "grant_type=password" \
  -d "client_id=dataagentx-backend" \
  -d "username=<user>" \
  -d "password=<pass>" \
  | jq .access_token
```

---

## 1. Health Checks

### `GET /health/live`
No auth required. Checks if the process is running.

**Expected response `200`:**
```json
{
  "success": true,
  "data": { "status": "alive" },
  "message": "Service is running",
  "metadata": null
}
```

---

### `GET /health/ready`
No auth required. Checks Keycloak connectivity.

**Expected response `200` (all healthy):**
```json
{
  "success": true,
  "data": { "providers": { "auth": true } },
  "message": "All providers healthy",
  "metadata": null
}
```

**Expected response `503` (Keycloak unreachable):**
```json
{
  "success": false,
  "data": { "providers": { "auth": false } },
  "message": "Some providers unhealthy",
  "metadata": null
}
```

---

## 2. System

### `GET /api/v1/system/metadata`
No auth required. Returns platform capabilities and feature flags.

**Expected response `200`:**
```json
{
  "success": true,
  "data": {
    "platform_version": "1.0.0",
    "api_version": "v1",
    "connector_types": [
      { "type": "postgresql", "display_name": "PostgreSQL", "category": "database" },
      { "type": "mysql",      "display_name": "MySQL",      "category": "database" },
      { "type": "snowflake",  "display_name": "Snowflake",  "category": "warehouse" },
      { "type": "bigquery",   "display_name": "BigQuery",   "category": "warehouse" },
      { "type": "salesforce", "display_name": "Salesforce", "category": "saas" },
      { "type": "quickbooks", "display_name": "QuickBooks", "category": "saas" },
      { "type": "csv",        "display_name": "CSV File",   "category": "file" }
    ],
    "feature_flags": {
      "pipeline_generation": true,
      "agent_execution": true,
      "cdc_subscriptions": true,
      "infrastructure_provisioning": false
    }
  },
  "message": "Success",
  "metadata": null
}
```

---

## 3. Connectors (Registry & Metadata)

### `GET /api/v1/connectors/registry`
List all supported connector types.

**Expected response `200`:**
```json
{
  "success": true,
  "data": [
    {
      "connector_type": "postgresql",
      "display_name": "PostgreSQL",
      "category": "database",
      "required_fields": ["host","port","database","username","password"],
      "optional_fields": ["ssl_mode","schema"],
      "auth_methods": ["credentials"],
      "docs_url": "https://www.postgresql.org/docs/"
    }
  ],
  "message": "Success",
  "metadata": null
}
```

---

### `GET /api/v1/connectors/registry/{connector_type}`
Detail for one connector type.

**Path param:** `connector_type` = `postgresql` | `mysql` | `snowflake` | `bigquery` | `salesforce` | `quickbooks` | `csv`

**Example — `connector_type = snowflake`:**
```json
{
  "connector_type": "snowflake",
  "display_name": "Snowflake",
  "category": "warehouse",
  "required_fields": ["account","username","password","warehouse","database"],
  "optional_fields": ["schema","role"],
  "auth_methods": ["credentials","oauth2"],
  "docs_url": "https://docs.snowflake.com/"
}
```

**`404` when type unknown:**
```json
{ "success": false, "data": null, "message": "Connector type 'xyz' not found", "metadata": null }
```

---

### `POST /api/v1/connectors/test`
Test a connector connection (stub — always returns success).

**Request body:**
```json
{
  "host": "localhost",
  "port": 5432,
  "database": "mydb",
  "username": "user",
  "password": "secret"
}
```

**Expected response `200`:**
```json
{
  "success": true,
  "data": {
    "success": true,
    "message": "Connection test stub — not yet implemented",
    "details": {}
  },
  "message": "Success",
  "metadata": null
}
```

---

### `GET /api/v1/connectors/{connector_id}/metadata/schemas`
Returns available schemas for a connector (stub — returns empty list).

**Path param:** `connector_id` = any UUID (e.g. `123e4567-e89b-12d3-a456-426614174000`)

---

### `GET /api/v1/connectors/{connector_id}/metadata/tables`
Returns tables in a schema.

**Query param:** `schema` = `public` (optional)

---

### `GET /api/v1/connectors/{connector_id}/metadata/columns/{table_name}`
Returns columns for a table.

**Path params:** `connector_id` = UUID, `table_name` = `users`

---

### OAuth Endpoints (stubs)

| Method | Path | Query Params | Notes |
|--------|------|-------------|-------|
| `GET` | `/api/v1/connectors/oauth/{connector_type}/authorize` | `workspace_id`, `redirect_uri` | Returns authorize URL |
| `GET` | `/api/v1/connectors/oauth/{connector_type}/callback` | `code` | Exchanges auth code |
| `POST` | `/api/v1/connectors/oauth/{connector_type}/refresh` | — | Body: `{"connector_id": "uuid"}` |

---

## 4. Workspace Connectors

All workspace endpoints require `workspace_id` as a path parameter (UUID).

### `GET /api/v1/workspaces/{workspace_id}/connectors`
Paginated list of connectors for a workspace.

**Path param:** `workspace_id` = `123e4567-e89b-12d3-a456-426614174000`  
**Query params:** `page=1`, `page_size=20`

**Expected response `200`:**
```json
{
  "success": true,
  "data": [],
  "message": "Success",
  "metadata": {
    "page": 1,
    "page_size": 20,
    "total": 0,
    "total_pages": 0
  }
}
```

---

### `POST /api/v1/workspaces/{workspace_id}/connectors`
Create a new connector.

**Request body:**
```json
{
  "name": "Production PostgreSQL",
  "display_name": "Prod PG",
  "api_type": "rest",
  "auth_type": "credentials",
  "connector_id": "postgresql",
  "data_source_id": "ds-001",
  "region": "us-east-1",
  "credentials": {
    "host": "db.example.com",
    "port": 5432,
    "database": "production",
    "username": "readonly",
    "password": "secret123"
  },
  "account_info": {
    "account_id": "acc-123"
  },
  "tenant_support": null,
  "field_mapping": null
}
```

**Expected response `201`:**
```json
{
  "success": true,
  "data": {
    "id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    "workspace_id": "123e4567-e89b-12d3-a456-426614174000",
    "name": "Production PostgreSQL",
    "api_type": "rest",
    "auth_type": "credentials",
    "created_at": "2026-04-29T10:00:00",
    "updated_at": "2026-04-29T10:00:00"
  },
  "message": "Connector created",
  "metadata": null
}
```

---

### `GET /api/v1/workspaces/{workspace_id}/connectors/{connector_id}`
Retrieve a single connector.

**Expected `404`:**
```json
{ "success": false, "data": null, "message": "Connector <id> not found", "metadata": null }
```

---

### `PUT /api/v1/workspaces/{workspace_id}/connectors/{connector_id}`
Update a connector (full replace).

**Request body** (same shape as POST, all fields optional in update):
```json
{
  "name": "Production PostgreSQL — Updated",
  "display_name": "Prod PG v2",
  "api_type": "rest",
  "auth_type": "credentials"
}
```

---

### `DELETE /api/v1/workspaces/{workspace_id}/connectors/{connector_id}`
Delete a connector. Returns `204 No Content`.

---

### `POST /api/v1/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping`
Create field mapping for a connector.

**Request body:**
```json
{
  "mappings": [
    { "source": "user_id",    "destination": "id",         "type": "integer" },
    { "source": "user_email", "destination": "email",      "type": "string"  },
    { "source": "created_at", "destination": "created_at", "type": "timestamp" }
  ],
  "source_schema": "public",
  "source_table": "users"
}
```

**Expected response `201`:**
```json
{
  "success": true,
  "data": { "mappings": [...], "source_schema": "public", "source_table": "users" },
  "message": "Field mapping created",
  "metadata": null
}
```

---

### `GET /api/v1/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping`
Retrieve current field mapping.

---

### `PUT /api/v1/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping`
Update existing field mapping. Same body as POST.

---

### `POST /api/v1/workspaces/{workspace_id}/connectors/{connector_id}/mapping-run`
Start a field mapping validation run (SSE stream).

> **Note:** This returns `text/event-stream`. In Swagger, the response will appear as a raw text body. Use `curl` to see streaming events:
> ```bash
> curl -N -X POST http://localhost:8000/api/v1/workspaces/<ws_id>/connectors/<conn_id>/mapping-run
> ```

**SSE event sequence:**
```
data: {"type": "start",    "content": "Mapping validation started"}
data: {"type": "progress", "content": "Validating field mappings..."}
data: {"type": "progress", "content": "Mapping validation complete"}
data: {"type": "done"}
```

---

## 5. Pipeline

### `POST /api/v1/pipeline/validate`
Validate a DAG definition for cycles and structural integrity.

**Request body — valid DAG:**
```json
{
  "definition": {
    "nodes": [
      { "id": "source",      "label": "PostgreSQL Source",  "type": "source" },
      { "id": "transform",   "label": "Filter Nulls",       "type": "transform" },
      { "id": "destination", "label": "Snowflake Dest",     "type": "destination" }
    ],
    "edges": [
      { "source": "source",    "target": "transform" },
      { "source": "transform", "target": "destination" }
    ]
  }
}
```

**Expected response `200`:**
```json
{
  "success": true,
  "data": { "valid": true, "errors": [], "cycle_nodes": [] },
  "message": "Success",
  "metadata": null
}
```

**Request body — cyclic DAG:**
```json
{
  "definition": {
    "nodes": [
      { "id": "a", "label": "A" },
      { "id": "b", "label": "B" }
    ],
    "edges": [
      { "source": "a", "target": "b" },
      { "source": "b", "target": "a" }
    ]
  }
}
```

**Expected response `400`:**
```json
{
  "success": false,
  "data": {
    "valid": false,
    "errors": ["Cycle detected involving nodes: a, b"],
    "cycle_nodes": ["a", "b"]
  },
  "message": "DAG validation failed",
  "metadata": null
}
```

**Test: empty nodes:**
```json
{ "definition": { "nodes": [], "edges": [] } }
```
→ `400` with `"DAG must contain at least one node"`

**Test: edge referencing missing node:**
```json
{
  "definition": {
    "nodes": [{ "id": "a", "label": "A" }],
    "edges": [{ "source": "a", "target": "missing_node" }]
  }
}
```
→ `400` with `"Edge references missing target node: missing_node"`

---

### `POST /api/v1/pipeline/preview-dag`
Preview DAG with auto-layout positions and execution order.

**Request body** (same as validate):
```json
{
  "definition": {
    "nodes": [
      { "id": "ingest",     "label": "Ingest",     "type": "source" },
      { "id": "clean",      "label": "Clean",      "type": "transform" },
      { "id": "aggregate",  "label": "Aggregate",  "type": "transform" },
      { "id": "load",       "label": "Load",       "type": "destination" }
    ],
    "edges": [
      { "source": "ingest",    "target": "clean" },
      { "source": "clean",     "target": "aggregate" },
      { "source": "aggregate", "target": "load" }
    ]
  }
}
```

**Expected response `200`:**
```json
{
  "success": true,
  "data": {
    "valid": true,
    "errors": [],
    "nodes": [
      { "id": "ingest",    "label": "Ingest",    "position": {"x": 0,   "y": 100}, "data": {"type": "source"} },
      { "id": "clean",     "label": "Clean",     "position": {"x": 200, "y": 100}, "data": {"type": "transform"} },
      { "id": "aggregate", "label": "Aggregate", "position": {"x": 400, "y": 100}, "data": {"type": "transform"} },
      { "id": "load",      "label": "Load",      "position": {"x": 600, "y": 100}, "data": {"type": "destination"} }
    ],
    "edges": [
      {"source": "ingest",    "target": "clean"},
      {"source": "clean",     "target": "aggregate"},
      {"source": "aggregate", "target": "load"}
    ],
    "execution_order": ["ingest", "clean", "aggregate", "load"]
  },
  "message": "Success",
  "metadata": null
}
```

---

### `POST /api/v1/pipeline/generate-dag`
Generate a DAG from natural language (stub — returns placeholder nodes).

**Request body:**
```json
{
  "description": "Ingest users table from PostgreSQL, filter inactive users, and load into Snowflake",
  "workspace_id": "123e4567-e89b-12d3-a456-426614174000"
}
```

**Expected response `200`:**
```json
{
  "success": true,
  "data": {
    "nodes": [
      { "id": "source_abc12345",      "label": "Source",      "type": "source" },
      { "id": "transform_abc12345",   "label": "Transform",   "type": "transform" },
      { "id": "destination_abc12345", "label": "Destination", "type": "destination" }
    ],
    "edges": [
      { "source": "source_abc12345",    "target": "transform_abc12345" },
      { "source": "transform_abc12345", "target": "destination_abc12345" }
    ],
    "description": "Ingest users table...",
    "workspace_id": "123e4567...",
    "generated": true,
    "stub": true
  },
  "message": "Success",
  "metadata": null
}
```

---

### `POST /api/v1/pipeline/trigger`
Trigger a pipeline execution (stub — returns a fake workflow run ID).

**Request body:**
```json
{
  "pipeline_id": "pipeline-001",
  "params": {
    "batch_size": 1000,
    "dry_run": false
  }
}
```

**Expected response `200`:**
```json
{
  "success": true,
  "data": { "workflow_run_id": "wf-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" },
  "message": "Success",
  "metadata": null
}
```

---

## 6. Personas

### `GET /api/v1/personas`
List all active personas (from in-memory cache).

**Expected response `200`:**
```json
{
  "success": true,
  "data": [],
  "message": "Success",
  "metadata": null
}
```

---

### `POST /api/v1/personas`
Create a new persona.

**Request body:**
```json
{
  "slug": "data-analyst",
  "name": "Data Analyst",
  "description": "Specialized in SQL queries and data analysis",
  "system_prompt": "You are an expert data analyst. When given a question, write precise SQL queries and explain your reasoning clearly.",
  "model": "gpt-4o",
  "temperature": 0.3,
  "max_tokens": 2048,
  "tags": ["analytics", "sql", "reporting"],
  "created_by": "123e4567-e89b-12d3-a456-426614174000",
  "workspace_id": "123e4567-e89b-12d3-a456-426614174000",
  "is_system": false,
  "is_active": true
}
```

**Expected response `201`:**
```json
{
  "success": true,
  "data": {
    "id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    "slug": "data-analyst",
    "name": "Data Analyst",
    "model": "gpt-4o",
    "temperature": 0.3,
    "max_tokens": 2048,
    "is_system": false,
    "is_active": true,
    "created_at": "2026-04-29T10:00:00",
    "updated_at": "2026-04-29T10:00:00"
  },
  "message": "Persona created",
  "metadata": null
}
```

**Validation errors to test:**
- `temperature` outside `0.0–2.0` → `422`
- `max_tokens` less than `1` → `422`
- Missing required field `slug` → `422`

---

### `GET /api/v1/personas/{persona_id}`
Get a single persona by UUID.

**Path param:** `persona_id` = UUID from the create response

**`404` when not found:**
```json
{ "success": false, "data": null, "message": "Persona <id> not found", "metadata": null }
```

---

### `PUT /api/v1/personas/{persona_id}`
Update a persona.

**Request body (partial update supported — only changed fields needed):**
```json
{
  "name": "Senior Data Analyst",
  "temperature": 0.5,
  "system_prompt": "You are a senior data analyst with 10 years of experience..."
}
```

---

### `DELETE /api/v1/personas/{persona_id}`
Delete a persona. Returns `204 No Content`.

**Test: deleting a system persona returns `403`:**
```json
{ "success": false, "data": null, "message": "System personas cannot be deleted", "metadata": null }
```

---

## 7. API Keys

### `GET /api/v1/api-keys`
List all active API keys (encrypted key field is never returned).

---

### `POST /api/v1/api-keys`
Store an encrypted API key.

**Request body:**
```json
{
  "provider": "openai",
  "model": "gpt-4o",
  "label": "Production OpenAI Key",
  "api_key": "sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "user_id": "123e4567-e89b-12d3-a456-426614174000",
  "workspace_id": "123e4567-e89b-12d3-a456-426614174000"
}
```

> **Note:** `ENCRYPTION_KEY` env var must be set, otherwise the server returns `500 — ENCRYPTION_KEY is not configured`.

**Valid `provider` values:** `openai` | `gemini` | `ollama` | `localai`

**Expected response `201`:**
```json
{
  "success": true,
  "data": {
    "id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    "user_id": "123e4567-...",
    "workspace_id": "123e4567-...",
    "provider": "openai",
    "model": "gpt-4o",
    "label": "Production OpenAI Key",
    "is_active": true,
    "last_used_at": null,
    "created_at": "2026-04-29T10:00:00",
    "updated_at": "2026-04-29T10:00:00"
  },
  "message": "API key created",
  "metadata": null
}
```

**Test: Anthropic key:**
```json
{
  "provider": "openai",
  "model": "claude-opus-4-7",
  "label": "Anthropic Production",
  "api_key": "sk-ant-xxxxxxxxxxxxxxxx",
  "user_id": "123e4567-e89b-12d3-a456-426614174000",
  "workspace_id": "123e4567-e89b-12d3-a456-426614174000"
}
```

---

### `GET /api/v1/api-keys/{key_id}`
Get a single key by UUID. Encrypted field is never exposed.

---

### `DELETE /api/v1/api-keys/{key_id}`
Soft-delete (sets `is_active = false`). Returns `204 No Content`.

---

## 8. Agents (SSE Streaming)

### `POST /api/v1/agents/run`
Run an agent with streaming LLM response. **Requires a Persona and API Key to exist first.**

**Prerequisites:**
1. Create a Persona (section 6)
2. Create an API Key for the matching provider (section 7)

**Request body:**
```json
{
  "persona_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "messages": [
    { "role": "user", "content": "What is the total revenue by region for Q1 2026?" }
  ],
  "user_message": ""
}
```

**With message history:**
```json
{
  "persona_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "messages": [
    { "role": "user",      "content": "List all tables in the database" },
    { "role": "assistant", "content": "The tables are: users, orders, products..." },
    { "role": "user",      "content": "Show me the schema for the orders table" }
  ],
  "user_message": ""
}
```

> **Note:** Swagger UI does not render SSE streams. Use `curl` to test:
> ```bash
> curl -N -X POST http://localhost:8000/api/v1/agents/run \
>   -H "Content-Type: application/json" \
>   -H "Authorization: Bearer <token>" \
>   -d '{"persona_id":"<uuid>","messages":[{"role":"user","content":"Hello"}]}'
> ```

**SSE token stream:**
```
data: {"type": "token",  "content": "Hello",  "metadata": {"model": "gpt-4o", "provider": "openai"}}
data: {"type": "token",  "content": "!",       "metadata": {"model": "gpt-4o", "provider": "openai"}}
data: {"type": "done"}
```

**SSE error event (missing API key):**
```
data: {"type": "error", "content": "No active API key found for provider 'openai' in workspace '...'", "metadata": {"provider": "openai"}}
```

**Provider resolution from model name:**
| Model prefix | Provider |
|---|---|
| `gpt-*`, `o1-*`, `o3-*` | `openai` |
| `claude-*` | `anthropic` |
| `gemini-*` | `google` |
| anything else | `openai` (default) |

---

## 9. Subscriptions (CDC)

### `POST /api/v1/subscriptions/{connector_id}/activate`
Activate a CDC subscription for a connector.

**Path param:** `connector_id` = UUID of a workspace connector

**Request body:**
```json
{
  "config": {
    "tables": ["users", "orders"],
    "slot_name": "dataagentx_slot",
    "publication_name": "dataagentx_pub"
  }
}
```

**Expected response `200`:**
```json
{
  "success": true,
  "data": {
    "id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    "workspace_connector_id": "xxxxxxxx-...",
    "status": "active",
    "last_event_at": null,
    "config": { "tables": ["users", "orders"], ... }
  },
  "message": "Success",
  "metadata": null
}
```

---

### `POST /api/v1/subscriptions/{connector_id}/pause`
Pause an active subscription.

**No request body required.**

**`404` when no subscription exists for the connector:**
```json
{ "success": false, "data": null, "message": "Subscription for connector <id> not found", "metadata": null }
```

---

### `GET /api/v1/subscriptions/{connector_id}/status`
Get subscription status and metrics.

**Expected response `200`:**
```json
{
  "success": true,
  "data": {
    "status": "active",
    "last_event_at": null,
    "event_count": 0,
    "consumer_lag": 0
  },
  "message": "Success",
  "metadata": null
}
```

---

## 10. Workflows (Temporal — Stubs)

All workflow endpoints are stubs. They return consistent shapes but do not call Temporal yet.

### `POST /api/v1/workflows/{workflow_id}/pause`

**Path param:** `workflow_id` = any string, e.g. `wf-abc123`

**Expected response `200`:**
```json
{
  "success": true,
  "data": { "workflow_id": "wf-abc123", "status": "paused", "message": "Pause signal sent (stub)" },
  "message": "Success",
  "metadata": null
}
```

---

### `POST /api/v1/workflows/{workflow_id}/resume`
```json
{ "data": { "workflow_id": "wf-abc123", "status": "running", "message": "Resume signal sent (stub)" } }
```

### `POST /api/v1/workflows/{workflow_id}/cancel`
```json
{ "data": { "workflow_id": "wf-abc123", "status": "cancelled", "message": "Cancellation requested (stub)" } }
```

### `POST /api/v1/workflows/{workflow_id}/terminate`
```json
{ "data": { "workflow_id": "wf-abc123", "status": "terminated", "message": "Workflow terminated (stub)" } }
```

### `POST /api/v1/workflows/{workflow_id}/retry`
```json
{ "data": { "workflow_id": "wf-abc123", "status": "running", "message": "Retry initiated (stub)" } }
```

### `GET /api/v1/workflows/{workflow_id}/status`
```json
{
  "data": {
    "workflow_id": "wf-abc123",
    "status": "unknown",
    "start_time": null,
    "end_time": null,
    "error": null,
    "message": "Temporal integration pending (stub)"
  }
}
```

---

## 11. Infrastructure (All 501 — Not Implemented)

All infrastructure endpoints return `501 Not Implemented`.

| Method | Path |
|--------|------|
| `POST` | `/api/v1/infrastructure/provision` |
| `POST` | `/api/v1/infrastructure/destroy` |
| `GET`  | `/api/v1/infrastructure/status/{provision_id}` |
| `GET`  | `/api/v1/infrastructure/` |

**Response for all:**
```json
{
  "success": false,
  "data": null,
  "message": "Feature planned for future release",
  "metadata": null
}
```

---

## End-to-End Test Flow (Recommended Order)

Run these in sequence to test the full system:

```
1.  GET  /health/live                                          → 200 alive
2.  GET  /health/ready                                         → 200 or 503
3.  GET  /api/v1/system/metadata                               → 200 platform info
4.  GET  /api/v1/connectors/registry                           → 200 list of types
5.  GET  /api/v1/connectors/registry/postgresql                → 200 detail
6.  POST /api/v1/workspaces/<ws_id>/connectors                 → 201 create connector
7.  GET  /api/v1/workspaces/<ws_id>/connectors                 → 200 list connectors
8.  GET  /api/v1/workspaces/<ws_id>/connectors/<conn_id>       → 200 detail
9.  POST /api/v1/workspaces/<ws_id>/connectors/<conn_id>/field-mapping  → 201
10. GET  /api/v1/workspaces/<ws_id>/connectors/<conn_id>/field-mapping  → 200
11. POST /api/v1/pipeline/validate                             → 200 valid DAG
12. POST /api/v1/pipeline/validate                             → 400 cyclic DAG
13. POST /api/v1/pipeline/preview-dag                          → 200 with positions
14. POST /api/v1/pipeline/generate-dag                         → 200 stub DAG
15. POST /api/v1/pipeline/trigger                              → 200 workflow run id
16. POST /api/v1/personas                                      → 201 create persona
17. GET  /api/v1/personas                                      → 200 list
18. POST /api/v1/api-keys                                      → 201 create key
19. GET  /api/v1/api-keys                                      → 200 list
20. POST /api/v1/agents/run  (curl)                            → SSE token stream
21. POST /api/v1/subscriptions/<conn_id>/activate              → 200
22. GET  /api/v1/subscriptions/<conn_id>/status                → 200
23. POST /api/v1/subscriptions/<conn_id>/pause                 → 200
24. POST /api/v1/workflows/wf-test-001/pause                   → 200 stub
25. GET  /api/v1/workflows/wf-test-001/status                  → 200 stub
26. DELETE /api/v1/personas/<persona_id>                       → 204
27. DELETE /api/v1/api-keys/<key_id>                           → 204
28. DELETE /api/v1/workspaces/<ws_id>/connectors/<conn_id>     → 204
```

---

## Common Error Responses

| Status | Meaning | When |
|--------|---------|------|
| `401` | Unauthorized | Missing or expired Bearer token |
| `403` | Forbidden | Trying to delete a system persona |
| `404` | Not Found | Resource UUID does not exist |
| `422` | Validation Error | Invalid request body (Pydantic) |
| `500` | Internal Server Error | Unhandled exception (check logs) |
| `501` | Not Implemented | Infrastructure endpoints |
| `503` | Service Unavailable | Keycloak unreachable |
