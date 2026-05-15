# Design Document: Pipeline Workspace Enhancements

## Architecture Overview

This feature extends the existing pipeline workspace across both the FastAPI backend and Next.js frontend. The architecture follows the established patterns:

- **Backend**: New SQLAlchemy models + Alembic migrations, Pydantic schemas, GenericCRUDService-based routers, and a new single-node execution service
- **Frontend**: New Zustand stores, extended Zod schemas, updated TypeScript interfaces, and lifecycle hooks for persistence

The changes are organized into four layers:
1. **Data Layer** — New tables (pipeline_projects, node_type_definitions, node_config_schemas) and Pipeline model modifications
2. **Service Layer** — Batch component sync, single-node execution orchestration
3. **Presentation Layer** — Frontend stores, type unification, schema alignment, draft persistence
4. **Integration Layer** — Full API integration for all pipeline CRUD operations and URL-based deep linking for every workspace state

**Key Architectural Principle: API-First, URL-Driven**

Every pipeline operation (create, list, open, update, delete, execute) flows through the backend API. No pipeline exists only in local state. The frontend stores act as a cache/sync layer over the backend. Additionally, all workspace state is reflected in the URL so that:
- Page refresh restores the exact pipeline, selected node, open panel, and view mode
- Browser back/forward navigates between pipeline states
- URLs can be shared to link directly to a specific pipeline + node + panel configuration

**Mandatory Data Flow Pattern:**

All pipeline-related operations MUST follow this unidirectional flow:

```
User Action → Zustand Store Action → API Call → API Response → Zustand State Update → UI Re-render
```

Rules:
1. **UI reads ONLY from Zustand** — components never call APIs directly, never hold local state for data that should be in a store
2. **Zustand actions call APIs** — every store action that mutates server state calls the backend first, then updates local state on success
3. **Optimistic updates are optional** — for UX-critical paths (node drag, canvas pan), local state updates immediately and syncs to backend debounced. For CRUD operations, wait for API success before updating store.
4. **Error handling in stores** — if an API call fails, the store sets `error` state and the UI reacts to it. No silent failures.
5. **No mock data in production paths** — all mock data files are development-only. Production code paths always hit the API.

```
┌─────────┐     ┌──────────────┐     ┌─────────┐     ┌──────────────┐     ┌────┐
│  User   │────▶│ Zustand Store│────▶│   API   │────▶│ Zustand Store│────▶│ UI │
│ Action  │     │   Action     │     │  Call   │     │ State Update │     │    │
└─────────┘     └──────────────┘     └─────────┘     └──────────────┘     └────┘
                                          │
                                          ▼
                                    ┌───────────┐
                                    │  Backend  │
                                    │  (FastAPI)│
                                    └───────────┘
```

**Store responsibility map:**

| Store | Responsibility | API Prefix |
|-------|---------------|------------|
| `pipelines-store` | Pipeline CRUD, drafts save | `/pipelines` |
| `pipeline-builder-store` | Active pipeline state, tabs, canvas map | `/pipelines/{id}` |
| `pipeline-components-store` | Node code accumulation, batch sync | `/pipelines/{id}/components` |
| `pipeline-execution-store` | Execute, cancel, retry, single-node run | `/pipelines/{id}/execute`, `/pipelines/{id}/runs` |
| `pipeline-listing-store` | Dashboard list, search, filter | `/pipelines` |
| `pipeline-projects-store` | Pipeline project CRUD | `/pipeline-projects` |
| `pipeline-node-types-store` | Node type definitions, config schemas | `/node-types` |
| `system-runtimes-store` | Available runtimes for creation flow | `/system-runtimes` |
| `workspace-services-store` | GitHub/Snowflake integration configs | `/workspace-services` |
| `github-store` | GitHub operations (repos, branches, commit, push) | `/github` |
| `snowflake-schema-store` | Schema browser tree, table columns | `/snowflake/schemas` |
| `workspace-store` | Canvas UI state (nodes, connections, selection, panels) | Syncs via `pipelines-store.saveDrafts()` |

**Concrete Flow Examples:**

**1. Create Pipeline:**
```
User clicks "Create" → pipeline-builder-store.createPipeline(data)
  → POST /pipelines { name, pipeline_type, environment, system_runtime_id, drafts }
  → API returns PipelineResponse with backend-assigned UUID
  → pipeline-builder-store sets { currentPipelineId, pipelines: [..., newPipeline] }
  → UI navigates to /pipelines/builder?mode=canvas&id={newId}
  → workspace-store.restoreFromDraft(pipeline.drafts[0])
  → Canvas renders nodes from store
```

**2. Open Pipeline (from dashboard or URL refresh):**
```
User clicks pipeline card (or page loads with ?id=xxx)
  → pipeline-builder-store.openPipeline(id)
  → GET /pipelines/{id}
  → API returns full pipeline with drafts
  → pipelines-store updates data[]
  → workspace-store.restoreFromDraft(drafts[last])
  → pipeline-components-store.loadFromBackend(id)
    → GET /pipelines/{id}/components
    → Store populates components map
  → UI renders canvas from workspace-store.nodes/connections
```

**3. Rename Pipeline:**
```
User edits name in topbar → workspace-store.setPipelineName(newName)
  → Local state updates immediately (optimistic)
  → Debounced 1s: pipelines-store.update(id, { name: newName })
    → PUT /pipelines/{id} { name }
    → On success: pipelines-store updates data[]
    → On failure: workspace-store reverts name, sets error
```

**4. Run Pipeline:**
```
User clicks "Run" → pipeline-execution-store.executePipeline(id, { dry_run: false })
  → POST /pipelines/{id}/execute { dry_run: false }
  → API returns { run_id, status: "running" }
  → pipeline-execution-store sets { currentRunId, status: "running" }
  → UI opens Pipeline Runner panel
  → pipeline-execution-store.streamLogs(id, runId)
    → GET /pipelines/{id}/runs/{run_id}/logs/stream (SSE)
    → Each SSE event → pipeline-execution-store appends to logs[]
    → UI auto-scrolls log panel
  → On completion: pipeline-execution-store.fetchMetrics(id, runId)
    → GET /pipelines/{id}/runs/{run_id}/metrics
    → Store sets executionMetrics
    → UI renders metrics tab
```

**5. Run Single Node:**
```
User clicks "Run" on a node → pipeline-execution-store.executeNode(pipelineId, nodeId)
  → POST /pipelines/{id}/nodes/{node_id}/execute
  → API returns { status, duration_ms, columns, rows }
  → pipeline-execution-store sets { nodeRunResult }
  → UI opens Node Run Drawer with result table
```

**6. Auto-Save Canvas (debounced):**
```
User drags node / adds connection → workspace-store updates nodes/connections
  → Debounced 2s: pipelines-store.saveDrafts(id, serializeCanvasToDrafts(nodes, connections))
    → PUT /pipelines/{id} { drafts }
    → On success: UI shows "✓ Saved" indicator
    → On failure: UI shows error toast, retries on next change
```

**7. Exit Workspace:**
```
User navigates away or closes tab → beforeunload fires
  → pipeline-components-store.syncToBackend(pipelineId)
    → POST /pipelines/{id}/components/batch [all accumulated components]
  → pipelines-store.saveDrafts(pipelineId, drafts)
    → PUT /pipelines/{id} { drafts }
  → Navigation proceeds
```

**8. Schema Browser:**
```
User clicks "Schemas" button → workspace-store.setSidebarTab("schemas")
  → snowflake-schema-store.fetchSchemaTree()
    → GET /snowflake/schemas
    → API resolves correct Snowflake (system or user based on env flag)
    → Returns { databases: [{ schemas: [{ tables: [...] }] }] }
    → Store sets schemaTree
  → UI renders tree from snowflake-schema-store.schemaTree
User expands table → snowflake-schema-store.fetchTableColumns(db, schema, table)
  → GET /snowflake/schemas/{db}/{schema}/{table}
  → Store sets columns for that table
  → UI renders column list
```

**9. Publish (Commit + Push):**
```
User fills commit message, clicks "Commit & Push"
  → github-store.commitAndPush(owner, repo, branch, files, message)
    → POST /github/repos/{owner}/{repo}/commits { files, message }
    → POST /github/repos/{owner}/{repo}/push { branch }
    → On success: pipelines-store.update(id, { status: "active" })
      → PUT /pipelines/{id} { status: "active" }
    → Store sets { lastCommit, pushStatus }
  → UI shows success state in publish sidebar
```

**10. Load Node Types (Add Node Sidebar):**
```
User opens Add Node sidebar → pipeline-node-types-store.fetchNodeTypes()
  → If already loaded (cached): return immediately from store
  → GET /node-types
  → API returns all active node type definitions with categories
  → Store sets { nodeTypes, loaded: true }
  → UI renders categories and cards from store
User selects a node type → pipeline-node-types-store.getConfigSchema(nodeType)
  → If cached: return from configSchemas map
  → GET /node-types/{node_type}/config-schema
  → Store caches in configSchemas[nodeType]
  → Config sidebar renders dynamic form from schema
```

---

## User Operation Inventory & API Integration Map

