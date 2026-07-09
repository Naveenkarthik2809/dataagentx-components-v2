# Implementation Plan: Backend Schema & Zustand Integration

## Guiding Principle — Managerial Pattern (Plug In / Plug Out)

> **All modules MUST follow a managerial pattern: plug in, plug out (future-proof).**
>
> - Every domain module (models, schemas, routers, services) is a **self-contained unit** that can be added or removed without affecting other modules.
> - Use **dependency injection** everywhere (FastAPI's `Depends` system) — no hardcoded service instantiation.
> - Use **abstract base classes / Protocols** for services so implementations can be swapped.
> - Routers are **registered dynamically** (loop over a list in `main.py`, not hardcoded `include_router` calls).
> - The frontend `ApiClient` is **injectable/swappable** via the existing interface — stores depend on the interface, not the implementation.
> - Each domain module is **fully self-contained**: its own models, schemas, router, and service in a single directory.
> - New modules are added by dropping a folder into the structure and adding one entry to a registry list.

## Overview

This plan implements the full 24-table backend schema, RESTful API layer, and frontend integration in a layered approach: core infrastructure → models → schemas → routers/services → migrations → frontend client → store updates → tests. Each layer builds on the previous one.

## Tasks

- [x] 1. Backend core infrastructure (dependencies, middleware, base model)
  - [x] 1.1 Create the `BaseModel` mixin with common columns
    - Extend `backend/app/models/base.py` with a `BaseModel` mixin providing: `id` (UUID v7 PK via `gen_uuid_v7()`), `workspace_id` (FK → workspaces), `created_at`, `updated_at`, `created_by`, `updated_by`, `deleted_at`
    - Add `soft_delete(actor_id)` method that sets `deleted_at` and `updated_by`
    - Create an `AppendOnlyBase` mixin for `audit_logs` and `status_history` (only `id`, `workspace_id`, `created_at`)
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 2.7_

  - [x] 1.2 Create the auth dependency module
    - Create `backend/app/core/auth.py` with `get_current_user` dependency
    - Validate JWT using `python-jose` (RS256), extract `sub` claim as `external_id`
    - Resolve `User` record from DB; raise 401 if token invalid or user not found
    - Define a Protocol/ABC `AuthService` so the JWT validation can be swapped (e.g., for testing)
    - _Requirements: 13.1, 13.2, 13.3_

  - [x] 1.3 Create the workspace dependency module
    - Create `backend/app/core/workspace.py` with `get_workspace_context` dependency
    - Extract `X-Workspace-Id` header, verify user membership via `user_roles` table
    - Return a `WorkspaceContext` dataclass with `workspace_id`, `user`, `permissions`
    - Raise 400 if header missing, 404 if user not a member (avoid info leakage)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 1.4 Upgrade the pagination dependency to support cursor + offset
    - Refactor `backend/app/core/pagination.py` to support both cursor-based (UUID v7) and offset-based pagination
    - Create `PaginationParams` dataclass and `get_pagination` dependency
    - Implement `paginate_query` helper that applies cursor or offset logic and returns `PaginationMeta`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 1.5 Create the envelope middleware and upgrade response helpers
    - Create `backend/app/core/middleware.py` with `EnvelopeMiddleware` class
    - Add `requestId` (UUID v4) and `timestamp` (ISO 8601) to every response
    - Upgrade `backend/app/core/response.py` to use `meta` (not `metadata`) matching frontend `PaginationMeta` interface
    - Add exception handlers: `RequestValidationError` → 422 envelope, `HTTPException` → envelope, `IntegrityError` → 409 envelope
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

  - [x] 1.6 Create the dynamic router registry in `main.py`
    - Refactor `backend/app/main.py` to register routers from a `ROUTER_REGISTRY` list (loop-based, not hardcoded)
    - Each registry entry: `{"router": <APIRouter>, "prefix": "/api/v1/...", "tags": [...]}`
    - Register the `EnvelopeMiddleware`
    - Keep existing health router as the first entry (no auth required)
    - _Requirements: 9.1, 9.3, 9.4, 4.5_

- [x] 2. Checkpoint — Core infrastructure
  - Ensure all core modules import cleanly, the app starts without errors, and the health endpoint responds. Ask the user if questions arise.

- [x] 3. Backend SQLAlchemy models (all 24 tables)
  - [x] 3.1 Create workspace domain models (tables 01–04)
    - Create `backend/app/models/workspaces.py` with `Workspace`, `User`, `Role`, `UserRole` models
    - Apply CHECK constraints, UNIQUE constraints, and partial indexes per SCHEMA_PLAN.md
    - `Workspace` does NOT use `workspace_id` FK (it IS the workspace); use `BaseModel` minus workspace FK or handle specially
    - _Requirements: 2.1, 2.2, 2.4, 2.5_

  - [x] 3.2 Create data domain models (tables 05–09)
    - Create `backend/app/models/data.py` with `Project`, `Connection`, `DataSource`, `Destination`, `TransferRun` models
    - Define JSONB columns with proper defaults: `resources`, `settings`, `auth_method`, `auth_config`, `objects`, `write_config`, `metrics`, `tasks`
    - Apply all CHECK constraints and partial indexes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

  - [x] 3.3 Create pipeline domain model (table 10)
    - Create `backend/app/models/pipelines.py` with `Pipeline` model
    - Define `drafts` JSONB column with complex nested structure (nodes, connections, vcs)
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.4 Create agent domain models (tables 11–12)
    - Create `backend/app/models/agents.py` with `Agent`, `WebhookDelivery` models
    - Define JSONB columns: `config`, `stats`, `prompts`, `tools`, `rag_contexts`, `request_body`, `response_body`
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.5 Create AI models domain (table 13)
    - Create `backend/app/models/ai_models.py` with `AiModel` model
    - Define JSONB columns: `capabilities`, `benchmarks`, `deployment`
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.6 Create semantic/domain models (tables 14–15)
    - Create `backend/app/models/semantic.py` with `SemanticModel`, `DomainModel` models
    - Define complex JSONB columns: `tables`, `mappings`, `relations`, `metrics`, `security`, `vcs`, `entities`, `events`, `rules`
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.7 Create rules domain model (table 16)
    - Create `backend/app/models/rules.py` with `Policy` model
    - Define `rules` JSONB column
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.8 Create operations domain models (tables 17–18)
    - Create `backend/app/models/operations.py` with `Operation`, `Notification` models
    - Define JSONB columns: `alerts`, `health`, `metrics`, `payload`
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.9 Create reports domain models (tables 19–20)
    - Create `backend/app/models/reports.py` with `Report`, `Contract` models
    - Define JSONB columns: `query`, `data_cache`, `dashboards`, `checks`, `runs`
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 3.10 Create admin domain models (tables 21–24)
    - Create `backend/app/models/admin.py` with `AuditLog`, `Billing`, `SchemaLineage`, `StatusHistory` models
    - `AuditLog` and `StatusHistory` use `AppendOnlyBase` (no `updated_at`, no `deleted_at`)
    - Define JSONB columns: `metadata`, `line_items`, `usage_snapshot`, `fields`, `versions`, `lineage_edges`
    - _Requirements: 2.1, 2.3, 2.6, 2.7_

- [x] 4. Checkpoint — Models compile and relationships resolve
  - Ensure all models import without circular dependency errors, `Base.metadata` contains all 24 tables, and FK relationships resolve. Ask the user if questions arise.

- [x] 5. Backend Pydantic schemas (create/update/response for all resources)
  - [x] 5.1 Create base schema utilities and JSONB sub-models
    - Create `backend/app/schemas/base.py` with base schema config (Pydantic v2 `model_config`), common validators, and reusable JSONB sub-models
    - Define shared sub-models: `WorkspaceSettings`, `WorkspaceLimits`, `AuthMethod`, `AuthField`, `DataObject`, `Column`, `PipelineDraft`, `CanvasNode`, `CanvasConnection`, `VcsInfo`, `AgentPrompt`, `AgentTool`, `RagContext`, `RagFile`, etc.
    - _Requirements: 3.2, 3.6, 12.1, 12.2, 12.3, 12.5_

  - [x] 5.2 Create workspace domain schemas
    - Create `backend/app/schemas/workspaces.py` with `WorkspaceCreate`, `WorkspaceUpdate`, `WorkspaceResponse`, `UserCreate`, `UserUpdate`, `UserResponse`, `RoleCreate`, `RoleUpdate`, `RoleResponse`, `UserRoleCreate`, `UserRoleResponse`
    - Exclude server-managed fields from create/update variants
    - _Requirements: 3.1, 3.3, 3.4_

  - [x] 5.3 Create data domain schemas
    - Create `backend/app/schemas/data.py` with schemas for `Project`, `Connection`, `DataSource`, `Destination`, `TransferRun`
    - Validate JSONB fields against documented shapes (resources[], auth_method, objects[], write_config, metrics, tasks[])
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 12.1, 12.5_

  - [x] 5.4 Create pipeline domain schemas
    - Create `backend/app/schemas/pipelines.py` with `PipelineCreate`, `PipelineUpdate`, `PipelineResponse`
    - Validate `drafts[]` JSONB with nested nodes, connections, and vcs sub-models
    - _Requirements: 3.1, 3.2, 12.2, 12.3_

  - [x] 5.5 Create agent domain schemas
    - Create `backend/app/schemas/agents.py` with schemas for `Agent` and `WebhookDelivery`
    - Validate `prompts[]`, `tools[]`, `rag_contexts[]` JSONB arrays with nested sub-models
    - _Requirements: 3.1, 3.2, 12.2, 12.5_

  - [x] 5.6 Create remaining domain schemas (ai_models, semantic, rules, operations, reports, admin)
    - Create schema files for all remaining domains following the same create/update/response pattern
    - Validate all JSONB columns against their documented shapes
    - _Requirements: 3.1, 3.2, 3.3, 12.1, 12.2, 12.3, 12.4_

- [x] 6. Checkpoint — Schemas validate correctly
  - Ensure all schemas import cleanly, Pydantic v2 model validation works for sample payloads, and JSONB sub-models reject invalid structures. Ask the user if questions arise.

- [x] 7. Backend service layer (business logic with Protocol-based DI)
  - [x] 7.1 Create the base service Protocol and generic CRUD service
    - Create `backend/app/services/base.py` with a `BaseService` Protocol defining CRUD operations
    - Implement a `GenericCRUDService` class that handles list (with pagination + workspace filter + soft-delete exclusion), create, retrieve, update, and soft-delete
    - Accept `Session` and `WorkspaceContext` via constructor injection
    - _Requirements: 1.4, 1.5, 1.6, 4.1, 4.2, 4.3, 11.1, 11.2, 11.3, 11.4_

  - [x] 7.2 Create domain-specific services for custom actions
    - Create `backend/app/services/connections.py` with `ConnectionService` (test_connection, discover_schema)
    - Create `backend/app/services/data_sources.py` with `DataSourceService` (sync)
    - Create `backend/app/services/pipelines.py` with `PipelineService` (publish, execute)
    - Create `backend/app/services/agents.py` with `AgentService` (run, reindex_rag)
    - Create `backend/app/services/reports.py` with `ReportService` (run_report)
    - Create `backend/app/services/contracts.py` with `ContractService` (validate)
    - Create `backend/app/services/notifications.py` with `NotificationService` (mark_read, mark_all_read)
    - Each service implements a Protocol so it can be swapped
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10_

- [x] 8. Backend routers (all resource endpoints)
  - [x] 8.1 Create workspace domain routers
    - Create `backend/app/routers/workspaces.py` with CRUD + `/workspaces/{id}/members`
    - Create `backend/app/routers/users.py` with CRUD for users
    - Create `backend/app/routers/roles.py` with CRUD for roles
    - All routers use `Depends(get_workspace_context)` and `Depends(get_pagination)`
    - _Requirements: 4.1, 4.2, 4.5, 9.1, 9.2, 9.5_

  - [x] 8.2 Create data domain routers
    - Create `backend/app/routers/projects.py` with CRUD
    - Create `backend/app/routers/connections.py` with CRUD + `POST /{id}/test` + `GET /{id}/discover-schema`
    - Create `backend/app/routers/data_sources.py` with CRUD + `POST /{id}/sync` + `GET /{id}/objects`
    - Create `backend/app/routers/destinations.py` with CRUD
    - Create `backend/app/routers/transfer_runs.py` with list + retrieve (no create/update from API)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 9.2, 9.5, 14.1, 14.2, 14.3_

  - [x] 8.3 Create pipeline and agent domain routers
    - Create `backend/app/routers/pipelines.py` with CRUD + `POST /{id}/publish` + `POST /{id}/execute`
    - Create `backend/app/routers/agents.py` with CRUD + `POST /{id}/run` + `POST /{id}/rag/{rid}/reindex`
    - Create `backend/app/routers/webhook_deliveries.py` as sub-resource of agents
    - _Requirements: 4.1, 4.4, 9.2, 14.4, 14.5, 14.6_

  - [x] 8.4 Create remaining domain routers
    - Create routers for: `ai_models`, `semantic_models`, `domain_models`, `policies`, `operations`, `notifications`, `reports`, `contracts`, `audit_logs`, `billing`, `schema_lineage`
    - `audit_logs` router: list + retrieve only (no create/update/delete)
    - `notifications` router: includes `PUT /{id}/read` and `PUT /read-all`
    - `operations` router: includes `PUT /alerts/{id}/acknowledge` and `PUT /alerts/{id}/resolve`
    - `reports` router: includes `POST /{id}/run`
    - `contracts` router: includes `POST /{id}/validate`
    - `billing` router: includes `GET /usage`
    - _Requirements: 4.1, 4.4, 4.6, 9.2, 14.7, 14.8, 14.9, 14.10_

  - [x] 8.5 Register all routers in the dynamic registry
    - Add all new routers to the `ROUTER_REGISTRY` list in `main.py`
    - Verify all endpoints are accessible under `/api/v1/` prefix
    - Remove old legacy routers that are superseded by new ones
    - _Requirements: 4.5, 9.1, 9.3, 9.4_

- [x] 9. Checkpoint — All endpoints respond
  - Ensure the app starts, all routers are registered, and endpoints return proper envelope responses (even if DB is empty). Ask the user if questions arise.

- [x] 10. Database migrations (Alembic setup + initial migration)
  - [x] 10.1 Initialize Alembic and configure for the project
    - Add `alembic` to `backend/requirements.txt`
    - Run `alembic init backend/alembic` and configure `alembic.ini` + `env.py` to use the app's `Base.metadata` and `settings.database_url`
    - Create a raw SQL migration for the `gen_uuid_v7()` PostgreSQL function
    - _Requirements: 2.1_

  - [x] 10.2 Generate the initial migration for all 24 tables
    - Run `alembic revision --autogenerate -m "initial_schema_24_tables"`
    - Verify the migration includes all tables, indexes, CHECK constraints, and partial indexes
    - Test upgrade and downgrade
    - _Requirements: 2.1, 2.2, 2.4, 2.5_

- [x] 11. Frontend real API client implementation
  - [x] 11.1 Create the real `ApiClient` class
    - Create `frontend/lib/api/client.ts` implementing the `ApiClient` interface
    - Implement `get`, `post`, `put`, `delete` methods using browser `fetch`
    - Construct URLs as `${baseUrl}/api/v1${url}`, include `Authorization` and `X-Workspace-Id` headers
    - Include `Content-Type: application/json` only for POST/PUT
    - Implement `AbortController` timeout (configurable via `NEXT_PUBLIC_API_TIMEOUT_MS`, default 30000)
    - Handle 401 → trigger token refresh or redirect to login
    - Handle network errors → return `{ success: false, message: "..." }`
    - Read `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:8000`)
    - Export singleton `apiClient` instance
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 15.1, 15.2, 15.3, 15.4, 15.5_

  - [x] 11.2 Add environment variables to frontend config
    - Add `NEXT_PUBLIC_API_BASE_URL` and `NEXT_PUBLIC_API_TIMEOUT_MS` to `.env.local.example` or equivalent
    - _Requirements: 15.1, 15.2, 15.3_

