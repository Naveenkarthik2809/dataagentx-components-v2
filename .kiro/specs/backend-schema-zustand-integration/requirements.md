# Requirements Document

## Introduction

This feature implements the full backend database schema (24 tables per SCHEMA_PLAN.md), exposes FastAPI endpoints for all resources, and integrates the frontend Zustand stores with the real backend API — replacing the current mock client. The system uses FastAPI with SQLAlchemy ORM and PostgreSQL, UUID v7 primary keys, multi-tenant workspace isolation, soft delete, and JSONB document columns. The frontend maintains its existing store interface (BaseStoreState/BaseStoreActions) so UI components require no changes.

## Glossary

- **Backend**: The FastAPI application located at `backend/`, serving the `/api/v1/` namespace
- **Store**: A Zustand state management store in the Next.js frontend that holds domain data and exposes CRUD actions
- **ApiClient**: The TypeScript interface (`get`, `post`, `put`, `delete`) that both MockApiClient and the real client implement
- **ApiEnvelope**: The standard response wrapper `{ success, data, message, meta? }` shared between frontend and backend
- **Workspace**: The multi-tenant isolation boundary; every table (except append-only logs) carries a `workspace_id` foreign key
- **Soft_Delete**: A deletion pattern where rows are marked with a non-null `deleted_at` timestamp rather than physically removed
- **UUID_v7**: Time-sortable UUID variant used as primary key on all tables
- **JSONB_Column**: A PostgreSQL JSONB field storing structured document data (e.g., `settings`, `drafts[]`, `objects[]`)
- **EnvelopeMiddleware**: The FastAPI middleware/response model that wraps all API responses in the standardized envelope format
- **Cursor_Pagination**: Pagination using an opaque cursor token for efficient traversal of large datasets
- **Base_Model**: An abstract SQLAlchemy model providing the common columns (`id`, `workspace_id`, `created_at`, `updated_at`, `created_by`, `updated_by`, `deleted_at`)
- **Router**: A FastAPI APIRouter that groups related endpoints for a single resource domain
- **Pydantic_Schema**: A Pydantic BaseModel class that validates input and serializes output for a resource

## Requirements

### Requirement 1: Abstract Base Model

**User Story:** As a backend developer, I want a reusable abstract base model with all common columns, so that every table follows the architecture rules without duplication.

#### Acceptance Criteria

1. THE Base_Model SHALL provide `id` (UUID v7 primary key), `workspace_id` (FK to workspaces), `created_at`, `updated_at`, `created_by`, `updated_by`, and `deleted_at` columns as a SQLAlchemy declarative mixin
2. THE Base_Model SHALL use UUID v7 as the default value for the `id` column
3. THE Base_Model SHALL define `deleted_at` as a nullable timestamp column defaulting to null
4. THE Base_Model SHALL define a default query scope (via a class method or event listener) that filters out rows where `deleted_at IS NOT NULL`
5. THE Base_Model SHALL provide a `soft_delete` method that sets `deleted_at` to the current timestamp instead of physically deleting the row
6. WHEN a model inherits from Base_Model, THE Backend SHALL automatically scope all default queries to the active workspace using `workspace_id`

### Requirement 2: Backend SQLAlchemy Models for All 24 Tables

**User Story:** As a backend developer, I want SQLAlchemy models for all 24 tables matching SCHEMA_PLAN.md exactly, so that the database schema supports the full application.

#### Acceptance Criteria

1. THE Backend SHALL define SQLAlchemy models for all 24 tables specified in SCHEMA_PLAN.md: workspaces, users, roles, user_roles, projects, connections, data_sources, destinations, transfer_runs, pipelines, agents, webhook_deliveries, ai_models, semantic_models, domain_models, policies, operations, notifications, reports, contracts, audit_logs, billing, schema_lineage, status_history
2. WHEN a table definition in SCHEMA_PLAN.md specifies CHECK constraints, THE Backend SHALL enforce those constraints using SQLAlchemy CheckConstraint or column-level validators
3. WHEN a table definition specifies JSONB columns, THE Backend SHALL use `sqlalchemy.dialects.postgresql.JSONB` with appropriate default values matching the documented shapes
4. WHEN a table definition specifies UNIQUE constraints, THE Backend SHALL define those constraints using SQLAlchemy UniqueConstraint in the table arguments
5. THE Backend SHALL define database indexes matching those specified in SCHEMA_PLAN.md, including partial indexes with `WHERE deleted_at IS NULL` conditions using `Index(..., postgresql_where=...)`
6. THE Backend SHALL organize models into modules by domain: workspaces module (tables 01-04), data module (tables 05-09), pipelines module (table 10), agents module (tables 11-12), ai_models module (table 13), models module (tables 14-15), rules module (table 16), operations module (tables 17-18), reports module (tables 19-20), and core/admin tables (21-24) in appropriate modules
7. THE Backend SHALL define `audit_logs` and `status_history` as append-only models without `updated_at` or `deleted_at` columns