Complete inventory of all user-facing operations across the pipeline workspace, mapped to their required API endpoints. This serves as the integration checklist for implementation.

### Pipeline Dashboard (`/pipelines/dashboard`)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 1 | List pipelines (grid/table) | `/pipelines` | GET | Already integrated. Supports pagination params. |
| 2 | Search/filter pipelines | `/pipelines?search=&status=` | GET | Add server-side `search` and `status` query params |
| 3 | Sort pipelines | `/pipelines?sort=name&order=asc` | GET | Add server-side `sort` and `order` query params |
| 4 | Open pipeline → canvas | `/pipelines/{id}` | GET | Fetch full pipeline with drafts, restore canvas |
| 5 | Delete pipeline | `/pipelines/{id}` | DELETE | Already integrated |
| 6 | Pagination | `/pipelines?page=&pageSize=` | GET | Already supported via backend pagination |

### Pipeline Sidebar (left nav)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 7 | "New Pipeline" button | — | — | Navigation only → leads to creation flow |
| 8 | Navigate to Dashboard | — | — | URL navigation, no API |
| 9 | Navigate to Scheduling | — | — | URL navigation, no API |

### Pipeline Creation Flow (`/pipelines/builder?mode=onboarding`)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 10 | Select template | — | — | UI-only selection, no API |
| 11 | Load available runtimes | `/system-runtimes` | GET | Dynamic runtime options from backend |
| 12 | "Start from Blank" | `/pipelines` | POST | Body: `{ name, pipeline_type, environment, system_runtime_id, drafts: [startNode] }` |
| 13 | "Use Template" | `/pipelines` | POST | Body includes pre-populated template nodes in drafts |

### Workspace TopBar (canvas header)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 14 | Rename pipeline (inline edit) | `/pipelines/{id}` | PUT | Debounced 1s. Body: `{ name }` |
| 15 | Back to Pipelines | `/pipelines/{id}` + `/pipelines/{id}/components/batch` | PUT + POST | Save drafts + sync components before navigating |
| 16 | Schemas button → schema browser | Runtime-specific schema discovery | GET | See Schema Browser section below |
| 17 | Runtime badge (locked, read-only) | — | — | Display only. Resolved from `pipeline.system_runtime_id` |
| 18 | Branch selector (placeholder) | — | — | Future VCS integration, no API now |
| 19 | Dry Run button | `/pipelines/{id}/execute` | POST | Body: `{ dry_run: true }` |
| 20 | Run button | `/pipelines/{id}/execute` | POST | Body: `{ dry_run: false }`. Returns `run_id` for tracking. |
| 21 | Publish button → publish sidebar | `/pipelines/{id}/publish` | POST | Publishes pipeline (status → active) |

### Canvas Operations

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 22 | Add node | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 23 | Delete node | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 24 | Duplicate node | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 25 | Move node (drag) | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 26 | Connect nodes (drag edge) | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 27 | Delete connection | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 28 | Disconnect all from node | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 29 | Select node → config sidebar | — | — | UI state only, no API |
| 30 | Select all nodes | — | — | UI state only, no API |
| 31 | Reset view | — | — | UI state only, no API |
| 32 | Pan/zoom canvas | — | — | UI state only, no API |
| 33 | Auto-save canvas (debounced 2s) | `/pipelines/{id}` | PUT | Body: `{ drafts }` — serialized nodes + connections |

### Tab Bar

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 34 | Add tab (new pipeline) | `/pipelines` | POST | Creates new pipeline via API, opens in new tab |
| 35 | Close tab | `/pipelines/{id}` + `/pipelines/{id}/components/batch` | PUT + POST | Save before closing |
| 36 | Switch tab | `/pipelines/{id}` | GET | Fetch pipeline if not cached locally |
| 37 | Rename tab | `/pipelines/{id}` | PUT | Body: `{ name }` — syncs with pipeline name |
| 38 | Reorder tabs (drag) | — | — | UI preference only, no API |

### Config Sidebar (right panel, node selected)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 39 | Load config schema for node type | `/node-types/{node_type}/config-schema` | GET | Cached after first fetch per node_type |
| 40 | Update node config (form fields) | — | — | Local only. Persisted via drafts on auto-save/exit. |
| 41 | Update node code (code editor) | — | — | Accumulated in components store, batch synced on exit |

### Node Run Drawer (bottom panel)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 42 | Run single node | `/pipelines/{id}/nodes/{node_id}/execute` | POST | Returns `{ status, duration_ms, output_ref }` |
| 43 | View node run result | Response from #42 | — | Columns, rows, execution time from execute response |
| 44 | Close node run drawer | — | — | UI state only, no API |

### Pipeline Runner (bottom panel, after Run/Dry Run)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 45 | View execution progress | `/pipelines/{id}/runs/{run_id}/logs/stream` | GET (SSE) | Server-Sent Events for real-time progress |
| 46 | View execution logs | `/pipelines/{id}/runs/{run_id}/logs` | GET | Persisted log entries (fallback if SSE disconnects) |
| 47 | View execution metrics | `/pipelines/{id}/runs/{run_id}/metrics` | GET | Per-node + aggregate metrics |
| 48 | View data preview (final output) | `/pipelines/{id}/runs/{run_id}/preview` | GET | Last node's output (columns + rows) |
| 49 | View node-level preview | `/pipelines/{id}/runs/{run_id}/nodes/{node_id}/preview` | GET | Specific node's output |
| 50 | Stop/cancel execution | `/pipelines/{id}/runs/{run_id}/cancel` | POST | Cancels running execution |
| 51 | Close runner | — | — | UI state only, no API |
| 52 | Collapse/expand runner | — | — | UI state only, no API |
| 53 | Filter logs (text search) | — | — | Client-side filter on fetched logs |

### Publish Sidebar (right panel)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 54 | View modified files | — | — | Derived from local file-sync diff |
| 55 | Stage/unstage files | — | — | Local state only |
| 56 | Commit (with message) | `/github/repos/{owner}/{repo}/commits` | POST | Creates commit via workspace GitHub integration |
| 57 | Push | `/github/repos/{owner}/{repo}/push` | POST | Pushes to remote via workspace GitHub integration |

### Schema Browser Sidebar

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 58 | Browse databases/schemas/tables | `/snowflake/schemas` | GET | Resolves system or user Snowflake based on `PIPELINE_EXECUTION_MODE` env flag |
| 59 | View table columns | `/snowflake/schemas/{db}/{schema}/{table}` | GET | Returns column definitions (name, type, nullable) |
| 60 | Refresh schema | `/snowflake/schemas` | GET | Re-fetch (no cache header) |

### Add Node Sidebar (left overlay)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 61 | Load node categories + cards | `/node-types` | GET | Returns all active node type definitions grouped by category |
| 62 | Search nodes | — | — | Client-side filter on fetched node types |
| 63 | Drag/click to add node | — | — | Local store only, persisted via drafts |

### Workspace Exit / Navigation Away

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 64 | Save drafts on exit | `/pipelines/{id}` | PUT | Body: `{ drafts }` — triggered on beforeunload + route change |
| 65 | Batch sync components on exit | `/pipelines/{id}/components/batch` | POST | Body: array of all accumulated components |

### Scheduling Page (`/pipelines/scheduling`)

| # | Operation | API Endpoint | Method | Notes |
|---|-----------|-------------|--------|-------|
| 66 | List schedules | `/pipelines?has_schedule=true` | GET | Filter pipelines that have a schedule set |
| 67 | Enable/disable schedule | `/pipelines/{id}` | PUT | Body: `{ schedule: "cron_expr" }` or `{ schedule: null }` |
| 68 | Edit cron expression | `/pipelines/{id}` | PUT | Body: `{ schedule: "new_cron_expr" }` |

---

### Integration Summary

| Category | Total Ops | API-Integrated | No API Needed | New Endpoints Required |
|----------|-----------|---------------|---------------|----------------------|
| Dashboard | 6 | 4 (already) | 0 | 2 (search/sort params) |
| Sidebar | 3 | 0 | 3 | 0 |
| Creation Flow | 4 | 0 | 1 | 3 (runtimes + create) |
| TopBar | 8 | 0 | 2 | 6 (rename, save, execute, publish) |
| Canvas | 12 | 0 | 11 | 1 (auto-save drafts) |
| Tab Bar | 5 | 0 | 1 | 4 (create, save, switch, rename) |
| Config Sidebar | 3 | 0 | 2 | 1 (config schema) |
| Node Run | 3 | 0 | 1 | 2 (execute node, result) |
| Pipeline Runner | 9 | 0 | 3 | 6 (SSE, logs, metrics, preview, cancel) |
| Publish | 4 | 0 | 2 | 2 (publish) |
| Schema Browser | 3 | 0 | 0 | 3 (schema discovery) |
| Add Node | 3 | 0 | 2 | 1 (node types) |
| Exit | 2 | 0 | 0 | 2 (save + batch sync) |
| Scheduling | 3 | 0 | 0 | 3 (list, enable, edit) |
| **TOTAL** | **68** | **4** | **28** | **36 new API integrations** |

### New Backend Endpoints Required (not yet in existing router)