- [x] 12. Frontend store updates (switch from mockClient to apiClient)
  - [x] 12.1 Update all Zustand stores to use the real API client
    - Replace `import { mockClient } from "@/lib/api/mock-client"` with `import { apiClient } from "@/lib/api/client"` in ALL stores
    - Remove seed data initialization (`data: [...seedData]`) — stores start with empty arrays
    - Remove all imports from `@/lib/mock/generators`
    - Update `reset()` to set `data: []` instead of re-seeding
    - Stores affected: `projects-store`, `agents-store`, `ai-models-store`, `connectors-store`, `connection-wizard-store`, `data-sources-store`, `data-objects-store`, `destinations-store`, `domain-modeler-store`, `operations-store`, `pipeline-builder-store`, `pipeline-listing-store`, `pipelines-store`, `prompts-store`, `reports-store`, `schema-browser-store`, `semantic-model-store`, `tools-store`, `workspace-store`, `admin-store`, `agent-runs-store`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_

  - [x] 12.2 Ensure stores handle pagination metadata from API responses
    - Verify all `fetch` actions set `meta` from `res.meta` when present
    - Verify all `create`/`update`/`remove` actions handle `success: false` by setting `error`
    - _Requirements: 8.7, 8.8_

- [x] 13. Checkpoint — Frontend compiles and stores work with real client
  - Ensure the frontend builds without errors (`next build` or type-check passes), stores correctly reference `apiClient`, and no mock imports remain in store files. Ask the user if questions arise.

