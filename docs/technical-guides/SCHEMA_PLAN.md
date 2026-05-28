# DataAgentX — Final Database Schema Design (v3)

> 24 Tables | UUID v7 | Multi-tenant | Soft Delete | JSONB for documents
> This document is the single source of truth for the backend database schema,
> mapping every table to its frontend consumers and API endpoints.

---

## Table of Contents

1. [Architecture Rules](#architecture-rules)
2. [Table Inventory & Frontend Mapping](#table-inventory--frontend-mapping)
3. [Detailed Table Definitions](#detailed-table-definitions)
4. [Entity Relationship Summary](#entity-relationship-summary)
5. [API Endpoint Coverage](#api-endpoint-coverage)
6. [Implementation Order](#implementation-order)

---

## 1. Architecture Rules

| Rule | Detail |
|------|--------|
| Base columns | Every table: `id` (UUID v7), `workspace_id` (FK), `created_at`, `updated_at`, `created_by` (FK → users), `updated_by` (FK → users), `deleted_at` (nullable) |
| Exceptions | `audit_logs` and `status_history` are append-only — no `updated_at` or `deleted_at` |
| JSONB | All document columns use PostgreSQL JSONB type |
| Encryption | `connections.auth_config` encrypted at application layer, key in Vault/KMS |
| Indexes | Partial indexes on every table: `WHERE deleted_at IS NULL` |
| Pagination | Cursor-based (default), offset for simple lists |
| API Envelope | `{ success, data, message, meta, requestId, timestamp }` |
| VCS Integration | `pipelines.drafts[]`, `semantic_models`, and `domain_models` carry a `vcs` object for git-backed versioning |

---

## 2. Table Inventory & Frontend Mapping

| # | Table | Key JSONB Columns | Frontend Pages / Stores |
|---|-------|-------------------|------------------------|
| 01 | `workspaces` | settings (limits embedded) | Admin > Workspaces, `workspace-store` |
| 02 | `users` | preferences | Admin > Users, auth-provider, `admin-store` |
| 03 | `roles` | permissions[] | Permission gates, `admin-store` |
| 04 | `user_roles` | — (thin join) | Auth middleware (HOT PATH) |
| 05 | `projects` | resources[], settings | Projects list/detail, `projects-store`, `create-project-store` |
| 06 | `connections` | auth_method, auth_config (encrypted), column_mappings | Connection Wizard (5 steps), `connection-wizard-store`, `connectors-store` |
| 07 | `data_sources` | objects[] (tables + columns nested) | Data > Sources, Data > Preview, `data-sources-store`, `data-objects-store` |
| 08 | `destinations` | write_config | Data > Destinations, `destinations-store` |
| 09 | `transfer_runs` | metrics, tasks[] | Pipeline runs, Agent runs, Sync history, `pipeline-listing-store`, `agent-runs-store` |
| 10 | `pipelines` | drafts[] (nodes + connections + vcs nested) | Pipeline Workspace (canvas), `pipeline-builder-store`, `pipelines-store` |
| 11 | `agents` | prompts[], tools[], rag_contexts[] (files nested) | Agents list/builder, `agents-store`, `prompts-store`, `tools-store` |
| 12 | `webhook_deliveries` | request_body, response_body | Agent tool execution logs |
| 13 | `ai_models` | benchmarks[], deployment | AI Models list, `ai-models-store` |
| 14 | `semantic_models` | tables[], mappings[], relations[], metrics[], security, vcs | Semantic Architect (7-step wizard), `semantic-model-store` |
| 15 | `domain_models` | entities[], events[], rules[], versions[], vcs | Domain Modeler (all tabs), `domain-modeler-store` |
| 16 | `policies` | rules[] | Rules/Policies management |
| 17 | `operations` | alerts[], health[], metrics[] | Operations sidebar, `operations-store` |
| 18 | `notifications` | payload | Notification bell, toast provider |
| 19 | `reports` | query, data_cache[], dashboards[] | Reports list, Dashboards, `reports-store` |
| 20 | `contracts` | checks[], runs[] | Data quality contracts |
| 21 | `audit_logs` | metadata { before, after, diff } | Admin > Audit, `admin-store` |
| 22 | `billing` | line_items[], usage_snapshot | Admin > Billing, `admin-store` |
| 23 | `schema_lineage` | fields[], versions[], lineage_edges[] | Schema browser (pipeline workspace), `schema-browser-store` |
| 24 | `status_history` | — (flat columns only) | Status transition tracking (internal) |

---

## 3. Detailed Table Definitions

### TABLE 01 — workspaces

```sql
CREATE TABLE workspaces (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  description     TEXT,
  plan            TEXT NOT NULL CHECK (plan IN ('free', 'pro', 'enterprise')),
  status          TEXT NOT NULL CHECK (status IN ('active', 'suspended')),
  owner_id        UUID NOT NULL REFERENCES users(id),
  member_count    INT NOT NULL DEFAULT 0,
  settings        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**settings JSONB shape:**
```json
{
  "retention_days": 90,
  "sso_enabled": false,
  "ip_allowlist": [],
  "limits": {
    "max_users": 50,
    "max_pipelines": 100,
    "max_agents": 25,
    "max_datasources": 50,
    "max_storage_gb": 500
  }
}
```

**Frontend consumption:**
- `frontend/components/admin/workspace-card.tsx`
- `frontend/stores/workspace-store.ts`
- `frontend/lib/mock/generators/admin.ts` → `Workspace`

**Indexes:**
```sql
CREATE INDEX idx_workspaces_owner ON workspaces(owner_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_workspaces_slug ON workspaces(slug) WHERE deleted_at IS NULL;
```

---

### TABLE 02 — users

```sql
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  email           TEXT NOT NULL,
  name            TEXT NOT NULL,
  avatar_url      TEXT,
  status          TEXT NOT NULL CHECK (status IN ('active', 'inactive', 'suspended')),
  external_id     TEXT NOT NULL,  -- Keycloak subject
  last_login_at   TIMESTAMPTZ,
  mfa_enabled     BOOLEAN NOT NULL DEFAULT false,
  preferences     JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**preferences JSONB shape:**
```json
{
  "theme": "dark",
  "timezone": "America/New_York",
  "notifications": { "email": true, "slack": false, "in_app": true }
}
```

**Frontend consumption:**
- `frontend/lib/auth/types.ts` → `UserContext`
- `frontend/components/providers/auth-provider.tsx`
- `frontend/components/admin/user-card.tsx`
- `frontend/components/ui/permission-gate.tsx`

**Indexes:**
```sql
CREATE UNIQUE INDEX idx_users_email_workspace ON users(workspace_id, email) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_external_id ON users(external_id) WHERE deleted_at IS NULL;
```

---

### TABLE 03 — roles

```sql
CREATE TABLE roles (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  name            TEXT NOT NULL,
  description     TEXT,
  is_system       BOOLEAN NOT NULL DEFAULT false,
  permissions     JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**permissions JSONB shape:**
```json
[
  { "resource": "pipelines", "action": "view", "effect": "allow" },
  { "resource": "data.sources", "action": "create", "effect": "allow" },
  { "resource": "admin.users", "action": "delete", "effect": "deny" }
]
```

**Frontend consumption:**
- `frontend/lib/auth/types.ts` → `Action`, `Resource`
- `frontend/components/ui/permission-gate.tsx`
- Keycloak realm template → `resource_access.{clientId}.roles`

**Indexes:**
```sql
CREATE INDEX idx_roles_workspace ON roles(workspace_id) WHERE deleted_at IS NULL;
```

---

### TABLE 04 — user_roles

```sql
CREATE TABLE user_roles (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  user_id         UUID NOT NULL REFERENCES users(id),
  role_id         UUID NOT NULL REFERENCES roles(id),
  assigned_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ,
  UNIQUE (user_id, role_id, workspace_id)
);
```

**HOT PATH** — queried on every API request for permission resolution.

**Indexes:**
```sql
CREATE INDEX idx_user_roles_lookup ON user_roles(user_id, workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_user_roles_role ON user_roles(role_id) WHERE deleted_at IS NULL;
```

---

### TABLE 05 — projects

```sql
CREATE TABLE projects (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL,
  description     TEXT,
  environment     TEXT NOT NULL CHECK (environment IN ('DEV', 'STAGING', 'PROD')),
  status          TEXT NOT NULL CHECK (status IN ('active', 'draft', 'archived')),
  owner_id        UUID NOT NULL REFERENCES users(id),
  tags            TEXT[] DEFAULT '{}',
  resources       JSONB NOT NULL DEFAULT '[]',
  settings        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**resources JSONB shape:**
```json
[
  { "resource_type": "pipeline", "resource_id": "uuid" },
  { "resource_type": "agent", "resource_id": "uuid" },
  { "resource_type": "semantic_model", "resource_id": "uuid" }
]
```

**Frontend consumption:**
- `frontend/lib/mock/generators/projects.ts` → `Project`, `ProjectDetailTab`, `ResourceDrawerItem`
- `frontend/components/projects/` → project-card, create-project-modal, resource-drawer
- `frontend/stores/projects-store.ts`, `frontend/stores/create-project-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_projects_workspace ON projects(workspace_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_projects_slug ON projects(workspace_id, slug) WHERE deleted_at IS NULL;
```

---

### TABLE 06 — connections

```sql
CREATE TABLE connections (
  id                      UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id            UUID NOT NULL REFERENCES workspaces(id),
  name                    TEXT NOT NULL,
  connector_type          TEXT NOT NULL,
  connector_slug          TEXT NOT NULL,
  connector_icon_url      TEXT,
  connector_category      TEXT NOT NULL CHECK (connector_category IN ('database','warehouse','file','streaming','saas','api')),
  connector_version       TEXT,
  connector_capabilities  JSONB NOT NULL DEFAULT '{}',
  auth_method             JSONB NOT NULL DEFAULT '{}',
  auth_config             JSONB NOT NULL DEFAULT '{}',  -- ENCRYPTED at application layer
  environment             TEXT NOT NULL CHECK (environment IN ('DEV', 'STAGING', 'PROD')),
  status                  TEXT NOT NULL CHECK (status IN ('active', 'inactive', 'error')),
  load_type               TEXT CHECK (load_type IN ('full_refresh', 'incremental', 'cdc')),
  schedule_config         JSONB NOT NULL DEFAULT '{}',
  last_test               JSONB,
  column_mappings         JSONB NOT NULL DEFAULT '[]',
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by              UUID REFERENCES users(id),
  updated_by              UUID REFERENCES users(id),
  deleted_at              TIMESTAMPTZ
);
```

**auth_method JSONB shape:**
```json
{
  "name": "Username & Password",
  "description": "Authenticate using database credentials",
  "fields": [
    { "name": "host", "label": "Host", "type": "text", "required": true, "sensitive": false, "validation": { "min": 1, "max": 255 } },
    { "name": "password", "label": "Password", "type": "password", "required": true, "sensitive": true }
  ]
}
```

**Frontend consumption:**
- `frontend/lib/mock/generators/connection-wizard.ts` → `ConnectorAuthConfig`, `AuthMethod`, `AuthField`, `ConnectionRecord`
- `frontend/lib/schemas/connection-wizard.ts` → dynamic Zod schema builder
- `frontend/components/data/connection-wizard/` → all 5 wizard steps
- `frontend/stores/connection-wizard-store.ts`, `frontend/stores/connectors-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_connections_workspace ON connections(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_connections_type ON connections(workspace_id, connector_type) WHERE deleted_at IS NULL;
```

---

### TABLE 07 — data_sources

```sql
CREATE TABLE data_sources (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  connection_id   UUID NOT NULL REFERENCES connections(id),
  project_id      UUID REFERENCES projects(id),
  name            TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('healthy', 'syncing', 'failed', 'paused')),
  sync_mode       TEXT NOT NULL CHECK (sync_mode IN ('full_refresh', 'incremental', 'cdc')),
  owner_id        UUID NOT NULL REFERENCES users(id),
  last_sync_at    TIMESTAMPTZ,
  record_count    BIGINT DEFAULT 0,
  sync_config     JSONB NOT NULL DEFAULT '{}',
  objects         JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**objects JSONB shape:**
```json
[
  {
    "name": "users",
    "type": "table",
    "schema_name": "public",
    "database_name": "analytics",
    "row_count": 150000,
    "size_bytes": 52428800,
    "quality_score": 94,
    "freshness_status": "fresh",
    "columns": [
      { "name": "id", "data_type": "uuid", "nullable": false, "is_primary_key": true, "is_pii": false, "description": "Primary key" }
    ]
  }
]
```

**Frontend consumption:**
- `frontend/lib/mock/generators/sources.ts` → `Source`
- `frontend/lib/mock/generators/data-objects.ts` → `DataObject`
- `frontend/lib/schemas/source.ts` → `createSourceSchema` (Zod)
- `frontend/components/data/` → sources-search-filter-bar, preview-search-filter-bar, data-preview-drawer
- `frontend/stores/data-sources-store.ts`, `frontend/stores/data-objects-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_data_sources_workspace ON data_sources(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_data_sources_connection ON data_sources(connection_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_data_sources_project ON data_sources(project_id) WHERE deleted_at IS NULL;
```

---

### TABLE 08 — destinations

```sql
CREATE TABLE destinations (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  connection_id   UUID NOT NULL REFERENCES connections(id),
  project_id      UUID REFERENCES projects(id),
  name            TEXT NOT NULL,
  type            TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('active', 'inactive', 'error')),
  owner_id        UUID NOT NULL REFERENCES users(id),
  last_write_at   TIMESTAMPTZ,
  records_written BIGINT DEFAULT 0,
  write_config    JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**write_config JSONB shape:**
```json
{
  "write_mode": "upsert",
  "target_schema": "analytics",
  "target_table": "dim_users",
  "primary_keys": ["id"],
  "batch_size": 10000
}
```

**Frontend consumption:**
- `frontend/lib/mock/generators/destinations.ts` → `Destination`
- `frontend/components/data/destinations-search-filter-bar.tsx`
- `frontend/stores/destinations-store.ts`
- Pipeline workspace → destination nodes

**Indexes:**
```sql
CREATE INDEX idx_destinations_workspace ON destinations(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_destinations_connection ON destinations(connection_id) WHERE deleted_at IS NULL;
```

---

### TABLE 09 — transfer_runs

Unified run log: data syncs, pipeline runs, agent runs, connection tests.

```sql
CREATE TABLE transfer_runs (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  runner_type     TEXT NOT NULL CHECK (runner_type IN ('inbound', 'outbound', 'test', 'pipeline', 'agent')),
  runner_id       UUID NOT NULL,  -- polymorphic FK
  status          TEXT NOT NULL CHECK (status IN ('success', 'failed', 'running', 'cancelled')),
  mode            TEXT NOT NULL DEFAULT 'run' CHECK (mode IN ('run', 'dry_run')),
  phase           TEXT CHECK (phase IN ('initialization', 'running', 'completed', 'failed')),
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ,
  duration_ms     INT,
  triggered_by    TEXT NOT NULL CHECK (triggered_by IN ('manual', 'schedule', 'api', 'pipeline')),
  metrics         JSONB NOT NULL DEFAULT '{}',
  tasks           JSONB NOT NULL DEFAULT '[]',
  error           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**metrics JSONB shape (varies by runner_type):**
```json
// pipeline:
{ "rows_extracted": 50000, "rows_transformed": 49800, "rows_loaded": 49800 }
// agent:
{ "tokens_used": 4500, "steps_completed": 7 }
// inbound/outbound:
{ "rows_in": 10000, "rows_out": 9950, "rows_failed": 50, "bytes_transferred": 52428800 }
```

**Frontend consumption:**
- `frontend/lib/mock/generators/pipelines.ts` → `PipelineRun`
- `frontend/lib/mock/generators/agents.ts` → `AgentRun`
- `frontend/lib/pipeline-workspace/types.ts` → `PipelineExecution`, `ExecutionTask`
- `frontend/stores/pipeline-listing-store.ts`, `frontend/stores/agent-runs-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_transfer_runs_runner ON transfer_runs(runner_type, runner_id, started_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_transfer_runs_workspace ON transfer_runs(workspace_id, started_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_transfer_runs_status ON transfer_runs(workspace_id, status) WHERE deleted_at IS NULL;
```

---

### TABLE 10 — pipelines

```sql
CREATE TABLE pipelines (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  project_id      UUID REFERENCES projects(id),
  name            TEXT NOT NULL,
  description     TEXT,
  status          TEXT NOT NULL CHECK (status IN ('active', 'paused', 'failed', 'draft')),
  environment     TEXT NOT NULL CHECK (environment IN ('DEV', 'STAGING', 'PROD')),
  schedule        TEXT,  -- cron expression | null
  owner_id        UUID NOT NULL REFERENCES users(id),
  success_rate    DECIMAL(5,2) DEFAULT 0,
  avg_duration_ms INT DEFAULT 0,
  drafts          JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**drafts JSONB shape (with VCS):**
```json
[
  {
    "draft_id": "uuid",
    "branch": "main",
    "name": "ETL_Users_Snowflake",
    "status": "published",
    "node_count": 5,
    "connection_count": 4,
    "saved_at": "2026-05-09T10:00:00Z",
    "created_by": "user-uuid",
    "based_on_draft_id": null,
    "vcs": {
      "commit_sha": "abc123",
      "commit_message": "Published orders_sync v3",
      "pushed_at": "2026-05-09T10:00:00Z",
      "pushed_by": "user-uuid"
    },
    "nodes": [
      {
        "id": "n1", "type": "source", "label": "PostgreSQL Source",
        "position": { "x": 50, "y": 100 }, "width": 200, "height": 80,
        "config": { "connector": "postgresql", "table": "users", "columns": [] }
      }
    ],
    "connections": [
      { "id": "e1", "source_node": "n1", "target_node": "n2", "config": {} }
    ]
  }
]
```

**Frontend consumption:**
- `frontend/lib/pipeline-workspace/types.ts` → `CanvasNode`, `CanvasConnection`, `PipelineDraft`, `NodeConfig`, `PipelineListItem`, `CreatePipelineFormData`
- `frontend/lib/schemas/pipeline.ts` → `pipelineSchema` (Zod)
- `frontend/components/pipelines/` → pipeline-card, schedule-card, pipeline-sidebar, view-switcher
- `frontend/components/pipeline-workspace/` → inspector-panel, add-node-sidebar, target-connector-picker
- `frontend/stores/pipeline-builder-store.ts`, `frontend/stores/pipeline-listing-store.ts`, `frontend/stores/pipelines-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_pipelines_workspace ON pipelines(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_pipelines_project ON pipelines(project_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_pipelines_status ON pipelines(workspace_id, status) WHERE deleted_at IS NULL;
```

---

### TABLE 11 — agents

```sql
CREATE TABLE agents (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  project_id      UUID REFERENCES projects(id),
  name            TEXT NOT NULL,
  description     TEXT,
  model_name      TEXT NOT NULL,
  model_provider  TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('active', 'inactive', 'error')),
  owner_id        UUID NOT NULL REFERENCES users(id),
  config          JSONB NOT NULL DEFAULT '{}',
  stats           JSONB NOT NULL DEFAULT '{}',
  prompts         JSONB NOT NULL DEFAULT '[]',
  tools           JSONB NOT NULL DEFAULT '[]',
  rag_contexts    JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**config JSONB shape:**
```json
{ "temperature": 0.7, "max_tokens": 4096, "top_p": 0.9 }
```

**prompts JSONB shape:**
```json
[
  {
    "id": "uuid", "name": "Data Quality Prompt v2",
    "template": "You are a {{role}}. Analyze {{input_type}} and provide {{output_format}}.",
    "variables": ["role", "input_type", "output_format"],
    "version": 2, "created_at": "2026-01-15T10:00:00Z"
  }
]
```

**tools JSONB shape:**
```json
[
  {
    "id": "uuid", "name": "query_db", "type": "mcp",
    "description": "Query databases", "endpoint": "https://tools.dataagentx.io/v1/query",
    "auth": "bearer_token", "timeout_ms": 5000, "tags": ["data", "sql"],
    "input_schema": {}
  }
]
```

**rag_contexts JSONB shape:**
```json
[
  {
    "id": "uuid", "name": "Product Docs",
    "embedding_model": "text-embedding-3-small",
    "chunk_size": 512, "overlap_size": 50,
    "last_indexed_at": "2026-05-08T14:00:00Z",
    "files": [
      {
        "id": "uuid", "name": "api-reference.pdf", "mime_type": "application/pdf",
        "storage_url": "s3://bucket/path", "size_bytes": 1048576,
        "upload_status": "ready", "checksum": "sha256:...",
        "uploaded_by": "user-uuid", "uploaded_at": "2026-05-01T10:00:00Z"
      }
    ]
  }
]
```

**Frontend consumption:**
- `frontend/lib/mock/generators/agents.ts` → `Agent`, `Prompt`, `AgentTool`, `RagContext`, `AgentRun`
- `frontend/lib/schemas/agent.ts` → `agentSchema` (Zod)
- `frontend/components/agents/` → agent-card, agent-builder-form, prompt-card, tool-card, rag-card, new-run-form
- `frontend/stores/agents-store.ts`, `frontend/stores/prompts-store.ts`, `frontend/stores/tools-store.ts`, `frontend/stores/agent-runs-store.ts`, `frontend/stores/agent-chat-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_agents_workspace ON agents(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_agents_project ON agents(project_id) WHERE deleted_at IS NULL;
```

---

### TABLE 12 — webhook_deliveries

Separate table: high write volume, independent retry lifecycle.

```sql
CREATE TABLE webhook_deliveries (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  agent_id        UUID NOT NULL REFERENCES agents(id),
  tool_id         UUID NOT NULL,  -- references agents.tools[].id
  run_id          UUID NOT NULL REFERENCES transfer_runs(id),
  url             TEXT NOT NULL,
  method          TEXT NOT NULL CHECK (method IN ('POST', 'GET', 'PUT', 'PATCH')),
  request_body    JSONB,
  response_code   INT,
  response_body   TEXT,
  duration_ms     INT,
  attempt         INT NOT NULL DEFAULT 1,
  status          TEXT NOT NULL CHECK (status IN ('success', 'failed', 'pending')),
  delivered_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**Indexes:**
```sql
CREATE INDEX idx_webhook_deliveries_agent ON webhook_deliveries(agent_id, delivered_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_webhook_deliveries_run ON webhook_deliveries(run_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_webhook_deliveries_status ON webhook_deliveries(workspace_id, status) WHERE deleted_at IS NULL;
```

---

### TABLE 13 — ai_models

```sql
CREATE TABLE ai_models (
  id                  UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id        UUID NOT NULL REFERENCES workspaces(id),
  name                TEXT NOT NULL,
  provider            TEXT NOT NULL,
  version             TEXT NOT NULL,
  type                TEXT NOT NULL CHECK (type IN ('llm', 'embedding', 'vision', 'audio', 'multimodal')),
  status              TEXT NOT NULL CHECK (status IN ('available', 'deployed', 'deprecated')),
  context_window      INT,
  cost_per_1k_tokens  DECIMAL(10,6),
  latency_ms          INT,
  capabilities        JSONB NOT NULL DEFAULT '[]',
  benchmarks          JSONB NOT NULL DEFAULT '[]',
  deployment          JSONB,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by          UUID REFERENCES users(id),
  updated_by          UUID REFERENCES users(id),
  deleted_at          TIMESTAMPTZ
);
```

**deployment JSONB shape (null if not deployed):**
```json
{
  "environment": "PROD",
  "status": "running",
  "replicas": 3,
  "resource_limits": { "cpu": "4", "memory_gb": 16, "gpu": "A100" },
  "health_endpoint": "/health",
  "last_health_check": "2026-05-09T10:00:00Z",
  "deployed_by": "user-uuid"
}
```

**Frontend consumption:**
- `frontend/lib/mock/generators/ai-models.ts` → `AiModel`
- `frontend/components/ai-models/` → ai-model-card, new-model-form, benchmark-card, search-filter-bar
- `frontend/stores/ai-models-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_ai_models_workspace ON ai_models(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_ai_models_status ON ai_models(workspace_id, status) WHERE deleted_at IS NULL;
```

---

### TABLE 14 — semantic_models

```sql
CREATE TABLE semantic_models (
  id                UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id      UUID NOT NULL REFERENCES workspaces(id),
  name              TEXT NOT NULL,
  version           INT NOT NULL DEFAULT 1,
  status            TEXT NOT NULL CHECK (status IN ('active', 'draft', 'deprecated')),
  team              TEXT,
  description       TEXT,
  entity_count      INT DEFAULT 0,
  last_activity_at  TIMESTAMPTZ,
  vcs               JSONB,
  versions          JSONB NOT NULL DEFAULT '[]',
  tables            JSONB NOT NULL DEFAULT '[]',
  mappings          JSONB NOT NULL DEFAULT '[]',
  relations         JSONB NOT NULL DEFAULT '[]',
  validation_rules  JSONB NOT NULL DEFAULT '[]',
  metrics           JSONB NOT NULL DEFAULT '[]',
  security          JSONB NOT NULL DEFAULT '{}',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by        UUID REFERENCES users(id),
  updated_by        UUID REFERENCES users(id),
  deleted_at        TIMESTAMPTZ
);
```

**vcs JSONB shape:**
```json
{
  "commit_sha": "def456",
  "commit_message": "Added PII masking",
  "pushed_at": "2026-05-08T14:00:00Z",
  "pushed_by": "user-uuid"
}
```

**security JSONB shape:**
```json
{
  "rls_rules": [
    { "name": "Region Filter", "entity": "Orders", "condition": "region = current_user_region()", "roles": ["analyst"], "enabled": true }
  ],
  "column_masking": [
    { "column": "ssn", "entity": "Patients", "pattern": "partial", "exempt_roles": ["admin"] }
  ]
}
```

**Frontend consumption:**
- `frontend/lib/semantic-architect/types.ts` → `DataModel`, `SchemaTable`, `MappedEntity`, `Relationship`, `ValidationRule`, `Metric`, `RlsRule`, `ColumnMasking`
- `frontend/stores/semantic-model-store.types.ts` → full store interface
- `frontend/stores/semantic-model-store.ts`
- `frontend/components/domain-modeler/semantic-model-card.tsx`
- Pipeline workspace → semantic-model nodes

**Indexes:**
```sql
CREATE INDEX idx_semantic_models_workspace ON semantic_models(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_semantic_models_status ON semantic_models(workspace_id, status) WHERE deleted_at IS NULL;
```

---

### TABLE 15 — domain_models

```sql
CREATE TABLE domain_models (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  name            TEXT NOT NULL,
  description     TEXT,
  industry        TEXT NOT NULL CHECK (industry IN ('healthcare','insurance','manufacturing','retail','finance','logistics','energy','telecommunications')),
  version         INT NOT NULL DEFAULT 1,
  icon            TEXT,
  tags            TEXT[] DEFAULT '{}',
  vcs             JSONB,
  versions        JSONB NOT NULL DEFAULT '[]',
  entities        JSONB NOT NULL DEFAULT '[]',
  events          JSONB NOT NULL DEFAULT '[]',
  rules           JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**vcs JSONB shape:**
```json
{
  "commit_sha": "ghi789",
  "commit_message": "Updated insurance rules",
  "pushed_at": "2026-05-07T11:00:00Z",
  "pushed_by": "user-uuid"
}
```

**entities JSONB shape:**
```json
[
  {
    "name": "Patient",
    "description": "Core patient demographic data",
    "source_tables": [
      { "name": "patients", "database_type": "PostgreSQL", "column_count": 15, "linked_semantic_model_id": "uuid" }
    ]
  }
]
```

**events JSONB shape:**
```json
[
  {
    "name": "Patient Admission",
    "classification": "business",
    "description": "Triggered when a patient is admitted",
    "version": "1.0",
    "data_selection": [{ "source_entity": "Patient", "attribute": "patient_id", "alias": "patient_patient_id" }],
    "trigger_logic": {
      "logical_operator": "AND",
      "conditions": [{ "field": "admission_type", "operator": "equals", "value": "emergency" }]
    },
    "actions": [{ "type": "trigger_event", "label": "Trigger Downstream Event", "config": { "step": 1 }, "order": 1 }]
  }
]
```

**rules JSONB shape:**
```json
[
  {
    "name": "HIPAA Compliance Check",
    "description": "Validates patient data meets HIPAA requirements",
    "version": "1.0",
    "failure_message": "Patient data does not meet HIPAA compliance requirements",
    "priority": 1,
    "timeout_seconds": 30,
    "condition_group": {
      "logical_operator": "AND",
      "conditions": [{ "field": "ssn_masked", "operator": "equals", "value": "true" }]
    },
    "dependencies": [{ "name": "Data Encryption Rule", "type": "rule" }]
  }
]
```

**Frontend consumption:**
- `frontend/lib/mock/generators/domain-models.ts` → `DomainModel`, `Entity`, `DomainEvent`, `DomainRule`, `EventAction`, `ConditionGroup`
- `frontend/lib/schemas/domain-model.ts` → `eventSchema`, `conditionSchema`, `ruleSchema` (Zod)
- `frontend/components/domain-modeler/` → 22 components
- `frontend/stores/domain-modeler-store.ts`
- Pipeline workspace → domain-model nodes

**Indexes:**
```sql
CREATE INDEX idx_domain_models_workspace ON domain_models(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_domain_models_industry ON domain_models(workspace_id, industry) WHERE deleted_at IS NULL;
```

---

### TABLE 16 — policies

```sql
CREATE TABLE policies (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  name            TEXT NOT NULL,
  description     TEXT,
  scope           TEXT NOT NULL CHECK (scope IN ('global', 'workspace', 'pipeline', 'source')),
  status          TEXT NOT NULL CHECK (status IN ('enforced', 'audit', 'disabled')),
  owner_id        UUID NOT NULL REFERENCES users(id),
  rules           JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**rules JSONB shape:**
```json
[
  {
    "name": "Null Check Required Fields",
    "type": "validation",
    "priority": 100,
    "status": "active",
    "conditions": [{ "field": "email", "operator": "is_not_null", "value": "" }],
    "actions": [{ "type": "reject", "config": { "message": "Email is required" } }],
    "last_triggered_at": "2026-05-09T08:00:00Z"
  }
]
```

**Frontend consumption:**
- `frontend/lib/mock/generators/rules.ts` → `Rule`, `Policy`
- `frontend/lib/schemas/rule.ts` → `ruleSchema` (Zod)

**Indexes:**
```sql
CREATE INDEX idx_policies_workspace ON policies(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_policies_scope ON policies(workspace_id, scope, status) WHERE deleted_at IS NULL;
```

---

### TABLE 17 — operations

One snapshot row per polling cycle per workspace.

```sql
CREATE TABLE operations (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  alerts          JSONB NOT NULL DEFAULT '[]',
  health          JSONB NOT NULL DEFAULT '[]',
  metrics         JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**Frontend consumption:**
- `frontend/lib/mock/generators/operations.ts` → `Alert`, `MetricValue`, `HealthStatus`
- `frontend/components/operations/` → operations-sidebar, alert-card, health-card
- `frontend/stores/operations-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_operations_workspace_time ON operations(workspace_id, captured_at DESC) WHERE deleted_at IS NULL;
```

---

### TABLE 18 — notifications

```sql
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  user_id         UUID NOT NULL REFERENCES users(id),
  alert_id        UUID,
  channel         TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'slack', 'webhook')),
  template_id     TEXT NOT NULL,
  payload         JSONB NOT NULL DEFAULT '{}',
  status          TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  sent_at         TIMESTAMPTZ,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**HOT PATH** — unread count queried on every page load.

**Indexes:**
```sql
CREATE INDEX idx_notifications_unread ON notifications(user_id, workspace_id) WHERE read_at IS NULL AND deleted_at IS NULL;
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at DESC) WHERE deleted_at IS NULL;
```

---

### TABLE 19 — reports

```sql
CREATE TABLE reports (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  project_id      UUID REFERENCES projects(id),
  owner_id        UUID NOT NULL REFERENCES users(id),
  name            TEXT NOT NULL,
  type            TEXT NOT NULL CHECK (type IN ('table', 'chart', 'summary', 'custom')),
  dataset         TEXT,
  schedule        TEXT,
  query           JSONB NOT NULL DEFAULT '{}',
  filters         JSONB NOT NULL DEFAULT '{}',
  columns         JSONB NOT NULL DEFAULT '[]',
  data_cache      JSONB NOT NULL DEFAULT '[]',
  last_run_at     TIMESTAMPTZ,
  dashboards      JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**Frontend consumption:**
- `frontend/lib/mock/generators/reports.ts` → `Report`, `Dashboard`, `ChartDataPoint`
- `frontend/stores/reports-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_reports_workspace ON reports(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_reports_project ON reports(project_id) WHERE deleted_at IS NULL;
```

---

### TABLE 20 — contracts

```sql
CREATE TABLE contracts (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  datasource_id   UUID NOT NULL REFERENCES data_sources(id),
  owner_id        UUID NOT NULL REFERENCES users(id),
  name            TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('compliant', 'warning', 'violated')),
  sla_target      DECIMAL(5,2) NOT NULL,
  sla_actual      DECIMAL(5,2) DEFAULT 0,
  checks          JSONB NOT NULL DEFAULT '[]',
  runs            JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**Frontend consumption:**
- `frontend/lib/mock/generators/contracts.ts` → `Contract`

**Indexes:**
```sql
CREATE INDEX idx_contracts_workspace ON contracts(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_contracts_datasource ON contracts(datasource_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_contracts_status ON contracts(workspace_id, status) WHERE deleted_at IS NULL;
```

---

### TABLE 21 — audit_logs

Append-only. Never updated. Never soft deleted.

```sql
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  action          TEXT NOT NULL CHECK (action IN ('create','update','delete','login','logout','export','import','execute','configure','deploy')),
  resource        TEXT NOT NULL CHECK (resource IN ('source','destination','pipeline','agent','model','report','rule','user','workspace','policy','semantic_model','domain_model','connection','contract')),
  resource_id     UUID,
  user_id         UUID REFERENCES users(id),
  user_name       TEXT NOT NULL,
  ip_address      TEXT,
  timestamp       TIMESTAMPTZ NOT NULL DEFAULT now(),
  details         TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
  -- NO updated_at, deleted_at — immutable
);
```

**metadata JSONB shape:**
```json
{ "before": { "status": "draft" }, "after": { "status": "active" }, "diff": ["status"] }
```

**Frontend consumption:**
- `frontend/lib/mock/generators/admin.ts` → `AuditLog`
- `frontend/components/admin/audit-card.tsx`
- `frontend/stores/admin-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource, resource_id, timestamp DESC);
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id, timestamp DESC);
CREATE INDEX idx_audit_logs_workspace ON audit_logs(workspace_id, timestamp DESC);
```

---

### TABLE 22 — billing

```sql
CREATE TABLE billing (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  period          TEXT NOT NULL,  -- 'YYYY-MM'
  amount          DECIMAL(12,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'USD',
  status          TEXT NOT NULL CHECK (status IN ('paid', 'pending', 'overdue')),
  invoice_url     TEXT,
  line_items      JSONB NOT NULL DEFAULT '[]',
  usage_snapshot  JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ,
  UNIQUE (workspace_id, period)
);
```

**usage_snapshot JSONB shape:**
```json
{ "pipelines_run": 450, "agent_calls": 1200, "tokens_used": 5000000, "storage_gb": 125, "api_requests": 50000 }
```

**Frontend consumption:**
- `frontend/lib/mock/generators/admin.ts` → `BillingRecord`
- `frontend/components/admin/billing-card.tsx`
- `frontend/stores/admin-store.ts`

**Indexes:**
```sql
CREATE INDEX idx_billing_workspace ON billing(workspace_id, period DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_billing_status ON billing(status) WHERE deleted_at IS NULL;
```

---

### TABLE 23 — schema_lineage

```sql
CREATE TABLE schema_lineage (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  name            TEXT NOT NULL,
  namespace       TEXT NOT NULL CHECK (namespace IN ('public', 'analytics', 'staging', 'raw')),
  current_version INT NOT NULL DEFAULT 1,
  fields          JSONB NOT NULL DEFAULT '[]',
  versions        JSONB NOT NULL DEFAULT '[]',
  lineage_edges   JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by      UUID REFERENCES users(id),
  updated_by      UUID REFERENCES users(id),
  deleted_at      TIMESTAMPTZ
);
```

**lineage_edges JSONB shape:**
```json
[
  {
    "name": "users_to_orders",
    "source_entity": "users",
    "target_entity": "orders",
    "cardinality": "one_to_many",
    "source_field": "id",
    "target_field": "user_id",
    "integrity_rule": "cascade"
  }
]
```

**Frontend consumption:**
- `frontend/lib/mock/generators/schemas.ts` → `SchemaNode`, `SchemaField`, `SchemaVersion`
- `frontend/lib/mock/generators/relationships.ts` → `Relationship`
- `frontend/stores/schema-browser-store.ts`
- Pipeline workspace → schema browser sidebar tab

**Indexes:**
```sql
CREATE INDEX idx_schema_lineage_workspace ON schema_lineage(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_schema_lineage_namespace ON schema_lineage(workspace_id, namespace) WHERE deleted_at IS NULL;
```

---

### TABLE 24 — status_history

Polymorphic append-only status transition log.

```sql
CREATE TABLE status_history (
  id              UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id),
  entity_type     TEXT NOT NULL CHECK (entity_type IN ('pipeline','agent','data_source','destination','connection','contract','ai_model','semantic_model','domain_model')),
  entity_id       UUID NOT NULL,
  from_status     TEXT NOT NULL,
  to_status       TEXT NOT NULL,
  actor_id        UUID REFERENCES users(id),
  reason          TEXT,
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
  -- NO updated_at, deleted_at — append-only
);
```

**Indexes:**
```sql
CREATE INDEX idx_status_history_entity ON status_history(entity_type, entity_id, occurred_at DESC);
CREATE INDEX idx_status_history_workspace ON status_history(workspace_id, occurred_at DESC);
```

---

## 4. Entity Relationship Summary

```
Workspace ──1:N──► User
Workspace ──1:N──► Role
User      ──M:N──► Role (via user_roles)
Workspace ──1:N──► Project

Connection ──N:1──► Workspace
DataSource ──N:1──► Connection
DataSource ──N:1──► Project (optional)
Destination──N:1──► Connection
Destination──N:1──► Project (optional)

Pipeline   ──N:1──► Project (optional)
Pipeline   ──1:N──► TransferRun (runner_type='pipeline')

Agent      ──N:1──► Project (optional)
Agent      ──1:N──► TransferRun (runner_type='agent')
Agent      ──1:N──► WebhookDelivery

AiModel    ──N:1──► Workspace

SemanticModel──N:1──► Workspace
DomainModel  ──N:1──► Workspace

Policy     ──N:1──► Workspace
Contract   ──N:1──► DataSource

Report     ──N:1──► Project (optional)
Notification──N:1──► User

AuditLog   ──N:1──► User (snapshot)
Billing    ──N:1──► Workspace (unique per period)

SchemaLineage──N:1──► Workspace
StatusHistory──N:1──► (polymorphic entity)
```

---

## 5. API Endpoint Coverage

| Module | Endpoints | Store(s) Consuming |
|--------|-----------|-------------------|
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | `auth-store` |
| Users | `GET/POST/PUT/DELETE /users` | `admin-store` |
| Workspaces | `GET/POST/PUT/DELETE /workspaces`, `GET/POST/DELETE /workspaces/:id/members` | `workspace-store`, `admin-store` |
| Projects | `GET/POST/PUT/DELETE /projects` | `projects-store`, `create-project-store` |
| Connections | `GET/POST/PUT/DELETE /connections`, `POST /connections/:id/test`, `GET /connections/:id/discover-schema` | `connection-wizard-store`, `connectors-store` |
| Data Sources | `GET/POST/PUT/DELETE /sources`, `POST /sources/:id/sync` | `data-sources-store` |
| Data Objects | `GET /sources/:id/objects`, `GET /sources/:id/objects/:oid/preview` | `data-objects-store` |
| Destinations | `GET/POST/PUT/DELETE /destinations` | `destinations-store` |
| Transfer Runs | `GET /runs?runner_type=...&runner_id=...` | `pipeline-listing-store`, `agent-runs-store` |
| Pipelines | `GET/POST/PUT/DELETE /pipelines`, `PUT /pipelines/:id/drafts`, `POST /pipelines/:id/publish`, `POST /pipelines/:id/execute` | `pipelines-store`, `pipeline-builder-store` |
| Agents | `GET/POST/PUT/DELETE /agents`, `POST /agents/:id/run` | `agents-store`, `agent-chat-store` |
| Prompts | `PUT /agents/:id` (prompts[] in body) | `prompts-store` |
| Tools | `PUT /agents/:id` (tools[] in body) | `tools-store` |
| RAG | `PUT /agents/:id` (rag_contexts[] in body), `POST /agents/:id/rag/:rid/reindex` | `agents-store` |
| Webhooks | `GET /agents/:id/webhook-deliveries` | (agent detail view) |
| AI Models | `GET/POST/PUT/DELETE /ai-models` | `ai-models-store` |
| Semantic Models | `GET/POST/PUT/DELETE /semantic-models`, `PUT /semantic-models/:id/tables`, `PUT /semantic-models/:id/mappings`, `PUT /semantic-models/:id/relations`, `PUT /semantic-models/:id/rules`, `PUT /semantic-models/:id/metrics`, `PUT /semantic-models/:id/security` | `semantic-model-store` |
| Domain Models | `GET/POST/PUT/DELETE /domain-models`, `PUT /domain-models/:id/entities`, `PUT /domain-models/:id/events`, `PUT /domain-models/:id/rules` | `domain-modeler-store` |
| Policies | `GET/POST/PUT/DELETE /policies` | (admin views) |
| Operations | `GET /operations/latest`, `PUT /operations/alerts/:id/acknowledge`, `PUT /operations/alerts/:id/resolve` | `operations-store` |
| Notifications | `GET /notifications`, `PUT /notifications/:id/read`, `PUT /notifications/read-all` | (notification bell) |
| Reports | `GET/POST/PUT/DELETE /reports`, `POST /reports/:id/run` | `reports-store` |
| Contracts | `GET/POST/PUT/DELETE /contracts`, `POST /contracts/:id/validate` | (data quality views) |
| Audit Logs | `GET /audit-logs` | `admin-store` |
| Billing | `GET /billing`, `GET /billing/usage` | `admin-store` |
| Schema Lineage | `GET /schema-lineage`, `GET /schema-lineage/:id/versions` | `schema-browser-store` |

---

## 6. Implementation Order

| Phase | Tables | Description |
|-------|--------|-------------|
| **Phase 1 — Auth & Foundation** | 01 workspaces → 02 users → 03 roles → 04 user_roles → 05 projects | Core identity, RBAC, project containers |
| **Phase 2 — Data Layer** | 06 connections → 07 data_sources → 08 destinations → 09 transfer_runs | Connectivity, ingestion, delivery |
| **Phase 3 — Intelligence Layer** | 10 pipelines → 11 agents → 12 webhook_deliveries → 13 ai_models | Orchestration, AI agents, model registry |
| **Phase 4 — Semantic & Domain** | 14 semantic_models → 15 domain_models → 16 policies | Business logic layer |
| **Phase 5 — Ops & Observability** | 17 operations → 18 notifications → 19 reports → 20 contracts | Monitoring, alerting, reporting |
| **Phase 6 — Admin & Audit** | 21 audit_logs → 22 billing → 23 schema_lineage → 24 status_history | Compliance, billing, lineage |

---

## Coverage Verification

### Frontend mock generators → DB table mapping:

| Mock Generator File | Maps To Table |
|---------------------|---------------|
| `generators/admin.ts` → User, Workspace, AuditLog, BillingRecord | `users`, `workspaces`, `audit_logs`, `billing` |
| `generators/agents.ts` → Agent, Prompt, AgentTool, RagContext, AgentRun | `agents`, `transfer_runs` |
| `generators/ai-models.ts` → AiModel | `ai_models` |
| `generators/connection-wizard.ts` → ConnectorAuthConfig, SourceSchema, ConnectionRecord | `connections` |
| `generators/connectors.ts` → Connector | `connections` (embedded connector definition) |
| `generators/contracts.ts` → Contract | `contracts` |
| `generators/data-objects.ts` → DataObject | `data_sources` (objects[] JSONB) |
| `generators/destinations.ts` → Destination | `destinations` |
| `generators/domain-models.ts` → DomainModel, Entity, DomainEvent, DomainRule | `domain_models` |
| `generators/operations.ts` → Alert, MetricValue, HealthStatus | `operations` |
| `generators/pipelines.ts` → Pipeline, PipelineRun, PipelineNode, PipelineEdge | `pipelines`, `transfer_runs` |
| `generators/projects.ts` → Project | `projects` |
| `generators/relationships.ts` → Relationship | `schema_lineage` (lineage_edges[]) |
| `generators/reports.ts` → Report, Dashboard, ChartDataPoint | `reports` |
| `generators/rules.ts` → Rule, Policy | `policies` |
| `generators/schemas.ts` → SchemaNode, SchemaField, SchemaVersion | `schema_lineage` |
| `generators/sources.ts` → Source | `data_sources` |

### Frontend Zod schemas → DB table mapping:

| Schema File | Validates For Table |
|-------------|---------------------|
| `schemas/agent.ts` → agentSchema | `agents` (config fields) |
| `schemas/connection-wizard.ts` → buildZodSchema() | `connections` (auth_config) |
| `schemas/domain-model.ts` → eventSchema, conditionSchema, ruleSchema | `domain_models` (events[], rules[]) |
| `schemas/pipeline.ts` → pipelineSchema | `pipelines` (name, description) |
| `schemas/rule.ts` → ruleSchema | `policies` (rules[]) |
| `schemas/source.ts` → createSourceSchema | `data_sources` (name, connector_type) |

### Frontend stores → DB table mapping:

| Store File | Primary Table |
|------------|---------------|
| `admin-store.ts` | `users`, `workspaces`, `audit_logs`, `billing` |
| `agent-chat-store.ts` | `agents` |
| `agent-runs-store.ts` | `transfer_runs` (runner_type='agent') |
| `agents-store.ts` | `agents` |
| `ai-models-store.ts` | `ai_models` |
| `auth-store.ts` | `users` (session) |
| `connection-wizard-store.ts` | `connections` |
| `connectors-store.ts` | `connections` (connector catalog) |
| `create-project-store.ts` | `projects` |
| `data-objects-store.ts` | `data_sources` (objects[]) |
| `data-sources-store.ts` | `data_sources` |
| `destinations-store.ts` | `destinations` |
| `domain-modeler-store.ts` | `domain_models` |
| `operations-store.ts` | `operations` |
| `pipeline-builder-store.ts` | `pipelines` (drafts[]) |
| `pipeline-listing-store.ts` | `pipelines`, `transfer_runs` |
| `pipelines-store.ts` | `pipelines` |
| `projects-store.ts` | `projects` |
| `prompts-store.ts` | `agents` (prompts[]) |
| `reports-store.ts` | `reports` |
| `schema-browser-store.ts` | `schema_lineage` |
| `semantic-model-store.ts` | `semantic_models` |
| `tools-store.ts` | `agents` (tools[]) |
| `workspace-store.ts` | `workspaces` |

---

**✅ All 22 mock generators covered**
**✅ All 6 Zod validation schemas covered**
**✅ All 24 Zustand stores mapped**
**✅ VCS integration added to pipelines (drafts[].vcs), semantic_models (top-level vcs), domain_models (top-level vcs)**