| # | Endpoint | Purpose |
|---|----------|---------|
| 1 | `GET /snowflake/schemas` | Schema discovery — databases, schemas, tables tree (resolves system or user Snowflake based on env flag) |
| 2 | `GET /snowflake/schemas/{db}/{schema}/{table}` | Column-level schema for a specific table |
| 3 | `GET /snowflake/schemas/{db}/{schema}/{table}/preview` | Preview table data (first N rows) |
| 4 | `GET /pipelines` with `search`, `sort`, `order` params | Server-side search and sort |
| 5 | `POST /workspace-services` | Create workspace service config (GitHub/Snowflake) |
| 6 | `GET /workspace-services` | List workspace service configs |
| 7 | `PUT /workspace-services/{id}` | Update workspace service config |
| 8 | `DELETE /workspace-services/{id}` | Delete workspace service config |
| 9 | `POST /workspace-services/{id}/validate` | Test service credentials |
| 10 | `POST /workspace-services/oauth/github/initiate` | Start GitHub OAuth flow |
| 11 | `POST /workspace-services/oauth/github/callback` | Complete GitHub OAuth |
| 12 | `POST /workspace-services/oauth/snowflake/initiate` | Start Snowflake OAuth flow |
| 13 | `POST /workspace-services/oauth/snowflake/callback` | Complete Snowflake OAuth |
| 14 | `GET /github/repos` | List GitHub repositories |
| 15 | `GET /github/repos/{owner}/{repo}/branches` | List branches |
| 16 | `GET /github/repos/{owner}/{repo}/tree/{branch}` | Get file tree |
| 17 | `GET /github/repos/{owner}/{repo}/contents/{path}` | Get file content |
| 18 | `POST /github/repos/{owner}/{repo}/commits` | Create commit |
| 19 | `POST /github/repos/{owner}/{repo}/push` | Push to remote |
| 20 | `POST /snowflake/query` | Execute ad-hoc query for schema browser |

All other endpoints already exist in the backend router (`pipelines.py`) or are defined in this design document.

---

## Workspace Service Integrations (GitHub & Snowflake)

### Overview

After creating a workspace, users must configure their **service integrations** — specifically GitHub (for VCS) and Snowflake (for execution). These are workspace-level configurations, distinct from the data source/destination `connections` table which handles pipeline node connectors.

**Key distinction:**
- `connections` table → data pipeline source/target connectors (MySQL, S3, Kafka, etc.) used by pipeline nodes
- `workspace_service_configs` table (new) → workspace-level service integrations (GitHub, Snowflake) used by the platform itself for VCS and execution

### Execution Mode Flag

An environment-level flag controls how Snowflake execution is resolved:

```
PIPELINE_EXECUTION_MODE = "system" | "user"
```

- **`system`** (default): Pipeline execution uses the admin-configured system Snowflake account (existing `system_runtimes` table). Users don't need their own Snowflake credentials.
- **`user`**: Pipeline execution uses the user's workspace-configured Snowflake account from `workspace_service_configs`. Each workspace must have a valid Snowflake config to run pipelines.

The execution orchestrator resolves the correct Snowflake connection at runtime based on this flag.

### Data Model — `workspace_service_configs` Table

```python
class WorkspaceServiceConfig(Base, BaseModel):
    """Workspace-level service integration configuration.
    
    Stores credentials and settings for platform services (GitHub, Snowflake)
    that the workspace uses for VCS operations and pipeline execution.
    Distinct from the `connections` table which stores data pipeline connectors.
    """
    __tablename__ = "workspace_service_configs"

    service_type: Mapped[str] = mapped_column(Text, nullable=False)  # 'github' | 'snowflake'
    name: Mapped[str] = mapped_column(Text, nullable=False)  # User-friendly label
    auth_method: Mapped[str] = mapped_column(Text, nullable=False)  # 'oauth' | 'manual' | 'pat'
    credentials: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))  # ENCRYPTED
    config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))  # Non-sensitive settings
    status: Mapped[str] = mapped_column(Text, nullable=False, default="active")
    last_validated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    oauth_token_expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint("service_type IN ('github', 'snowflake')", name="ck_wsc_service_type"),
        CheckConstraint("auth_method IN ('oauth', 'manual', 'pat')", name="ck_wsc_auth_method"),
        CheckConstraint("status IN ('active', 'inactive', 'error', 'expired')", name="ck_wsc_status"),
        UniqueConstraint("workspace_id", "service_type", "name", name="uq_wsc_workspace_service_name",
                         postgresql_where=text("deleted_at IS NULL")),
        Index("idx_wsc_workspace_type", "workspace_id", "service_type",
              postgresql_where=text("deleted_at IS NULL")),
    )
```

**Field details:**

| Field | GitHub Example | Snowflake Example |
|-------|---------------|-------------------|
| `service_type` | `"github"` | `"snowflake"` |
| `name` | `"My GitHub"` | `"Production Snowflake"` |
| `auth_method` | `"oauth"` or `"pat"` | `"oauth"` or `"manual"` |
| `credentials` | `{ access_token, refresh_token }` or `{ pat }` | `{ account, user, password }` or `{ access_token, refresh_token }` |
| `config` | `{ default_org, default_repo, default_branch }` | `{ account, warehouse, database, schema, role }` |
| `status` | `"active"` | `"active"` |

### Schemas — `backend/app/schemas/workspace_service_configs.py`

```python
class WorkspaceServiceConfigCreate(SchemaBase):
    service_type: str  # 'github' | 'snowflake'
    name: str
    auth_method: str  # 'oauth' | 'manual' | 'pat'
    credentials: dict[str, Any]  # Encrypted at rest
    config: dict[str, Any] = {}

class WorkspaceServiceConfigUpdate(SchemaBase):
    name: Optional[str] = None
    auth_method: Optional[str] = None
    credentials: Optional[dict[str, Any]] = None
    config: Optional[dict[str, Any]] = None
    status: Optional[str] = None

class WorkspaceServiceConfigResponse(SchemaBase):
    id: uuid.UUID
    workspace_id: uuid.UUID
    service_type: str
    name: str
    auth_method: str
    config: dict[str, Any]  # Non-sensitive settings only
    status: str
    last_validated_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    # NOTE: credentials are NEVER returned in responses
```

### API Endpoints — Workspace Service Configs CRUD

| Method | Path | Description |
|--------|------|-------------|
| POST | `/workspace-services` | Create a service config (GitHub or Snowflake) |
| GET | `/workspace-services` | List all service configs for workspace |
| GET | `/workspace-services/{id}` | Get a service config (credentials excluded) |
| PUT | `/workspace-services/{id}` | Update a service config |
| DELETE | `/workspace-services/{id}` | Soft-delete a service config |
| POST | `/workspace-services/{id}/validate` | Test the connection/credentials |
| POST | `/workspace-services/oauth/github/initiate` | Start GitHub OAuth flow (returns redirect URL) |
| POST | `/workspace-services/oauth/github/callback` | Complete GitHub OAuth (exchange code for tokens) |
| POST | `/workspace-services/oauth/snowflake/initiate` | Start Snowflake OAuth flow |
| POST | `/workspace-services/oauth/snowflake/callback` | Complete Snowflake OAuth |

### API Endpoints — GitHub Operations

These endpoints proxy GitHub API calls using the workspace's configured GitHub credentials:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/github/repos` | List repositories for the configured org/user |
| GET | `/github/repos/{owner}/{repo}/branches` | List branches |
| GET | `/github/repos/{owner}/{repo}/tree/{branch}` | Get file tree for a branch |
| GET | `/github/repos/{owner}/{repo}/contents/{path}` | Get file content |
| POST | `/github/repos/{owner}/{repo}/commits` | Create a commit (with file changes) |
| POST | `/github/repos/{owner}/{repo}/push` | Push commits to remote |
| GET | `/github/repos/{owner}/{repo}/commits` | List commit history |
| POST | `/github/repos/{owner}/{repo}/pull-requests` | Create a pull request |
| GET | `/github/repos/{owner}/{repo}/pull-requests` | List pull requests |

### API Endpoints — Snowflake Schema Discovery

These endpoints use the resolved Snowflake connection (system or user, based on `PIPELINE_EXECUTION_MODE`):

| Method | Path | Description |
|--------|------|-------------|
| GET | `/snowflake/schemas` | List databases → schemas → tables tree |
| GET | `/snowflake/schemas/{database}/{schema}/{table}` | Get column definitions for a table |
| GET | `/snowflake/schemas/{database}/{schema}/{table}/preview` | Preview table data (first N rows) |
| POST | `/snowflake/query` | Execute an ad-hoc query (for schema browser) |

### Execution Resolution Logic

```python
# In execution orchestrator
def resolve_snowflake_connection(db: Session, workspace_id: UUID) -> SnowflakeConfig:
    mode = settings.PIPELINE_EXECUTION_MODE  # "system" or "user"
    
    if mode == "system":
        # Use admin-configured system runtime (existing behavior)
        runtime = db.query(SystemRuntime).filter(
            SystemRuntime.workspace_id == workspace_id,
            SystemRuntime.runtime_type == "snowflake",
            SystemRuntime.status == "active",
        ).first()
        if not runtime:
            raise HTTPException(404, "No active system Snowflake runtime configured")
        return SnowflakeConfig.from_system_runtime(runtime)
    
    elif mode == "user":
        # Use workspace's own Snowflake service config
        config = db.query(WorkspaceServiceConfig).filter(
            WorkspaceServiceConfig.workspace_id == workspace_id,
            WorkspaceServiceConfig.service_type == "snowflake",
            WorkspaceServiceConfig.status == "active",
        ).first()
        if not config:
            raise HTTPException(422, "No Snowflake account configured for this workspace. Configure in Settings → Integrations.")
        return SnowflakeConfig.from_workspace_service(config)
```

