# Implementation Plan: Pipeline Workspace Enhancements

## Overview

This plan implements the pipeline workspace enhancements across the FastAPI backend (Python) and Next.js frontend (TypeScript). The implementation follows a bottom-up approach: data models and migrations first, then service/router layers, then frontend stores, and finally UI component refactors. All pipeline operations follow the mandatory data flow: User Action → Zustand Store Action → API Call → API Response → Zustand State Update → UI Re-render.

## Important: Execution Environment

> **All commands must be run inside their respective Docker containers.**
> - Backend (FastAPI/Alembic/Python) commands: run inside the FastAPI Docker container
> - Frontend (Next.js/npm/node) commands: run inside the Frontend Docker container
> - Do NOT run commands on the host machine directly

## Tasks

- [x] 1. Backend: Data Models & Migrations
  - [x] 1.1 Create PipelineProject model and schema
    - Create `backend/app/models/pipeline_projects.py` with the PipelineProject SQLAlchemy model
    - Fields: id, workspace_id, name, slug, description, environment, status, owner_id, default_runtime_id, tags, settings, created_at, updated_at, created_by, updated_by, deleted_at
    - Add UniqueConstraint on (workspace_id, slug) WHERE deleted_at IS NULL
    - Add CheckConstraint for environment IN ('DEV', 'STAGING', 'PROD')
    - Add CheckConstraint for status IN ('active', 'draft', 'archived')
    - Create `backend/app/schemas/pipeline_projects.py` with PipelineProjectCreate, PipelineProjectUpdate, PipelineProjectResponse
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 1.2 Create NodeTypeDefinition and NodeConfigSchema models
    - Create `backend/app/models/node_type_definitions.py` with fields: id, node_type (unique), base_type, label, description, icon, category, default_config, supported_pipeline_types, is_active, sort_order, created_at, updated_at
    - Create `backend/app/models/node_config_schemas.py` with fields: id, node_type (FK to node_type_definitions.node_type), fields (JSONB), created_at, updated_at
    - These are system-level tables — no workspace_id column
    - Add indexes: idx_node_type_defs_category (WHERE is_active=true), idx_node_type_defs_base_type
    - Create corresponding Pydantic response schemas
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 1.3 Create WorkspaceServiceConfig model and schema
    - Create `backend/app/models/workspace_service_configs.py` with fields: id, workspace_id, service_type, name, auth_method, credentials (JSONB encrypted), config (JSONB), status, last_validated_at, oauth_token_expires_at
    - Add CheckConstraint for service_type IN ('github', 'snowflake')
    - Add CheckConstraint for auth_method IN ('oauth', 'manual', 'pat')
    - Add CheckConstraint for status IN ('active', 'inactive', 'error', 'expired')
    - Add UniqueConstraint on (workspace_id, service_type, name) WHERE deleted_at IS NULL
    - Create `backend/app/schemas/workspace_service_configs.py` with Create, Update, Response schemas (credentials NEVER in response)
    - _Requirements: Design — Workspace Service Integrations_

  - [x] 1.4 Create Alembic migration 1: new tables
    - Generate migration creating `pipeline_projects`, `node_type_definitions`, `node_config_schemas`, and `workspace_service_configs` tables
    - Include all constraints, indexes, and foreign keys
    - _Requirements: 1.1, 3.1, 3.2, 3.3_

  - [x] 1.5 Create Alembic migration 2: Pipeline model changes
    - Add `pipeline_project_id` (nullable FK to pipeline_projects.id, ondelete SET NULL)
    - Add `pipeline_type` (TEXT NOT NULL, default 'orchestration' for existing rows, CHECK IN orchestration/transformation)
    - Add `system_runtime_id` (nullable FK to system_runtimes.id, ondelete SET NULL)
    - Drop `project_id` column
    - Update indexes: replace idx_pipelines_project with idx_pipelines_pipeline_project, add idx_pipelines_runtime
    - _Requirements: 2.1, 2.2_

  - [x] 1.6 Create Alembic migration 3: Seed node type definitions
    - Populate `node_type_definitions` with ~130 node card variants across 12 categories (source-target, transform, prepare, join-parse, logic, rules, ddl-transaction, action, report, semantic-models, domain-models, custom)
    - Populate `node_config_schemas` with ~91 config schema records derived from existing `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`
    - Each record includes node_type, base_type, label, description, icon, category, default_config, supported_pipeline_types, is_active, sort_order
    - _Requirements: 3.4_