- [ ] 14. Property-based tests — Backend (Hypothesis)
  - [ ] 14.1 Write property test for soft-delete query exclusion
    - **Property 1: Soft-delete query exclusion**
    - Generate random sets of records with varying `deleted_at` values; assert default query returns only `deleted_at IS NULL` records
    - **Validates: Requirements 1.4, 11.1, 11.2**

  - [ ] 14.2 Write property test for soft-delete preserves record
    - **Property 2: Soft-delete preserves record**
    - For any model instance, calling `soft_delete(actor_id)` sets `deleted_at` non-null and `updated_by` to actor; record remains in DB
    - **Validates: Requirements 1.5, 4.3, 11.3**

  - [ ] 14.3 Write property test for workspace isolation
    - **Property 3: Workspace isolation on queries**
    - Generate records across multiple workspaces; assert querying with one workspace_id never returns records from another
    - **Validates: Requirements 1.6, 4.2, 6.3, 6.4**

  - [ ] 14.4 Write property test for CHECK constraint enforcement
    - **Property 4: CHECK constraint enforcement**
    - Generate values outside allowed CHECK sets; assert IntegrityError or ValidationError is raised
    - **Validates: Requirements 2.2**

  - [ ] 14.5 Write property test for JSONB schema validation
    - **Property 5: JSONB schema validation with nested path errors**
    - Generate invalid JSONB structures (missing fields, wrong types, invalid nested objects); assert Pydantic rejects with path-specific errors
    - **Validates: Requirements 3.2, 12.1, 12.2, 12.3, 12.4, 10.5**

  - [ ] 14.6 Write property test for workspace ID mismatch rejection
    - **Property 6: Workspace ID mismatch rejection**
    - Generate requests where body workspace_id ≠ header workspace_id; assert rejection
    - **Validates: Requirements 3.5**

  - [ ] 14.7 Write property test for cursor pagination correctness
    - **Property 7: Cursor pagination correctness**
    - Generate ordered datasets with random cursor positions; assert correct subset returned in order with valid next_cursor
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4**

  - [ ] 14.8 Write property test for offset pagination correctness
    - **Property 8: Offset pagination correctness**
    - Generate datasets of size N with random page/page_size; assert correct slice and metadata
    - **Validates: Requirements 5.5, 5.6**

  - [ ] 14.9 Write property test for include-deleted parameter
    - **Property 9: Include-deleted parameter**
    - Generate datasets with M deleted out of N total; assert `include_deleted=true` returns N, without returns N-M
    - **Validates: Requirements 11.4**

  - [ ] 14.10 Write property test for API envelope consistency
    - **Property 10: API envelope consistency**
    - For any API response, assert body contains `success`, `data`, `message`, `meta`, `requestId` (valid UUID), `timestamp` (valid ISO 8601)
    - **Validates: Requirements 10.1, 10.2, 10.4**

  - [ ] 14.11 Write property test for authentication enforcement
    - **Property 11: Authentication enforcement**
    - For any non-health endpoint, requests without valid JWT receive 401 with `success: false`
    - **Validates: Requirements 13.1, 13.2**

  - [ ] 14.12 Write property test for JWT claim extraction round-trip
    - **Property 12: JWT claim extraction round-trip**
    - For any valid JWT with `sub` claim, auth dependency extracts `external_id` equal to `sub`
    - **Validates: Requirements 13.3**