### GitHub Resolution Logic

```python
def resolve_github_connection(db: Session, workspace_id: UUID) -> GitHubClient:
    config = db.query(WorkspaceServiceConfig).filter(
        WorkspaceServiceConfig.workspace_id == workspace_id,
        WorkspaceServiceConfig.service_type == "github",
        WorkspaceServiceConfig.status == "active",
    ).first()
    if not config:
        raise HTTPException(422, "No GitHub account configured for this workspace. Configure in Settings → Integrations.")
    return GitHubClient(credentials=decrypt(config.credentials), config=config.config)
```

### Frontend — Workspace Settings Integration Page

A new settings page at `/admin/integrations` (or `/settings/integrations`) where users:

1. **Configure GitHub**: Click "Connect GitHub" → OAuth flow or enter PAT manually
2. **Configure Snowflake**: Click "Connect Snowflake" → OAuth flow or enter account/user/password manually
3. **View status**: See connection status, last validated time, expiry for OAuth tokens
4. **Test connection**: Validate credentials work
5. **Delete/reconfigure**: Remove and re-add integrations

### Security Considerations

- `credentials` field is encrypted at rest (same encryption service used for `connections.auth_config`)
- OAuth tokens are refreshed automatically when expired (background job or on-demand)
- Credentials are NEVER returned in API responses — only `config` (non-sensitive) is exposed
- PAT tokens are stored hashed or encrypted, never in plaintext
- The `PIPELINE_EXECUTION_MODE` flag is set by platform admin, not by workspace users

---

## Components

### Backend Components

#### 1. PipelineProject Model (`backend/app/models/pipeline_projects.py`)

```python
class PipelineProject(Base, BaseModel):
    __tablename__ = "pipeline_projects"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    environment: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="draft")
    owner_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=False
    )
    default_runtime_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("system_runtimes.id", ondelete="SET NULL"), nullable=True
    )
    tags: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    settings: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    __table_args__ = (
        UniqueConstraint("workspace_id", "slug", name="uq_pipeline_projects_slug",
                         postgresql_where=text("deleted_at IS NULL")),
        CheckConstraint("environment IN ('DEV', 'STAGING', 'PROD')", name="ck_pipeline_projects_env"),
        CheckConstraint("status IN ('active', 'draft', 'archived')", name="ck_pipeline_projects_status"),
        Index("idx_pipeline_projects_workspace", "workspace_id",
              postgresql_where=text("deleted_at IS NULL")),
    )
```

#### 2. Pipeline Model Changes (`backend/app/models/pipelines.py`)

- Remove `project_id` FK column
- Add `pipeline_project_id` (nullable FK to `pipeline_projects.id`, ondelete SET NULL)
- Add `pipeline_type` (TEXT NOT NULL, CHECK IN ('orchestration', 'transformation'))
- Add `system_runtime_id` (nullable FK to `system_runtimes.id`, ondelete SET NULL) — the runtime selected at creation time, locked for the pipeline's lifetime
- Update `__table_args__` to replace `idx_pipelines_project` with `idx_pipelines_pipeline_project`

```python
# Removed:
# project_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(...)

# Added:
pipeline_project_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
    UUID(as_uuid=True), ForeignKey("pipeline_projects.id", ondelete="SET NULL"), nullable=True
)
pipeline_type: Mapped[str] = mapped_column(Text, nullable=False)
system_runtime_id: Mapped[Optional[uuid_mod.UUID]] = mapped_column(
    UUID(as_uuid=True), ForeignKey("system_runtimes.id", ondelete="SET NULL"), nullable=True
)

# Updated table_args:
CheckConstraint("pipeline_type IN ('orchestration', 'transformation')", name="ck_pipelines_pipeline_type"),
Index("idx_pipelines_runtime", "workspace_id", "system_runtime_id", postgresql_where=text("deleted_at IS NULL")),
```

#### 3. NodeTypeDefinition Model (`backend/app/models/node_type_definitions.py`)

```python
class NodeTypeDefinition(Base):
    """System-level node type definition. No workspace scoping.
    
    Each record represents a specific node card variant (e.g., "source-table:mysql",
    "ddl:create-table"). The base_type maps to the frontend NodeType union.
    """
    __tablename__ = "node_type_definitions"

    id: Mapped[uuid_mod.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_uuid_v7()"))
    node_type: Mapped[str] = mapped_column(Text, unique=True, nullable=False)  # e.g. "source-table:mysql"
    base_type: Mapped[str] = mapped_column(Text, nullable=False)  # e.g. "source-table", "ddl", "logic"
    label: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    icon: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(Text, nullable=False)  # e.g. "source-target", "transform", "logic"
    default_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    supported_pipeline_types: Mapped[list] = mapped_column(ARRAY(Text), nullable=False, server_default=text("'{}'::text[]"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    __table_args__ = (
        Index("idx_node_type_defs_category", "category", postgresql_where=text("is_active = true")),
        Index("idx_node_type_defs_base_type", "base_type"),
    )
```

#### 4. NodeConfigSchema Model (`backend/app/models/node_config_schemas.py`)

```python
class NodeConfigSchema(Base):
    """System-level config schema for a node type. No workspace scoping."""
    __tablename__ = "node_config_schemas"

    id: Mapped[uuid_mod.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_uuid_v7()"))
    node_type: Mapped[str] = mapped_column(Text, ForeignKey("node_type_definitions.node_type", ondelete="CASCADE"), unique=True, nullable=False)
    fields: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
```

#### 5. PipelineProject Schemas (`backend/app/schemas/pipeline_projects.py`)

```python
class PipelineProjectCreate(SchemaBase):
    name: str
    slug: str
    description: Optional[str] = None
    environment: str
    status: str = "draft"
    default_runtime_id: Optional[uuid.UUID] = None
    tags: list[str] = []
    settings: dict[str, Any] = {}

class PipelineProjectUpdate(SchemaBase):
    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    environment: Optional[str] = None
    status: Optional[str] = None
    default_runtime_id: Optional[uuid.UUID] = None
    tags: Optional[list[str]] = None
    settings: Optional[dict[str, Any]] = None

class PipelineProjectResponse(SchemaBase):
    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    slug: str
    description: Optional[str] = None
    environment: str
    status: str
    owner_id: uuid.UUID
    default_runtime_id: Optional[uuid.UUID] = None
    tags: list[str]
    settings: dict[str, Any]
    created_at: datetime
    updated_at: datetime
    created_by: Optional[uuid.UUID] = None
    updated_by: Optional[uuid.UUID] = None
```

#### 6. Updated Pipeline Schemas (`backend/app/schemas/pipelines.py`)

```python
class PipelineCreate(SchemaBase):
    # Removed: project_id, owner_id
    # Added: pipeline_project_id, pipeline_type, system_runtime_id
    pipeline_project_id: Optional[uuid.UUID] = None
    name: str
    description: Optional[str] = None
    status: str = "draft"
    environment: str
    pipeline_type: str  # Required: 'orchestration' | 'transformation'
    system_runtime_id: Optional[uuid.UUID] = None  # FK to system_runtimes.id — locked after creation
    schedule: Optional[str] = None
    success_rate: Optional[Decimal] = None
    avg_duration_ms: Optional[int] = None
    drafts: list[PipelineDraft] = []

class PipelineResponse(SchemaBase):
    # Added: pipeline_project_id, pipeline_type, system_runtime_id
    # Removed: project_id
    id: uuid.UUID
    workspace_id: uuid.UUID
    pipeline_project_id: Optional[uuid.UUID] = None
    pipeline_type: str
    system_runtime_id: Optional[uuid.UUID] = None
    name: str
    # ... rest unchanged
```

#### 7. Pipeline Projects Router (`backend/app/routers/pipeline_projects.py`)

Standard CRUD router using `GenericCRUDService(PipelineProject)` with workspace scoping via `WorkspaceContext`. The `create` endpoint injects `owner_id` from `ctx.user.user_id`.

#### 8. Node Types Router (`backend/app/routers/node_types.py`)