- [x] 2. Backend: Pipeline Project CRUD Router
  - [x] 2.1 Implement PipelineProject CRUD router
    - Create `backend/app/routers/pipeline_projects.py` using GenericCRUDService(PipelineProject)
    - Endpoints: POST /pipeline-projects, GET /pipeline-projects, GET /pipeline-projects/{id}, PUT /pipeline-projects/{id}, DELETE /pipeline-projects/{id}
    - All operations scoped to authenticated workspace_id via WorkspaceContext
    - Inject owner_id from ctx.user.user_id on create
    - Register router in main app
    - _Requirements: 1.5, 1.6_

- [x] 3. Backend: Pipeline Router Updates
  - [x] 3.1 Update Pipeline schemas and create endpoint
    - Update PipelineCreate: remove owner_id and project_id, add pipeline_project_id (optional), pipeline_type (required), system_runtime_id (optional)
    - Update PipelineUpdate: add pipeline_project_id, pipeline_type (but NOT system_runtime_id — locked after creation)
    - Update PipelineResponse: include pipeline_project_id, pipeline_type, system_runtime_id
    - Modify create_pipeline endpoint to inject owner_id from ctx.user.user_id
    - _Requirements: 2.3, 2.4, 2.5_

  - [x] 3.2 Add search/sort query parameters to list pipelines
    - Add `search` (text search on name/description), `status` filter, `sort` (field name), `order` (asc/desc) query params to GET /pipelines
    - Implement server-side filtering and sorting in the query
    - _Requirements: Design — Pipeline Dashboard operations 2, 3_

  - [x] 3.3 Implement batch component sync endpoint
    - Add POST /pipelines/{id}/components/batch to existing pipelines router
    - Accept array of PipelineComponentBatchItem (node_id, code, language, config, node_timeout_ms)
    - Delete all existing components for the pipeline, insert the new set (replace-all upsert)
    - Verify pipeline exists and belongs to workspace before sync
    - _Requirements: 4.3, 4.4_

  - [x] 3.4 Implement single-node execution endpoint
    - Add POST /pipelines/{id}/nodes/{node_id}/execute to pipelines router
    - Verify node_id exists in pipeline drafts; return 404 if not found
    - Execute single node via orchestrator assuming upstream data exists
    - Return execution result: status, duration_ms, output data reference
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 4. Backend: Node Types Router
  - [x] 4.1 Implement Node Types router
    - Create `backend/app/routers/node_types.py`
    - GET /node-types — list all active node type definitions, filterable by category, base_type, pipeline_type
    - GET /node-types/categories — list distinct active categories
    - GET /node-types/{node_type}/config-schema — get config schema for a node type (404 if not found)
    - No workspace scoping (system-level resources)
    - Register router in main app
    - _Requirements: 3.5, 3.6_

- [x] 5. Backend: Workspace Services & Integration Routers
  - [x] 5.1 Implement Workspace Service Configs CRUD router
    - Create `backend/app/routers/workspace_services.py`
    - Endpoints: POST, GET (list), GET/{id}, PUT/{id}, DELETE/{id} for workspace service configs
    - POST /workspace-services/{id}/validate — test connection/credentials
    - OAuth endpoints: POST /workspace-services/oauth/github/initiate, /callback, /snowflake/initiate, /callback
    - Credentials encrypted at rest, never returned in responses
    - All operations workspace-scoped
    - _Requirements: Design — Workspace Service Integrations_

  - [x] 5.2 Implement GitHub proxy operations router
    - Create `backend/app/routers/github.py`
    - Resolve GitHub connection from workspace's active github service config
    - GET /github/repos — list repositories
    - GET /github/repos/{owner}/{repo}/branches — list branches
    - GET /github/repos/{owner}/{repo}/tree/{branch} — get file tree
    - GET /github/repos/{owner}/{repo}/contents/{path} — get file content
    - POST /github/repos/{owner}/{repo}/commits — create commit with file changes
    - POST /github/repos/{owner}/{repo}/push — push to remote
    - _Requirements: Design — GitHub Operations_

  - [x] 5.3 Implement Snowflake schema discovery router
    - Create `backend/app/routers/snowflake.py`
    - Implement execution resolution logic: resolve system vs user Snowflake based on PIPELINE_EXECUTION_MODE env flag
    - GET /snowflake/schemas — list databases → schemas → tables tree
    - GET /snowflake/schemas/{database}/{schema}/{table} — get column definitions
    - GET /snowflake/schemas/{database}/{schema}/{table}/preview — preview table data (first N rows)
    - POST /snowflake/query — execute ad-hoc query
    - _Requirements: Design — Snowflake Schema Discovery, Execution Resolution Logic_