- [ ] 15. Property-based tests — Frontend (fast-check)
  - [ ] 15.1 Write property test for ApiClient request construction
    - **Property 13: ApiClient request construction**
    - For any method and URL path, assert fetch URL is `${baseUrl}/api/v1${url}`, headers include `Authorization` and `X-Workspace-Id`, `Content-Type` only on POST/PUT
    - **Validates: Requirements 7.2, 7.3, 7.4, 7.5**

  - [ ] 15.2 Write property test for ApiClient response mapping
    - **Property 14: ApiClient response mapping**
    - For any backend response, assert 2xx → `success: true` with correct data/message/meta, 4xx/5xx → `success: false` with error message
    - **Validates: Requirements 7.6, 7.7**

  - [ ] 15.3 Write property test for store create appends to data array
    - **Property 15: Store create appends to data array**
    - For any valid item, after `create` with `success: true` response, store `data.length` increases by 1 and contains the item
    - **Validates: Requirements 8.4**

  - [ ] 15.4 Write property test for store update merges into data array
    - **Property 16: Store update merges into data array**
    - For any existing item and partial update, after `update` with `success: true`, the item in `data` reflects merged fields
    - **Validates: Requirements 8.5**

  - [ ] 15.5 Write property test for store remove deletes from data array
    - **Property 17: Store remove deletes from data array**
    - For any item in `data`, after `remove` with success, item is gone and `data.length` decreases by 1
    - **Validates: Requirements 8.6**

  - [ ] 15.6 Write property test for store error handling
    - **Property 18: Store error handling**
    - For any `success: false` response, store sets `error` to message and `loading` to false; for success with `meta`, store sets `meta`
    - **Validates: Requirements 8.7, 8.8**

- [x] 16. Final checkpoint — Full integration
  - Ensure all tests pass (backend pytest + frontend vitest --run), the app starts end-to-end, and stores communicate with the backend through the real API client. Ask the user if questions arise.

## Notes

- **Docker Environment**: The project runs in Docker containers. All commands (migrations, tests, server) should be executed inside the Docker container, NOT from WSL directly. Use `docker compose exec backend ...` or equivalent. Database host is the Docker service name (e.g., `postgres`), not `localhost`.
- Tasks marked with `*` are optional and can be skipped for faster MVP delivery
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at each layer boundary
- Property tests validate universal correctness properties from the design document
- The managerial pattern (plug in/plug out) applies to ALL modules — verify each new module is self-contained and registered via the dynamic registry
- Backend uses Python (FastAPI + SQLAlchemy + Pydantic v2 + Hypothesis)
- Frontend uses TypeScript (Next.js + Zustand + fetch API + fast-check)