```python
@router.get("", response_model=list[NodeTypeDefinitionResponse])
async def list_node_types(
    category: str | None = Query(None, description="Filter by category"),
    base_type: str | None = Query(None, description="Filter by base node type"),
    pipeline_type: str | None = Query(None, description="Filter by supported pipeline type"),
    db: Session = Depends(get_db),
):
    """List all active node type definitions (system-level, no workspace scoping).
    Supports filtering by category, base_type, and supported pipeline_type."""
    query = db.query(NodeTypeDefinition).filter(NodeTypeDefinition.is_active == True)
    if category:
        query = query.filter(NodeTypeDefinition.category == category)
    if base_type:
        query = query.filter(NodeTypeDefinition.base_type == base_type)
    if pipeline_type:
        query = query.filter(NodeTypeDefinition.supported_pipeline_types.any(pipeline_type))
    return query.order_by(NodeTypeDefinition.category, NodeTypeDefinition.sort_order).all()

@router.get("/categories", response_model=list[str])
async def list_node_categories(db: Session = Depends(get_db)):
    """List all distinct categories that have active node types."""
    rows = db.query(NodeTypeDefinition.category).filter(
        NodeTypeDefinition.is_active == True
    ).distinct().all()
    return [r[0] for r in rows]

@router.get("/{node_type}/config-schema", response_model=NodeConfigSchemaResponse)
async def get_node_config_schema(node_type: str, db: Session = Depends(get_db)):
    """Get config schema for a specific node type."""
    schema = db.query(NodeConfigSchema).filter(NodeConfigSchema.node_type == node_type).first()
    if not schema:
        raise HTTPException(status_code=404, detail="Config schema not found")
    return schema
```

#### 9. Batch Component Sync Endpoint

Added to the existing pipelines router:

```python
@router.post("/{id}/components/batch", status_code=200)
async def batch_sync_components(
    id: str,
    body: list[PipelineComponentBatchItem],
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Replace all components for a pipeline with the provided set."""
    pipeline_id = UUID(id)
    # Verify pipeline exists and belongs to workspace
    service.get(db, pipeline_id, ctx.workspace_id)
    # Delete existing components
    db.query(PipelineComponent).filter(
        PipelineComponent.pipeline_id == pipeline_id,
        PipelineComponent.workspace_id == ctx.workspace_id,
    ).delete()
    # Insert new set
    for item in body:
        component = PipelineComponent(
            workspace_id=ctx.workspace_id,
            pipeline_id=pipeline_id,
            node_id=item.node_id,
            code=item.code,
            language=item.language,
            config=item.config,
            node_timeout_ms=item.node_timeout_ms,
            created_by=ctx.user.user_id,
            updated_by=ctx.user.user_id,
        )
        db.add(component)
    db.commit()
    return {"synced": len(body)}
```

#### 10. Single-Node Execution Endpoint

```python
@router.post("/{id}/nodes/{node_id}/execute")
async def execute_single_node(
    id: str,
    node_id: str,
    body: ExecutionOptions = ExecutionOptions(),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Execute a single node in isolation."""
    pipeline = service.get(db, UUID(id), ctx.workspace_id)
    # Verify node exists in drafts
    drafts = pipeline.drafts or []
    node_exists = any(
        node.get("id") == node_id
        for draft in drafts
        for node in draft.get("nodes", [])
    )
    if not node_exists:
        raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found in pipeline drafts")
    # Execute single node via orchestrator
    orchestrator = _build_execution_orchestrator()
    return await orchestrator.execute_single_node(
        db=db, pipeline_id=UUID(id), node_id=node_id,
        workspace_id=ctx.workspace_id, actor_id=ctx.user.user_id, options=options,
    )
```

#### 11. Pipeline Create Endpoint Update

The `create_pipeline` endpoint injects `owner_id` from context:

```python
@router.post("", response_model=PipelineResponse, status_code=201)
async def create_pipeline(
    body: PipelineCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    data["owner_id"] = ctx.user.user_id  # Server-injected
    return service.create(db, ctx.workspace_id, ctx.user.user_id, data)
```

---

### Frontend Components

#### 12. Pipeline Interface (`frontend/lib/pipeline-workspace/types.ts`)

```typescript
export interface Pipeline {
  id: string;
  name: string;
  description?: string;
  status: "draft" | "active" | "paused" | "failed";
  environment: "DEV" | "STAGING" | "PROD";
  pipelineType: "orchestration" | "transformation";
  pipelineProjectId?: string;
  systemRuntimeId?: string;  // FK to system_runtimes — locked after creation
  schedule?: string;
  ownerId: string;
  successRate?: number;
  avgDurationMs?: number;
  drafts: PipelineDraft[];
  createdAt: string;
  updatedAt: string;
}

export type PipelineListItem = Pick<Pipeline,
  "id" | "name" | "status" | "environment" | "pipelineType" | "pipelineProjectId" | "systemRuntimeId"
> & {
  lastUpdated: string;
  nodeCount: number;
  connectionCount: number;
};
```

#### 13. Extended Zod Schema (`frontend/lib/schemas/pipeline.ts`)

```typescript
import { z } from "zod";

export const pipelineSchema = z.object({
  name: z.string().min(1, "Name is required").max(200, "Max 200 characters"),
  description: z.string().max(1000, "Max 1000 characters").optional(),
  environment: z.enum(["DEV", "STAGING", "PROD"]),
  pipelineType: z.enum(["orchestration", "transformation"]),
  pipelineProjectId: z.string().uuid().optional(),
  systemRuntimeId: z.string().uuid().optional(),  // Selected runtime — locked after creation
});

export type PipelineInput = z.infer<typeof pipelineSchema>;
```

#### 14. Pipeline Components Store (`frontend/stores/pipeline-components-store.ts`)

```typescript
interface PipelineComponentsState {
  components: Record<string, ComponentData>; // keyed by node_id
  dirty: boolean;
}

interface PipelineComponentsActions {
  setComponent: (nodeId: string, data: ComponentData) => void;
  removeComponent: (nodeId: string) => void;
  syncToBackend: (pipelineId: string) => Promise<void>;
  loadFromBackend: (pipelineId: string) => Promise<void>;
  reset: () => void;
}
```

The `syncToBackend` action serializes all accumulated components and calls `POST /pipelines/{id}/components/batch`.

#### 15. Pipeline Execution Store (`frontend/stores/pipeline-execution-store.ts`)

```typescript
interface PipelineExecutionState {
  currentExecution: PipelineExecution | null;
  loading: boolean;
  error: string | null;
}

interface PipelineExecutionActions {
  executePipeline: (id: string, options?: ExecutionOptions) => Promise<void>;
  cancelRun: (id: string, runId: string) => Promise<void>;
  retryRun: (id: string, runId: string) => Promise<void>;
  executeNode: (pipelineId: string, nodeId: string, options?: ExecutionOptions) => Promise<void>;
}
```

#### 16. Pipeline Projects Store (`frontend/stores/pipeline-projects-store.ts`)

Standard CRUD store following the `BaseStoreState<PipelineProject>` pattern, calling `/pipeline-projects` endpoints.

#### 17. Pipeline Node Types Store (`frontend/stores/pipeline-node-types-store.ts`)

```typescript
interface PipelineNodeTypesState {
  nodeTypes: NodeTypeDefinition[];
  configSchemas: Record<string, NodeConfigSchema>; // keyed by node_type
  loaded: boolean;
  loading: boolean;
}

interface PipelineNodeTypesActions {
  fetchNodeTypes: () => Promise<void>;
  getConfigSchema: (nodeType: string) => Promise<NodeConfigSchema | null>;
}
```

Caches node types after first fetch. Config schemas are fetched on-demand and cached.

#### 18. Updated `mapBackendToFrontend()` in pipelines-store

```typescript
function mapBackendToFrontend(raw: Record<string, unknown>): Pipeline {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    description: String(raw.description ?? ""),
    status: (raw.status as Pipeline["status"]) ?? "draft",
    environment: (raw.environment as Pipeline["environment"]) ?? "DEV",
    pipelineType: (raw.pipeline_type as Pipeline["pipelineType"]) ?? "orchestration",
    pipelineProjectId: raw.pipeline_project_id ? String(raw.pipeline_project_id) : undefined,
    systemRuntimeId: raw.system_runtime_id ? String(raw.system_runtime_id) : undefined,
    schedule: raw.schedule ? String(raw.schedule) : undefined,
    ownerId: String(raw.owner_id ?? ""),
    successRate: Number(raw.success_rate ?? 0),
    avgDurationMs: raw.avg_duration_ms ? Number(raw.avg_duration_ms) : undefined,
    drafts: (raw.drafts as PipelineDraft[]) ?? [],
    createdAt: String(raw.created_at ?? new Date().toISOString()),
    updatedAt: String(raw.updated_at ?? new Date().toISOString()),
  };
}
```

#### 19. Draft Persistence on Exit

The pipeline builder adds a `beforeunload` listener and a route-change handler:

```typescript
// In pipeline workspace component or hook
useEffect(() => {
  const handleExit = async () => {
    const { syncToBackend } = usePipelineComponentsStore.getState();
    const { saveDrafts } = usePipelinesStore.getState();
    const { nodes, connections } = useWorkspaceStore.getState();
    const pipelineId = currentPipelineId;
    if (pipelineId) {
      await syncToBackend(pipelineId);
      await saveDrafts(pipelineId, serializeCanvasToDrafts(nodes, connections));
    }
  };
  window.addEventListener("beforeunload", handleExit);
  return () => window.removeEventListener("beforeunload", handleExit);
}, [currentPipelineId]);
```

---

### Dynamic Runtime Selection & Locked Runtime Display

#### 33. System Runtimes Store (`frontend/stores/system-runtimes-store.ts`)