- [x] 6. Checkpoint — Backend Complete
  - Verify all new routers are registered in main app and endpoints are accessible.

- [x] 7. Frontend: Types & Schema Updates
  - [x] 7.1 Unify Pipeline interface and PipelineListItem type
    - Update `frontend/lib/pipeline-workspace/types.ts`
    - Extend Pipeline interface: add environment, pipelineType, pipelineProjectId, systemRuntimeId, drafts fields
    - Define PipelineListItem as `Pick<Pipeline, 'id' | 'name' | 'status' | 'environment' | 'pipelineType' | 'pipelineProjectId' | 'systemRuntimeId'> & { lastUpdated, nodeCount, connectionCount }`
    - _Requirements: 6.1, 6.2_

  - [x] 7.2 Extend pipeline Zod schema
    - Update `frontend/lib/schemas/pipeline.ts`
    - Add `environment` as required enum z.enum(['DEV', 'STAGING', 'PROD'])
    - Add `pipelineType` as required enum z.enum(['orchestration', 'transformation'])
    - Add `pipelineProjectId` as optional z.string().uuid().optional()
    - Add `systemRuntimeId` as optional z.string().uuid().optional()
    - _Requirements: 7.1, 7.2_

- [ ] 8. Frontend: Core Pipeline Stores
  - [x] 8.1 Update pipelines-store with mapBackendToFrontend and saveDrafts
    - Update `mapBackendToFrontend()` to map environment, pipeline_type → pipelineType, pipeline_project_id → pipelineProjectId, system_runtime_id → systemRuntimeId, drafts
    - Add `saveDrafts(id, drafts)` action that calls PUT /pipelines/{id} with { drafts }
    - _Requirements: 6.3, 7.4_

  - [x] 8.2 Refactor pipeline-builder-store to API-first
    - Update `createPipeline` to call POST /pipelines first, then update local state with backend-assigned UUID
    - Update `openPipeline(id)` to fetch from GET /pipelines/{id}, restore canvas from drafts, load components
    - Update `deletePipeline(id)` to call DELETE /pipelines/{id} first, then remove from local state
    - Add rename action with debounced PUT /pipelines/{id} { name }
    - No pipeline exists only in local state — all pipelines are API-backed
    - _Requirements: Design — Components 21, 22, 23_

  - [x] 8.3 Create pipeline-components-store
    - Create `frontend/stores/pipeline-components-store.ts`
    - State: components (Record<string, ComponentData>), dirty flag
    - Actions: setComponent(nodeId, data), removeComponent(nodeId), syncToBackend(pipelineId), loadFromBackend(pipelineId), reset()
    - syncToBackend calls POST /pipelines/{id}/components/batch with all accumulated components
    - loadFromBackend calls GET /pipelines/{id}/components and populates store
    - _Requirements: 4.1, 4.2_

  - [x] 8.4 Create pipeline-execution-store
    - Create `frontend/stores/pipeline-execution-store.ts`
    - Actions: executePipeline(id, options), cancelRun(id, runId), retryRun(id, runId), executeNode(pipelineId, nodeId, options)
    - executePipeline calls POST /pipelines/{id}/execute, then streams logs via SSE from /pipelines/{id}/runs/{run_id}/logs/stream
    - executeNode calls POST /pipelines/{id}/nodes/{node_id}/execute
    - cancelRun calls POST /pipelines/{id}/runs/{run_id}/cancel
    - State: currentExecution, logs[], executionMetrics, nodeRunResult, loading, error
    - _Requirements: 7.3_