### Requirement 3: Pydantic Schemas for All Models

**User Story:** As a backend developer, I want Pydantic schemas for each model with proper validation, so that API input is validated and output is consistently formatted.

#### Acceptance Criteria

1. THE Backend SHALL provide Pydantic BaseModel schemas (create, update, and response variants) for each of the 24 resources
2. WHEN a schema receives input with JSONB fields, THE Pydantic_Schema SHALL validate the structure matches the documented JSONB shape for that column
3. THE Pydantic_Schema SHALL mark `id`, `created_at`, `updated_at`, `created_by`, `updated_by`, and `deleted_at` as response-only fields excluded from create/update schemas
4. THE Pydantic_Schema SHALL automatically set `created_by` and `updated_by` from the authenticated user context via dependency injection
5. WHEN a schema receives a `workspace_id` that does not match the request workspace context, THE Pydantic_Schema SHALL reject the request with a validation error
6. THE Pydantic_Schema SHALL expose nested JSONB data as structured Pydantic sub-models rather than raw JSON strings

### Requirement 4: FastAPI Router Endpoints with CRUD Operations

**User Story:** As a backend developer, I want FastAPI routers for all resources with standard CRUD plus custom actions, so that the frontend can perform all operations through the API.

#### Acceptance Criteria

1. THE Backend SHALL provide an APIRouter for each resource with list, create, retrieve, update, and delete endpoint functions
2. WHEN a router receives a list request, THE Router SHALL filter results by the workspace_id from the request context (extracted via dependency injection)
3. WHEN a router receives a delete request, THE Router SHALL perform a soft delete by setting `deleted_at` rather than physically deleting the row
4. THE Backend SHALL expose custom action endpoints as documented in SCHEMA_PLAN.md section 5: `POST /connections/{id}/test`, `GET /connections/{id}/discover-schema`, `POST /sources/{id}/sync`, `POST /pipelines/{id}/publish`, `POST /pipelines/{id}/execute`, `POST /agents/{id}/run`, `POST /agents/{id}/rag/{rid}/reindex`, `PUT /operations/alerts/{id}/acknowledge`, `PUT /operations/alerts/{id}/resolve`, `PUT /notifications/{id}/read`, `PUT /notifications/read-all`, `POST /reports/{id}/run`, `POST /contracts/{id}/validate`, `GET /billing/usage`
5. THE Backend SHALL include all routers in the FastAPI application under the `/api/v1/` prefix using `app.include_router`
6. WHEN a router handles `audit_logs`, THE Router SHALL only expose list and retrieve endpoints (no create, update, or delete)

### Requirement 5: Cursor-Based Pagination

**User Story:** As a backend developer, I want cursor-based pagination as the default with offset fallback, so that large datasets are traversed efficiently.

#### Acceptance Criteria

1. THE Backend SHALL implement a cursor-based pagination dependency that uses `id` (UUID v7, time-sortable) as the cursor field
2. WHEN a list request includes a `cursor` query parameter, THE Backend SHALL return results after the specified cursor position
3. WHEN a list request does not include a `cursor` query parameter, THE Backend SHALL return results from the beginning
4. THE Backend SHALL include `next_cursor` and `previous_cursor` in the pagination metadata
5. WHEN a list request includes `page` and `page_size` query parameters instead of `cursor`, THE Backend SHALL fall back to offset-based pagination
6. THE Backend SHALL return pagination metadata in the `meta` field of the API envelope: `totalCount`, `totalPages`, `currentPage`, `pageSize` for offset mode, or `nextCursor`, `previousCursor`, `pageSize` for cursor mode

### Requirement 6: Multi-Tenant Workspace Scoping

**User Story:** As a platform operator, I want all API queries scoped to the requesting workspace, so that tenants cannot access each other's data.

#### Acceptance Criteria

1. THE Backend SHALL extract the workspace_id from the `X-Workspace-Id` request header or the authenticated user's active workspace via a FastAPI dependency
2. WHEN a request does not include a valid workspace_id, THE Backend SHALL return a 400 error with a descriptive message
3. THE Backend SHALL apply workspace_id filtering to all database queries (list, retrieve, update, delete) automatically via a reusable dependency or service layer
4. WHEN a user attempts to access a resource belonging to a different workspace, THE Backend SHALL return a 404 response (not 403, to avoid information leakage)
5. THE Backend SHALL validate that the authenticated user is a member of the requested workspace before processing any request

### Requirement 7: Real API Client Implementation