Fetches available runtimes from the backend so the creation flow renders dynamic options:

```typescript
interface SystemRuntime {
  id: string;
  name: string;
  runtimeType: "snowflake" | "databricks" | "dataagentx";
  status: "active" | "inactive" | "error";
}

interface SystemRuntimesState {
  runtimes: SystemRuntime[];
  loading: boolean;
  loaded: boolean;
}

interface SystemRuntimesActions {
  fetchRuntimes: () => Promise<void>;
  getActiveRuntimes: () => SystemRuntime[];
}
```

The store calls `GET /system-runtimes` (existing endpoint) and caches the result. Only `status === "active"` runtimes are shown in the creation flow.

#### 34. Dynamic Runtime Options in Pipeline Creation Flow

The `PipelineOnboarding` / creation dialog fetches runtimes on mount:

```typescript
// In PipelineOnboarding component
const { runtimes, fetchRuntimes, loading } = useSystemRuntimesStore();

useEffect(() => { fetchRuntimes(); }, []);

// Render runtime cards dynamically from backend data
const activeRuntimes = runtimes.filter((r) => r.status === "active");
```

Each runtime card shows the runtime name, type icon, and status. The user selects one, and its `id` is passed as `system_runtime_id` when creating the pipeline.

If no runtimes are configured for the workspace, the creation flow shows an empty state directing the user to configure a runtime in Admin → System Runtimes.

#### 35. Locked Runtime Display in Workspace TopBar

Once a pipeline is created with a `system_runtime_id`, the runtime is **locked** — it cannot be changed. The workspace top bar displays the runtime as a read-only badge:

```typescript
// In WorkspaceTopBar component
const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);
const pipeline = usePipelinesStore((s) => s.data.find((p) => p.id === currentPipelineId));
const runtimes = useSystemRuntimesStore((s) => s.runtimes);
const runtime = runtimes.find((r) => r.id === pipeline?.systemRuntimeId);

// Render locked runtime badge (non-interactive)
{runtime && (
  <div className="flex items-center gap-1.5 px-2 py-1 bg-surface-container rounded text-xs font-label text-on-surface-variant">
    <Icon name={runtimeIconMap[runtime.runtimeType]} size={14} />
    <span>{runtime.name}</span>
    <Icon name="lock" size={12} className="text-on-surface-variant/60" />
  </div>
)}
```

The lock icon indicates the runtime cannot be changed after creation. This ensures execution always targets the correct runtime provider.

#### 36. Runtime on Pipeline Interface

```typescript
export interface Pipeline {
  id: string;
  name: string;
  description?: string;
  status: "draft" | "active" | "paused" | "failed";
  environment: "DEV" | "STAGING" | "PROD";
  pipelineType: "orchestration" | "transformation";
  pipelineProjectId?: string;
  systemRuntimeId?: string;  // FK to system_runtimes — locked after creation
  schedule?: string;
  ownerId: string;
  successRate?: number;
  avgDurationMs?: number;
  drafts: PipelineDraft[];
  createdAt: string;
  updatedAt: string;
}
```

#### 37. Runtime Inheritance from PipelineProject

When creating a pipeline under a PipelineProject that has `default_runtime_id` set, the creation form pre-selects that runtime (but the user can override it). The flow:

1. User selects a PipelineProject in the creation form
2. If the project has `default_runtime_id`, auto-select that runtime
3. User can still pick a different runtime
4. The final `system_runtime_id` sent to `POST /pipelines` is whatever the user confirmed

---

### Full API Integration (End-to-End)

All pipeline operations — listing, creating, opening, deleting, updating, executing — are now fully API-integrated. No mock data or local-only state for pipeline CRUD. The frontend stores act as a cache layer over the backend API.

#### 20. Pipeline Listing — API-Driven (`frontend/stores/pipeline-listing-store.ts`)

The listing store fetches pipelines exclusively from the backend. The `getAllPipelines()` method no longer merges local-only builder pipelines — all pipelines exist in the backend.

```typescript
interface PipelineListingState {
  pipelines: Pipeline[];
  loading: boolean;
  error: string | null;
  fetchPipelines: (params?: Record<string, unknown>) => Promise<void>;
  removePipeline: (id: string) => Promise<void>;
}
```

Flow:
1. Dashboard page mounts → calls `fetchPipelines()` → hits `GET /pipelines`
2. Store maps backend response via `mapBackendToFrontend()` and caches in `pipelines[]`
3. Delete calls `DELETE /pipelines/{id}` then removes from local cache
4. No local-only pipelines — `createPipeline` always hits `POST /pipelines` first

#### 21. Pipeline Creation — API-First (`frontend/stores/pipeline-builder-store.ts`)

The `createPipeline` action now calls the backend before updating local state:

```typescript
createPipeline: async (data: CreatePipelineFormData) => {
  set({ loading: true });
  try {
    // Call backend to create the pipeline
    const res = await apiClient.post<unknown>("/pipelines", {
      name: data.name,
      pipeline_type: data.pipelineType ?? "orchestration",
      environment: data.environment ?? "DEV",
      pipeline_project_id: data.pipelineProjectId ?? null,
      system_runtime_id: data.systemRuntimeId ?? null,  // Locked after creation
      description: data.description ?? "",
      status: "draft",
      drafts: [{ nodes: [defaultStartNode], connections: [], status: "draft" }],
    });
    if (!res.success) throw new Error(res.message);
    const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
    // Update local state with the backend-assigned ID
    set((s) => ({ pipelines: [...s.pipelines, pipeline], loading: false }));
    return pipeline.id;
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
    throw e;
  }
};
```

#### 22. Pipeline Open — Fetch from Backend

When opening a pipeline (from dashboard or URL), the builder fetches the full pipeline including drafts:

```typescript
openPipeline: async (id: string) => {
  set({ loading: true });
  try {
    const res = await apiClient.get<unknown>(`/pipelines/${id}`);
    if (!res.success) throw new Error("Pipeline not found");
    const pipeline = mapBackendToFrontend(res.data as Record<string, unknown>);
    // Restore canvas state from drafts
    const activeDraft = pipeline.drafts[pipeline.drafts.length - 1];
    if (activeDraft) {
      useWorkspaceStore.getState().restoreFromDraft(activeDraft);
    }
    // Load components from backend
    await usePipelineComponentsStore.getState().loadFromBackend(id);
    set({ currentPipelineId: id, loading: false });
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
};
```

#### 23. Pipeline Delete — API-Driven

Delete always hits the backend first, then updates local state:

```typescript
deletePipeline: async (id: string) => {
  await apiClient.delete(`/pipelines/${id}`);
  set((s) => ({
    pipelines: s.pipelines.filter((p) => p.id !== id),
    currentPipelineId: s.currentPipelineId === id ? null : s.currentPipelineId,
    pipelineCanvasMap: Object.fromEntries(
      Object.entries(s.pipelineCanvasMap).filter(([k]) => k !== id)
    ),
  }));
};
```

#### 24. Pipeline Update — Auto-Save to Backend

Canvas changes are debounced and persisted to the backend:

```typescript
// Debounced auto-save (2s after last change)
autoSave: async (pipelineId: string) => {
  const { nodes, connections } = useWorkspaceStore.getState();
  const drafts = serializeCanvasToDrafts(nodes, connections);
  await apiClient.put(`/pipelines/${pipelineId}`, { drafts });
};
```

#### 25. Pipeline Execution — API-Integrated

All execution actions call the backend:

```typescript
executePipeline: async (id, options) => {
  const res = await apiClient.post(`/pipelines/${id}/execute`, options ?? {});
  // Handle SSE stream for live logs...
};

executeNode: async (pipelineId, nodeId, options) => {
  const res = await apiClient.post(`/pipelines/${pipelineId}/nodes/${nodeId}/execute`, options ?? {});
  // Return execution result with status, duration, output reference
};

cancelRun: async (id, runId) => {
  await apiClient.post(`/pipelines/${id}/runs/${runId}/cancel`);
};

retryRun: async (id, runId) => {
  await apiClient.post(`/pipelines/${id}/runs/${runId}/retry`);
};
```

---

### URL-Based Routing & Deep Linking

All pipeline views support URL-driven state so that page refresh, browser back/forward, and shared links restore the exact view.

#### 26. Route Structure

```
/pipelines/dashboard                          → Pipeline list (grid/table view)
/pipelines/dashboard?search=etl&status=active → Filtered list (existing useUrlState)
/pipelines/builder?mode=onboarding            → New pipeline creation flow
/pipelines/builder?mode=canvas&id={pipelineId}  → Pipeline workspace for specific pipeline
/pipelines/builder?mode=canvas&id={pipelineId}&node={nodeId}  → Workspace with node selected
/pipelines/builder?mode=canvas&id={pipelineId}&tab=config     → Workspace with config sidebar open
/pipelines/builder?mode=canvas&id={pipelineId}&tab=inspector&node={nodeId} → Inspector open
/pipelines/builder?mode=canvas&id={pipelineId}&view=file-tree → File tree view
/pipelines/scheduling                         → Scheduling page
```

#### 27. URL State Schema for Builder (`frontend/app/(authenticated)/pipelines/builder/page.tsx`)