- [ ] 9. Frontend: Supporting Stores
  - [x] 9.1 Create pipeline-projects-store
    - Create `frontend/stores/pipeline-projects-store.ts`
    - Standard CRUD store: fetchProjects(), createProject(data), updateProject(id, data), deleteProject(id)
    - Calls /pipeline-projects endpoints
    - State: projects[], loading, error
    - _Requirements: 7.6_

  - [x] 9.2 Create pipeline-node-types-store
    - Create `frontend/stores/pipeline-node-types-store.ts`
    - Actions: fetchNodeTypes(), getConfigSchema(nodeType)
    - Caches node types after first fetch (loaded flag)
    - Config schemas fetched on-demand and cached in configSchemas[nodeType] map
    - Calls GET /node-types and GET /node-types/{node_type}/config-schema
    - _Requirements: 7.7_

  - [x] 9.3 Create system-runtimes-store
    - Create `frontend/stores/system-runtimes-store.ts`
    - Actions: fetchRuntimes(), getActiveRuntimes()
    - Calls GET /system-runtimes (existing endpoint), caches result
    - Only active runtimes shown in creation flow
    - _Requirements: Design — Components 33, 34_

  - [x] 9.4 Create workspace-services-store
    - Create `frontend/stores/workspace-services-store.ts`
    - CRUD actions for workspace service configs (GitHub/Snowflake)
    - Actions: fetchServices(), createService(data), updateService(id, data), deleteService(id), validateService(id)
    - Calls /workspace-services endpoints
    - _Requirements: Design — Workspace Service Integrations_

  - [x] 9.5 Create github-store
    - Create `frontend/stores/github-store.ts`
    - Actions: fetchRepos(), fetchBranches(owner, repo), fetchTree(owner, repo, branch), fetchContents(owner, repo, path), commitAndPush(owner, repo, branch, files, message)
    - Calls /github/* proxy endpoints
    - State: repos[], branches[], fileTree, lastCommit, pushStatus
    - _Requirements: Design — GitHub Operations, Publish Sidebar_

  - [x] 9.6 Create snowflake-schema-store
    - Create `frontend/stores/snowflake-schema-store.ts`
    - Actions: fetchSchemaTree(), fetchTableColumns(db, schema, table), fetchPreview(db, schema, table), executeQuery(sql)
    - Calls /snowflake/* endpoints
    - State: schemaTree, columns (per table), previewData, loading
    - _Requirements: Design — Snowflake Schema Discovery, Schema Browser_

- [ ] 10. Frontend: URL Routing & Deep Linking
  - [x] 10.1 Implement usePipelineUrlSync hook
    - Create `frontend/hooks/use-pipeline-url-sync.ts`
    - On mount: parse URL params (id, node, tab, view) and restore workspace state
    - On state change: update URL params (debounced 300ms) to reflect current pipeline, selected node, open panel, view mode
    - Subscribe to workspace-store changes for bidirectional sync
    - Handle page refresh: fetch pipeline from backend, restore canvas from drafts, apply node/tab params
    - _Requirements: Design — URL Routing Components 26–30_

  - [x] 10.2 Define builder URL schema
    - Define Zod schema for builder URL params: mode (onboarding|canvas), id (uuid), node (string), tab (config|inspector|add-node|sidebar), view (canvas|file-tree), sidebarTab (string)
    - Use in usePipelineUrlSync for validation
    - _Requirements: Design — Component 27_

- [ ] 11. Frontend: Workspace Store & Persistence
  - [x] 11.1 Add restoreFromDraft action to workspace-store
    - Add `restoreFromDraft(draft: PipelineDraft)` action that hydrates nodes, connections from a backend-fetched draft
    - Set isDraft: false after restore
    - _Requirements: 8.3, Design — Component 31_

  - [x] 11.2 Implement auto-save canvas (debounced)
    - Add debounced (2s) auto-save that calls pipelines-store.saveDrafts(id, serializedDrafts) on canvas changes
    - Serialize current nodes + connections into drafts format
    - Show "✓ Saved" indicator on success, error toast on failure
    - _Requirements: 8.1, 8.2_

  - [x] 11.3 Implement exit persistence (beforeunload + route change)
    - Add beforeunload event listener that calls pipeline-components-store.syncToBackend() and pipelines-store.saveDrafts()
    - Add route-change handler (Next.js router events) for same persistence logic
    - _Requirements: 4.2, 7.5_

- [x] 12. Checkpoint — Frontend Stores Complete
  - Verify all stores compile and are importable. Check for TypeScript errors.

- [ ] 13. Frontend: Pipeline Creation & Dashboard Refactors
  - [x] 13.1 Refactor pipeline onboarding to API-first with dynamic runtimes
    - Update PipelineOnboarding component to fetch runtimes from system-runtimes-store on mount
    - Render runtime cards dynamically from backend data (only active runtimes)
    - On "Start from Blank" or "Use Template": call pipeline-builder-store.createPipeline() which hits POST /pipelines
    - Pass system_runtime_id from selected runtime card
    - Show empty state if no runtimes configured
    - If PipelineProject selected with default_runtime_id, pre-select that runtime
    - _Requirements: Design — Components 33, 34, 37_

  - [x] 13.2 Refactor pipeline dashboard to API-only data source
    - Update dashboard to use pipeline-listing-store.fetchPipelines() exclusively
    - Remove any local-only pipeline merging logic
    - Implement server-side search/sort via query params to GET /pipelines
    - All pipelines displayed come from the backend API
    - _Requirements: Design — Pipeline Dashboard operations, Component 20_

- [ ] 14. Frontend: Workspace UI Refactors
  - [x] 14.1 Add locked runtime display in workspace topbar
    - Display runtime as read-only badge with lock icon in workspace top bar
    - Resolve runtime name/type from system-runtimes-store using pipeline.systemRuntimeId
    - Badge is non-interactive (locked after creation)
    - _Requirements: Design — Component 35_

  - [x] 14.2 Refactor Schema Browser to use snowflake-schema-store
    - Replace mock data with snowflake-schema-store.fetchSchemaTree() call
    - Render tree from store state (databases → schemas → tables)
    - On table expand: call fetchTableColumns() from store
    - On refresh: re-fetch from store (no cache header)
    - _Requirements: Design — Schema Browser operations 58–60_

  - [x] 14.3 Refactor Add Node sidebar to use pipeline-node-types-store
    - Replace mock/hardcoded node definitions with pipeline-node-types-store.fetchNodeTypes()
    - Render categories and node cards from store state
    - On node type select: call getConfigSchema(nodeType) from store for config sidebar
    - Client-side search/filter on fetched node types
    - _Requirements: Design — Add Node Sidebar operations 61–63_

  - [x] 14.4 Refactor Publish sidebar to use github-store
    - Replace any mock publish logic with github-store.commitAndPush()
    - Show modified files, stage/unstage (local state)
    - On "Commit & Push": call github-store actions → POST /github/repos/{owner}/{repo}/commits + push
    - On success: update pipeline status to "active" via pipelines-store.update()
    - _Requirements: Design — Publish Sidebar operations 54–57_

  - [x] 14.5 Refactor Pipeline Runner to use pipeline-execution-store
    - Replace mock execution with pipeline-execution-store.executePipeline()
    - Stream real-time logs via SSE (GET /pipelines/{id}/runs/{run_id}/logs/stream)
    - Display execution metrics from store (GET /pipelines/{id}/runs/{run_id}/metrics)
    - Show data preview from store (GET /pipelines/{id}/runs/{run_id}/preview)
    - Cancel button calls pipeline-execution-store.cancelRun()
    - Single-node run: pipeline-execution-store.executeNode() → display result in Node Run Drawer
    - _Requirements: Design — Pipeline Runner operations 45–53, Node Run operations 42–44_

- [x] 15. Final Checkpoint — All Integration Complete
  - Verify all frontend components compile, stores are wired correctly, and API calls are properly configured.

## Notes

- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Backend uses Python (FastAPI + SQLAlchemy + Alembic), Frontend uses TypeScript (Next.js + Zustand + Zod)
- The mandatory data flow pattern (User Action → Store → API → Store Update → UI) must be followed for all pipeline operations
- No mock data in production code paths — all stores call backend APIs
- The seed migration (task 1.6) is the largest single task; derive data from existing `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts`
- **If any commands need to be run (alembic, npm, pip, etc.), run them inside the respective Docker containers (FastAPI container for backend, Frontend container for frontend). Do NOT run on the host.**

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["1.4", "7.1", "7.2"] },
    { "id": 2, "tasks": ["1.5", "1.6"] },
    { "id": 3, "tasks": ["2.1", "4.1", "5.1"] },
    { "id": 4, "tasks": ["3.1", "3.2", "5.2", "5.3"] },
    { "id": 5, "tasks": ["3.3", "3.4"] },
    { "id": 6, "tasks": ["8.1", "8.3", "8.4", "9.1", "9.2", "9.3", "9.4", "9.5", "9.6"] },
    { "id": 7, "tasks": ["8.2"] },
    { "id": 8, "tasks": ["10.1", "10.2", "11.1"] },
    { "id": 9, "tasks": ["11.2", "11.3"] },
    { "id": 10, "tasks": ["13.1", "13.2"] },
    { "id": 11, "tasks": ["14.1", "14.2", "14.3", "14.4", "14.5"] }
  ]
}
```