**User Story:** As a frontend developer, I want a real API client that implements the existing ApiClient interface, so that stores can communicate with the backend without changing their contract.

#### Acceptance Criteria

1. THE ApiClient SHALL implement the same `ApiClient` interface as MockApiClient: `get<T>`, `post<T>`, `put<T>`, `delete<T>` methods returning `Promise<ApiEnvelope<T>>`
2. THE ApiClient SHALL prefix all request URLs with the backend base URL and `/api/v1/` path
3. THE ApiClient SHALL include the `Authorization: Bearer <token>` header on all requests
4. THE ApiClient SHALL include the `X-Workspace-Id` header on all requests using the current workspace context
5. THE ApiClient SHALL include `Content-Type: application/json` header on POST and PUT requests
6. WHEN the backend returns an error response (HTTP 4xx or 5xx), THE ApiClient SHALL map it to an `ApiEnvelope` with `success: false` and the error message
7. WHEN the backend returns a successful response, THE ApiClient SHALL extract the `data`, `message`, and `meta` fields from the envelope and return them as an `ApiEnvelope<T>`
8. IF a request fails due to a network error, THEN THE ApiClient SHALL return an `ApiEnvelope` with `success: false` and a descriptive error message
9. WHEN the backend returns a 401 response, THE ApiClient SHALL trigger a token refresh flow or redirect to login

### Requirement 8: Zustand Store Integration with Real API Client

**User Story:** As a frontend developer, I want all Zustand stores to use the real API client instead of the mock client, so that the application communicates with the actual backend.

#### Acceptance Criteria

1. THE Store SHALL import and use the real ApiClient instance instead of `mockClient` for all API operations
2. THE Store SHALL maintain the same `BaseStoreState<T>` and `BaseStoreActions<T>` interface so that UI components require no changes
3. WHEN a store's `fetch` action is called, THE Store SHALL pass filter and pagination parameters to the ApiClient `get` method
4. WHEN a store's `create` action is called, THE Store SHALL send the item payload via the ApiClient `post` method and append the returned data to the store's `data` array
5. WHEN a store's `update` action is called, THE Store SHALL send the partial update via the ApiClient `put` method and merge the returned data into the store's `data` array
6. WHEN a store's `remove` action is called, THE Store SHALL call the ApiClient `delete` method and remove the item from the store's `data` array
7. WHEN an API call returns `success: false`, THE Store SHALL set the `error` field with the response message and set `loading` to false
8. THE Store SHALL set `meta` from the API response's pagination metadata when available
9. THE Store SHALL remove all imports from `@/lib/mock/generators` and seed data initialization

### Requirement 9: API URL Routing Configuration

**User Story:** As a backend developer, I want all API endpoints registered under `/api/v1/` with FastAPI routers, so that the URL structure matches the documented API coverage.

#### Acceptance Criteria

1. THE Backend SHALL use FastAPI APIRouter instances to organize endpoints by resource domain
2. THE Backend SHALL expose endpoints at the paths documented in SCHEMA_PLAN.md section 5 (API Endpoint Coverage)
3. THE Backend SHALL namespace all API URLs under `/api/v1/` by including routers with the appropriate prefix
4. WHEN a new router is added, THE Backend SHALL include it in the application without modifying the root application setup pattern
5. THE Backend SHALL support nested resource URLs where documented: `/sources/{id}/objects`, `/agents/{id}/webhook-deliveries`, `/workspaces/{id}/members`

### Requirement 10: API Envelope Consistency

**User Story:** As a frontend developer, I want all backend responses to follow the same envelope format, so that the frontend ApiClient can parse responses uniformly.

#### Acceptance Criteria

1. THE EnvelopeMiddleware SHALL wrap all successful responses in `{ success: true, data: <payload>, message: "Success", meta: <pagination|null> }`
2. THE EnvelopeMiddleware SHALL wrap all error responses in `{ success: false, data: null, message: <error_description>, meta: null }`
3. WHEN a response includes pagination metadata, THE EnvelopeMiddleware SHALL include it in the `meta` field with keys matching the frontend `PaginationMeta` interface: `totalCount`, `totalPages`, `currentPage`, `pageSize`
4. THE EnvelopeMiddleware SHALL include a `requestId` (UUID) and `timestamp` (ISO 8601) in every response envelope
5. WHEN Pydantic validation fails, THE EnvelopeMiddleware SHALL format field-level errors in the `data` field as `{ field: message }` pairs

### Requirement 11: Soft Delete Filtering

**User Story:** As a backend developer, I want soft-deleted records excluded from all default queries, so that deleted data is hidden without physical removal.

#### Acceptance Criteria