```typescript
const builderUrlSchema = z.object({
  mode: z.enum(["onboarding", "canvas"]).default("onboarding"),
  id: z.string().uuid().optional(),        // pipeline ID
  node: z.string().optional(),             // selected node ID
  tab: z.enum(["config", "inspector", "add-node", "sidebar"]).optional(),
  view: z.enum(["canvas", "file-tree"]).default("canvas"),
  sidebarTab: z.string().optional(),       // which sidebar tab is active
});
```

#### 28. URL Sync Hook (`frontend/hooks/use-pipeline-url-sync.ts`)

A custom hook that bidirectionally syncs workspace state with URL params:

```typescript
export function usePipelineUrlSync() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentPipelineId = usePipelineBuilderStore((s) => s.currentPipelineId);

  // On mount: parse URL and restore state
  useEffect(() => {
    const id = searchParams.get("id");
    const nodeId = searchParams.get("node");
    const tab = searchParams.get("tab");
    const view = searchParams.get("view");

    if (id && id !== currentPipelineId) {
      // Fetch and open pipeline from backend
      usePipelineBuilderStore.getState().openPipeline(id);
    }

    if (nodeId) {
      // Select the node after pipeline loads
      useWorkspaceStore.getState().selectNode(nodeId);
    }

    if (view === "file-tree") {
      useWorkspaceStore.getState().setViewMode("file-tree");
    }

    if (tab === "inspector" && nodeId) {
      useWorkspaceStore.getState().toggleInspector(nodeId);
    }
  }, []);

  // On state change: update URL
  useEffect(() => {
    const params = new URLSearchParams();
    params.set("mode", "canvas");
    if (currentPipelineId) params.set("id", currentPipelineId);

    const { selectedNodeIds, viewMode, inspectorOpen, inspectorNodeId, configSidebarOpen } =
      useWorkspaceStore.getState();

    const selectedNode = [...selectedNodeIds][0];
    if (selectedNode) params.set("node", selectedNode);
    if (viewMode === "file-tree") params.set("view", "file-tree");
    if (inspectorOpen && inspectorNodeId) {
      params.set("tab", "inspector");
      params.set("node", inspectorNodeId);
    } else if (configSidebarOpen && selectedNode) {
      params.set("tab", "config");
    }

    router.replace(`/pipelines/builder?${params.toString()}`, { scroll: false });
  }, [currentPipelineId]);

  // Subscribe to workspace store changes for URL updates (debounced)
  useEffect(() => {
    let timeout: NodeJS.Timeout;
    const unsubscribe = useWorkspaceStore.subscribe((state) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        const params = new URLSearchParams();
        params.set("mode", "canvas");
        if (currentPipelineId) params.set("id", currentPipelineId);

        const selectedNode = [...state.selectedNodeIds][0];
        if (selectedNode) params.set("node", selectedNode);
        if (state.viewMode === "file-tree") params.set("view", "file-tree");
        if (state.inspectorOpen && state.inspectorNodeId) {
          params.set("tab", "inspector");
          params.set("node", state.inspectorNodeId);
        } else if (state.configSidebarOpen && selectedNode) {
          params.set("tab", "config");
        }

        router.replace(`/pipelines/builder?${params.toString()}`, { scroll: false });
      }, 300);
    });
    return () => { unsubscribe(); clearTimeout(timeout); };
  }, [currentPipelineId, router]);
}
```

#### 29. Pipeline Sidebar — API-Integrated Navigation

The pipeline sidebar lists pipelines from the backend and navigates via URL:

```typescript
// In PipelineSidebar component
const { pipelines, fetchPipelines } = usePipelineListingStore();

useEffect(() => { fetchPipelines(); }, []);

const handleOpenPipeline = (id: string) => {
  router.push(`/pipelines/builder?mode=canvas&id=${id}`);
};

const handleNewPipeline = () => {
  router.push("/pipelines/builder?mode=onboarding");
};
```

The sidebar shows a mini-list of recent pipelines with status indicators, all fetched from the API.

#### 30. Page Refresh Behavior

On page refresh at any pipeline URL:

1. **Dashboard** (`/pipelines/dashboard?search=etl&status=active`): `useUrlState` parses params → applies filters → `fetchPipelines()` loads from backend
2. **Builder with pipeline** (`/pipelines/builder?mode=canvas&id=abc-123`): `usePipelineUrlSync` detects `id` param → calls `openPipeline("abc-123")` → fetches pipeline + components from backend → restores canvas from drafts → selects node if `node` param present
3. **Builder onboarding** (`/pipelines/builder?mode=onboarding`): Shows creation flow directly
4. **Builder with node selected** (`/pipelines/builder?mode=canvas&id=abc-123&node=node-5&tab=config`): After pipeline loads, selects node-5 and opens config sidebar

#### 31. Workspace Store — `restoreFromDraft` Action

New action to hydrate canvas state from a backend-fetched draft:

```typescript
restoreFromDraft: (draft: PipelineDraft) => {
  set({
    nodes: draft.nodes.map((n) => ({ ...n, selected: false })),
    connections: draft.connections,
    isDraft: false,
    pipelineName: draft.name ?? get().pipelineName,
  });
};
```

#### 32. Pipeline Builder Store — Tab Persistence via URL

Tabs are derived from the pipeline ID in the URL. When switching tabs, the URL updates:

```typescript
switchTab: (tabId: string) => {
  const tab = get().tabs.find((t) => t.id === tabId);
  if (tab?.pipelineId) {
    // URL-driven navigation
    router.replace(`/pipelines/builder?mode=canvas&id=${tab.pipelineId}`);
  }
};
```

---

## Interfaces

### API Endpoints (New)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/pipeline-projects` | Create pipeline project |
| GET | `/pipeline-projects` | List pipeline projects (workspace-scoped) |
| GET | `/pipeline-projects/{id}` | Get pipeline project |
| PUT | `/pipeline-projects/{id}` | Update pipeline project |
| DELETE | `/pipeline-projects/{id}` | Soft-delete pipeline project |
| GET | `/node-types` | List active node type definitions (filterable by category, base_type, pipeline_type) |
| GET | `/node-types/categories` | List distinct node categories |
| GET | `/node-types/{node_type}/config-schema` | Get config schema for node type |
| POST | `/pipelines/{id}/components/batch` | Batch replace components |
| POST | `/pipelines/{id}/nodes/{node_id}/execute` | Execute single node |

### API Endpoints (Modified)

| Method | Path | Change |
|--------|------|--------|
| POST | `/pipelines` | Schema now requires `pipeline_type`, accepts `pipeline_project_id`, no longer accepts `owner_id` or `project_id` |
| PUT | `/pipelines/{id}` | Schema accepts `pipeline_project_id` and `pipeline_type` |
| GET | `/pipelines/{id}` | Response includes `pipeline_project_id` and `pipeline_type` |

---

## Data Models

### New Tables

```
pipeline_projects
├── id (UUID v7 PK)
├── workspace_id (FK workspaces.id)
├── name (TEXT NOT NULL)
├── slug (TEXT NOT NULL)
├── description (TEXT)
├── environment (TEXT NOT NULL, CHECK IN DEV/STAGING/PROD)
├── status (TEXT NOT NULL, CHECK IN active/draft/archived)
├── owner_id (FK users.id)
├── default_runtime_id (UUID, FK system_runtimes.id, nullable, SET NULL)
├── tags (JSONB, default [])
├── settings (JSONB, default {})
├── created_at, updated_at, created_by, updated_by, deleted_at
└── UNIQUE(workspace_id, slug) WHERE deleted_at IS NULL

node_type_definitions (system-level, no workspace_id)
├── id (UUID v7 PK)
├── node_type (TEXT UNIQUE NOT NULL) — composite key like "source-table:mysql", "ddl:create-table", "logic:if"
├── base_type (TEXT NOT NULL) — one of the 23 base types (source-table, transform, ddl, logic, custom, etc.)
├── label (TEXT NOT NULL)
├── description (TEXT)
├── icon (TEXT)
├── category (TEXT NOT NULL) — one of: source-target, transform, prepare, join-parse, logic, rules, ddl-transaction, action, report, semantic-models, domain-models, custom
├── default_config (JSONB, default {})
├── supported_pipeline_types (TEXT[], default {})
├── is_active (BOOLEAN, default true)
├── sort_order (INTEGER, default 0)
└── created_at, updated_at

node_config_schemas (system-level, no workspace_id)
├── id (UUID v7 PK)
├── node_type (TEXT UNIQUE, FK node_type_definitions.node_type)
├── fields (JSONB, default [])
└── created_at, updated_at
```

### Modified Tables

```
pipelines
├── REMOVED: project_id
├── ADDED: pipeline_project_id (UUID, FK pipeline_projects.id, nullable, SET NULL)
├── ADDED: pipeline_type (TEXT NOT NULL, CHECK IN orchestration/transformation)
├── ADDED: system_runtime_id (UUID, FK system_runtimes.id, nullable, SET NULL)
└── Updated indexes
```

---

## Error Handling