1. THE Backend SHALL define a query helper or SQLAlchemy event that adds `WHERE deleted_at IS NULL` to all default queries
2. WHEN a router performs a list or retrieve operation, THE Backend SHALL use the soft-delete-aware query scope by default
3. WHEN a router performs a delete operation, THE Backend SHALL set `deleted_at = now()` and `updated_by = current_user` instead of calling `session.delete()`
4. THE Backend SHALL provide an `include_deleted` query parameter that, when set to `true` by an admin user, includes soft-deleted records in list responses
5. THE Backend SHALL define partial indexes with `WHERE deleted_at IS NULL` on all indexed columns as specified in SCHEMA_PLAN.md

### Requirement 12: JSONB Field Validation

**User Story:** As a backend developer, I want JSONB fields validated against their documented shapes, so that invalid document structures are rejected at the API layer.

#### Acceptance Criteria

1. WHEN a request includes a JSONB field, THE Pydantic_Schema SHALL validate the structure against the documented shape in SCHEMA_PLAN.md
2. IF a JSONB field contains an array of objects (e.g., `resources[]`, `drafts[]`, `rules[]`), THEN THE Pydantic_Schema SHALL validate each element in the array
3. IF a JSONB field contains nested objects (e.g., `settings.limits`), THEN THE Pydantic_Schema SHALL validate the nested structure
4. WHEN validation fails for a JSONB field, THE Pydantic_Schema SHALL return a descriptive error indicating which nested path is invalid
5. THE Backend SHALL use Pydantic nested models or custom validators for complex JSONB shapes (connections.auth_method, pipelines.drafts, agents.prompts/tools/rag_contexts)

### Requirement 13: Authentication Integration

**User Story:** As a backend developer, I want the API to authenticate requests using JWT tokens from Keycloak, so that only authorized users can access resources.

#### Acceptance Criteria

1. THE Backend SHALL validate the `Authorization: Bearer <token>` header on all API requests except health checks and OpenAPI schema endpoints using a FastAPI dependency
2. WHEN a token is invalid or expired, THE Backend SHALL return a 401 response with `success: false`
3. THE Backend SHALL extract the user identity (external_id) from the validated JWT claims
4. THE Backend SHALL resolve the user's workspace memberships and roles from the `user_roles` table for permission checks
5. IF a request targets a resource requiring specific permissions, THEN THE Backend SHALL check the user's role permissions before processing via a dependency

### Requirement 14: Custom Action Endpoints

**User Story:** As a frontend developer, I want custom action endpoints (test connection, sync, execute pipeline, etc.), so that domain-specific operations are available through the API.

#### Acceptance Criteria

1. WHEN `POST /connections/{id}/test` is called, THE Backend SHALL attempt a connection test and return the result with status and latency
2. WHEN `GET /connections/{id}/discover-schema` is called, THE Backend SHALL return the discovered schema objects from the connected source
3. WHEN `POST /sources/{id}/sync` is called, THE Backend SHALL initiate a data sync and return the created transfer_run record
4. WHEN `POST /pipelines/{id}/execute` is called, THE Backend SHALL create a transfer_run with `runner_type='pipeline'` and initiate execution
5. WHEN `POST /pipelines/{id}/publish` is called, THE Backend SHALL update the pipeline draft status to 'published'
6. WHEN `POST /agents/{id}/run` is called, THE Backend SHALL create a transfer_run with `runner_type='agent'` and initiate the agent execution
7. WHEN `POST /reports/{id}/run` is called, THE Backend SHALL execute the report query and update the `data_cache` and `last_run_at` fields
8. WHEN `POST /contracts/{id}/validate` is called, THE Backend SHALL run the contract checks and update the `sla_actual` and `status` fields
9. WHEN `PUT /notifications/{id}/read` is called, THE Backend SHALL set `read_at` to the current timestamp
10. WHEN `PUT /notifications/read-all` is called, THE Backend SHALL set `read_at` on all unread notifications for the current user in the current workspace

### Requirement 15: Frontend API Client Configuration

**User Story:** As a frontend developer, I want the API client configurable via environment variables, so that different environments (dev, staging, prod) connect to the correct backend.

#### Acceptance Criteria

1. THE ApiClient SHALL read the backend base URL from the `NEXT_PUBLIC_API_BASE_URL` environment variable
2. WHEN `NEXT_PUBLIC_API_BASE_URL` is not set, THE ApiClient SHALL default to `http://localhost:8000`
3. THE ApiClient SHALL support request timeout configuration via `NEXT_PUBLIC_API_TIMEOUT_MS` environment variable, defaulting to 30000ms
4. THE ApiClient SHALL provide a singleton instance exported as `apiClient` for use by all stores
5. THE ApiClient SHALL support request interceptors for adding auth tokens and workspace headers dynamically