| Scenario | HTTP Status | Error Detail |
|----------|-------------|--------------|
| Duplicate slug in same workspace | 409 | "Pipeline project with this slug already exists" |
| Invalid environment enum | 422 | Pydantic/DB validation error |
| Invalid pipeline_type | 422 | Pydantic/DB validation error |
| Missing pipeline_type on create | 422 | "pipeline_type is required" |
| Node not found in drafts | 404 | "Node '{node_id}' not found in pipeline drafts" |
| Pipeline not found | 404 | "Resource not found" |
| Config schema not found | 404 | "Config schema not found" |
| Batch sync on non-existent pipeline | 404 | "Resource not found" |
| Cross-workspace access attempt | 404 | "Resource not found" (workspace scoping hides it) |

---

## Migration Strategy

Three Alembic migrations in sequence:

1. **Migration 1**: Create `pipeline_projects` table, create `node_type_definitions` table, create `node_config_schemas` table
2. **Migration 2**: Add `pipeline_project_id`, `pipeline_type`, and `system_runtime_id` to `pipelines`, drop `project_id` column, update indexes and constraints
3. **Migration 3**: Seed `node_type_definitions` and `node_config_schemas` with the full node catalog

The `pipeline_type` column will default to `'orchestration'` for existing rows during migration.

### Migration 3 — Node Type Seed Details

The seed must populate **both** `node_type_definitions` (the base node types with categories) and `node_config_schemas` (the per-variant config field definitions).

**node_type_definitions** — Seeded with all node card variants across 12 categories (~130 records):

| Category | Node Cards (examples) | Count |
|----------|----------------------|-------|
| Source/Target | MySQL, PostgreSQL, Snowflake, BigQuery, S3, Kafka, Salesforce, REST API, etc. | 29 |
| Transform | Deduplication, Null Handling, PII Masking, Aggregation, Filter, Pivot, Unpivot, etc. | 9 |
| Prepare | DataCleansing, DataMasking, Deduplicate, Filter, Limit, OrderBy, Reformat, etc. | 12 |
| Join/Parse | Except, Intersect, Join, Union, UnionByName, Regex, TextToColumns | 7 |
| Logic | And, Or, If, Start, End Failure, End Success, File Iterator, Loop Iterator, Retry, etc. | 12 |
| Rules | ValidationRule, BusinessRule, QualityCheck, ComplianceRule, SchemaValidation, ErrorHandler | 6 |
| DDL/Transaction | Create Table, Alter Table, Drop Table, SQL Script, Begin, Commit, Rollback, etc. | 11 |
| Action | Alter Warehouse, Run Transformation, Send Email, Webhook Post, SNS/SQS Message, etc. | 18 |
| Report | Email, PowerBI Write, Tableau Write, Visualize | 4 |
| Semantic Models | (dynamic — loaded from workspace semantic models) | dynamic |
| Domain Models | (dynamic — loaded from workspace domain models) | dynamic |
| Custom | Condition, Directory, DynamicInput, Macro, Pipeline, RestAPI, Script, SQL, ToDo | 10 |

Each record in `node_type_definitions` stores: `node_type` (unique key like `"source-table:mysql"` or `"ddl:create-table"`), `label`, `description`, `icon`, `category`, `default_config` (JSONB), `supported_pipeline_types`, `is_active`, `sort_order`.

**node_config_schemas** — Seeded with ~91 config schema records, one per node variant that has a config form. Each record stores the `fields` JSONB array defining the dynamic config sidebar fields (type, label, options, validation, visibility conditions, order).

The seed data is derived from the existing `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts` which is the current source of truth for all node definitions.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: PipelineProject Slug Uniqueness

*For any* workspace and *for any* two non-deleted PipelineProject records within that workspace, their slug values must be distinct. Attempting to create a second project with the same (workspace_id, slug) pair must be rejected.

**Validates: Requirements 1.2**

### Property 2: PipelineProject Enum Validation

*For any* string value provided as `environment` or `status` when creating a PipelineProject, the system accepts it if and only if it belongs to the valid set (environment ∈ {'DEV', 'STAGING', 'PROD'}, status ∈ {'active', 'draft', 'archived'}). All other values must be rejected.

**Validates: Requirements 1.3, 1.4**

### Property 3: Workspace Scoping Isolation

*For any* PipelineProject belonging to workspace A, a CRUD request authenticated against workspace B must never return, modify, or delete that project. The project is invisible across workspace boundaries.

**Validates: Requirements 1.6**

### Property 4: Pipeline Type Enum Validation

*For any* string value provided as `pipeline_type` when creating or updating a Pipeline, the system accepts it if and only if it belongs to {'orchestration', 'transformation'}. All other values must be rejected.

**Validates: Requirements 2.2**

### Property 5: Owner ID Server Injection

*For any* pipeline creation request, regardless of the request body content, the resulting pipeline's `owner_id` must equal the authenticated user's ID from the workspace context.

**Validates: Requirements 2.4**

### Property 6: Component Store Accumulation

*For any* sequence of `setComponent(nodeId, data)` calls on the pipeline-components-store, the resulting `components` map must contain exactly one entry per unique nodeId with the last-written data for each key.

**Validates: Requirements 4.1**

### Property 7: Batch Component Sync Round-Trip

*For any* set of pipeline components sent via `POST /pipelines/{id}/components/batch`, a subsequent `GET /pipelines/{id}/components` must return exactly that set (same node_ids, same code, same config) with no remnants of previously existing components.

**Validates: Requirements 4.3, 4.4**

### Property 8: Single-Node Execution Response Completeness

*For any* successful single-node execution via `POST /pipelines/{id}/nodes/{node_id}/execute`, the response must contain a non-null `status`, a non-negative `duration` value, and an output data reference.

**Validates: Requirements 5.3**

### Property 9: Backend-to-Frontend Mapping Correctness

*For any* valid backend PipelineResponse object, `mapBackendToFrontend()` must produce a frontend Pipeline object where `environment` equals the backend `environment`, `pipelineType` equals the backend `pipeline_type`, `pipelineProjectId` equals the string form of backend `pipeline_project_id` (or undefined if null), and `drafts` equals the backend `drafts` array.

**Validates: Requirements 6.3**

### Property 10: Frontend Zod Schema Validation

*For any* input object, the pipeline Zod schema must accept it if and only if: `environment` is one of 'DEV'|'STAGING'|'PROD', `pipelineType` is one of 'orchestration'|'transformation', and `pipelineProjectId` (if present) is a valid UUID v4 string. Invalid values for any of these fields must cause validation failure.

**Validates: Requirements 7.1, 7.2**

### Property 11: Node Type Definition Caching

*For any* sequence of calls to `fetchNodeTypes()` followed by reads of `nodeTypes`, after the first successful fetch, subsequent reads must return the cached data without triggering additional network requests, until an explicit invalidation occurs.

**Validates: Requirements 7.7**

### Property 12: Draft Serialization Round-Trip

*For any* valid canvas state (set of CanvasNode[] and CanvasConnection[]), serializing it to the drafts JSONB format and then deserializing it back must produce an equivalent canvas state — same node ids, positions, types, configs, and connection topology.

**Validates: Requirements 8.1, 8.3**

### Property 13: API-First Pipeline Creation

*For any* pipeline creation initiated from the frontend, the pipeline must exist in the backend (via `POST /pipelines`) before it appears in any frontend store or is navigable by URL. No pipeline ID is generated client-side — the backend-assigned UUID is the canonical identifier.

**Validates: Full API Integration (Components 21, 22)**

### Property 14: URL State Restoration on Refresh

*For any* valid pipeline builder URL containing an `id` parameter (e.g., `/pipelines/builder?mode=canvas&id={uuid}`), a full page refresh must result in: (1) the pipeline being fetched from the backend via `GET /pipelines/{id}`, (2) the canvas state being restored from the pipeline's `drafts` field, (3) components being loaded via `GET /pipelines/{id}/components`, and (4) any `node` or `tab` params being applied to restore selection/panel state.

**Validates: URL Routing (Components 26–30)**

### Property 15: URL-State Bidirectional Sync

*For any* user interaction that changes the workspace view state (selecting a node, opening inspector, switching to file-tree view), the URL search params must be updated within 300ms to reflect the new state. Conversely, *for any* URL change (back/forward navigation, manual URL edit), the workspace state must update to match the URL params.

**Validates: URL Routing (Components 27, 28)**

### Property 16: Pipeline Delete Consistency

*For any* pipeline deletion, the backend `DELETE /pipelines/{id}` must succeed before the pipeline is removed from any frontend store. If the backend call fails, the pipeline must remain visible in the UI with an error notification.

**Validates: Full API Integration (Component 23)**

### Property 17: Runtime Lock After Creation

*For any* pipeline with a non-null `system_runtime_id`, the `PipelineUpdate` schema must not allow changing `system_runtime_id`. The runtime is immutable after pipeline creation. The workspace top bar must display the runtime as a read-only locked badge that cannot be interacted with.

**Validates: Dynamic Runtime (Components 33–37)**

### Property 18: Dynamic Runtime Options

*For any* pipeline creation flow, the runtime options displayed must be exactly the set of `system_runtimes` with `status = 'active'` for the current workspace, fetched from `GET /system-runtimes`. No hardcoded runtime list is used.

**Validates: Dynamic Runtime (Components 33, 34)**
