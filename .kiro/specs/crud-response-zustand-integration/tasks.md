# Implementation Plan: CRUD Response & Zustand Integration

## Overview

Standardize full-stack CRUD integration across backend routers (response helpers, GenericCRUDService, Pydantic schemas) and frontend Zustand stores (BaseStoreActions pattern, correct API paths, real API calls). Implementation is ordered backend-first, then frontend stores, to ensure endpoints are correct before wiring up the UI layer.

## Tasks

- [x] 1. Backend: Workspace Pydantic schemas + router refactor + response helper adoption
  - [x] 1.1 Update workspace Pydantic schemas (WorkspaceCreate, WorkspaceUpdate, WorkspaceResponse)
    - Ensure `WorkspaceCreate` has required `name` and `slug`, optional `description` and `settings`
    - Ensure `WorkspaceUpdate` has all fields optional for partial updates
    - Ensure `WorkspaceResponse` serializes `id`, `name`, `slug`, `description`, `owner_id`, `created_at`, `updated_at`
    - Remove server-managed fields (`plan`, `status`, `member_count`) from `WorkspaceCreate`
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 1.2 Refactor workspace router to use GenericCRUDService and response helpers
    - Import `success_response`, `error_response` from `app.core.response`
    - Instantiate `GenericCRUDService(Workspace)` at module level
    - Implement `GET /workspaces` with pagination using `success_response`
    - Implement `GET /workspaces/{id}` using `success_response`
    - Implement `POST /workspaces` with `WorkspaceCreate` body, return 201 via `success_response`
    - Implement `PUT /workspaces/{id}` with `WorkspaceUpdate` body via `success_response`
    - Implement `DELETE /workspaces/{id}` with soft-delete, return 204
    - Ensure route ordering: `/me` and `/provision` registered before `/{id}`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7, 1.8, 7.1, 7.2, 7.3, 7.4, 11.1_

  - [x] 1.3 Wrap legacy workspace endpoints (`/me`, `/provision`) with response helpers
    - Refactor `/me` endpoint to return data via `success_response`
    - Refactor `/provision` endpoint to return data via `success_response` with status 201
    - Wrap exception handling with `error_response`
    - _Requirements: 1.6, 3.1, 3.2, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [x]* 1.4 Write unit tests for workspace router CRUD endpoints
    - Test create with valid payload returns 201 with envelope
    - Test create with invalid payload returns 422
    - Test get by ID returns envelope with workspace data
    - Test get non-existent ID returns 404
    - Test update with partial payload returns 200
    - Test delete returns 204 and soft-deletes
    - Test list returns paginated envelope
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7, 2.4_

- [x] 2. Backend: JsonbSubEntityService + agent sub-entity endpoints
  - [x] 2.1 Create `JsonbSubEntityService` in `backend/app/services/jsonb_sub_entity.py`
    - Implement `_get_parent` method with workspace-scoped lookup and soft-delete filter
    - Implement `list` method returning the JSONB array
    - Implement `create` method that appends with UUID assignment
    - Implement `update` method that modifies targeted item by ID
    - Implement `delete` method that filters item from array
    - Raise 404 for missing parent or missing sub-entity
    - _Requirements: 9.1, 9.2, 9.3, 9.5, 9.6, 9.7, 9.9, 9.10, 9.11, 9.13, 9.14, 9.15_

  - [x] 2.2 Add agent sub-entity endpoints to agents router
    - Instantiate `JsonbSubEntityService(Agent, "tools")`, `JsonbSubEntityService(Agent, "prompts")`, `JsonbSubEntityService(Agent, "rag_contexts")`
    - Add `GET/POST /agents/{id}/tools`, `PUT/DELETE /agents/{id}/tools/{tool_id}`
    - Add `GET/POST /agents/{id}/prompts`, `PUT/DELETE /agents/{id}/prompts/{prompt_id}`
    - Add `GET/POST /agents/{id}/rag-contexts`, `PUT/DELETE /agents/{id}/rag-contexts/{context_id}`
    - All endpoints use `success_response` / 204 pattern
    - _Requirements: 9.1–9.15_

  - [x]* 2.3 Write unit tests for JsonbSubEntityService
    - Test create appends item with UUID to array
    - Test update modifies only targeted item, preserves array length
    - Test delete reduces array length by one
    - Test 404 on missing parent
    - Test 404 on missing sub-entity ID
    - _Requirements: 9.1, 9.2, 9.3, 9.13, 9.14, 9.15_

- [x] 3. Backend: Refactor all remaining routers to use `success_response` / `error_response`
  - [x] 3.1 Refactor agents router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap `list_agents` to return `success_response(data=items, meta=meta.to_dict())`
    - Wrap `get_agent` to return `success_response(data=agent)`
    - Wrap `create_agent` to return `success_response(data=agent, status_code=201)`
    - Wrap `update_agent` to return `success_response(data=agent)`
    - Keep `delete_agent` as 204 (no body)
    - Wrap custom actions (`run`, `reindex_rag`) in `success_response`
    - Remove `response_model` annotations (envelope replaces Pydantic serialization)
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.2 Refactor pipelines router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap custom actions (`publish`, `execute`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.3 Refactor data_endpoints router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap custom actions (`sync`, `get_objects`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.4 Refactor connections router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap custom actions (`test`, `discover-schema`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.5 Refactor operations router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap alert actions (`acknowledge`, `resolve`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.6 Refactor notifications router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap custom actions (`mark_read`, `mark_all_read`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.7 Refactor projects router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.8 Refactor policies router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.9 Refactor contracts router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap custom action (`validate`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.10 Refactor reports router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap custom action (`run`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.11 Refactor semantic_models router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap sub-resource PUT endpoints (tables, mappings, relations, rules, metrics, security) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.12 Refactor domain_models router to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD endpoints with `success_response` / 204 pattern
    - Wrap sub-resource PUT endpoints (entities, events, rules) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.13 Refactor remaining routers (billing, users, schema_lineage, ai_models, audit_logs, transfer_runs, agent_webhook_deliveries) to wrap responses in envelope
    - Import `success_response` from `app.core.response`
    - Wrap all CRUD/list/get endpoints with `success_response` / 204 pattern
    - Wrap custom actions (billing `/usage`, schema_lineage `/versions`) in `success_response`
    - Remove `response_model` annotations
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 11.1_

  - [x] 3.14 Update transfer_runs router to add `runner_type` filter
    - Add optional `runner_type: str | None = Query(None)` parameter to list endpoint
    - Apply `.filter(TransferRun.runner_type == runner_type)` when parameter is provided
    - Wrap response in `success_response` with pagination meta
    - _Requirements: 14.6, 14.7, 14.8_

- [x] 4. Checkpoint — Backend complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Frontend: Store path corrections (data-sources, destinations, connectors, operations)
  - [x] 5.1 Fix `data-sources-store.ts` to call `/data-endpoints?direction=source`
    - Update `fetch` to pass `direction=source` query param to `/data-endpoints`
    - Update `create`, `update`, `remove` to use `/data-endpoints` base path
    - Standardize error handling (set `error` state on failure)
    - _Requirements: 8.1, 8.4, 6.1, 6.2, 6.3_

  - [x] 5.2 Fix `destinations-store.ts` to call `/data-endpoints?direction=destination`
    - Update `fetch` to pass `direction=destination` query param to `/data-endpoints`
    - Update `create`, `update`, `remove` to use `/data-endpoints` base path
    - Standardize error handling
    - _Requirements: 8.2, 8.4, 6.1, 6.2, 6.3_

  - [x] 5.3 Fix `connectors-store.ts` to call `/connections`
    - Update all CRUD actions to use `/connections` endpoint
    - Standardize error handling
    - _Requirements: 8.3, 8.4, 6.1, 6.2, 6.3_

  - [x] 5.4 Fix `operations-store.ts` to call `/operations`
    - Update `fetch` to call `/operations` instead of `/operations/alerts`
    - Standardize error handling
    - _Requirements: 6.7, 8.4, 6.1, 6.2, 6.3_

- [x] 6. Frontend: Tools and prompts store path corrections
  - [x] 6.1 Refactor `tools-store.ts` to use agent sub-resource endpoints
    - Accept `agentId` parameter in `fetch`, `create`, `update`, `remove`
    - Update `fetch` to call `GET /agents/{agentId}/tools`
    - Update `create` to call `POST /agents/{agentId}/tools`
    - Update `update` to call `PUT /agents/{agentId}/tools/{id}`
    - Update `remove` to call `DELETE /agents/{agentId}/tools/{id}`
    - Standardize error handling
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.9_

  - [x] 6.2 Refactor `prompts-store.ts` to use agent sub-resource endpoints
    - Accept `agentId` parameter in `fetch`, `create`, `update`, `remove`
    - Update `fetch` to call `GET /agents/{agentId}/prompts`
    - Update `create` to call `POST /agents/{agentId}/prompts`
    - Update `update` to call `PUT /agents/{agentId}/prompts/{id}`
    - Update `remove` to call `DELETE /agents/{agentId}/prompts/{id}`
    - Standardize error handling
    - _Requirements: 10.5, 10.6, 10.7, 10.8, 10.10_

- [x] 7. Frontend: Semantic model store API integration
  - [x] 7.1 Refactor `semantic-model-store.ts` core CRUD to use real API calls
    - Replace local-only `fetch` with `GET /semantic-models`
    - Replace local-only `create` with `POST /semantic-models` (remove local ID generation)
    - Replace local-only `update` with `PUT /semantic-models/{id}`
    - Replace local-only `remove` with `DELETE /semantic-models/{id}`
    - Implement standard loading/error state lifecycle
    - Preserve wizard UI state locally (wizardActive, wizardStep, etc.)
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.11, 12.12, 12.13_

  - [x] 7.2 Add semantic model sub-resource save actions
    - Implement `saveTables` calling `PUT /semantic-models/{id}/tables`
    - Implement `saveMappings` calling `PUT /semantic-models/{id}/mappings`
    - Implement `saveRelations` calling `PUT /semantic-models/{id}/relations`
    - Implement `saveMetrics` calling `PUT /semantic-models/{id}/metrics`
    - Implement `saveRules` calling `PUT /semantic-models/{id}/rules`
    - Implement `saveSecurity` calling `PUT /semantic-models/{id}/security`
    - Each action sets loading/error state appropriately
    - _Requirements: 12.5, 12.6, 12.7, 12.8, 12.9, 12.10_

- [x] 8. Frontend: Domain modeler store API integration
  - [x] 8.1 Refactor `domain-modeler-store.ts` core CRUD to use real API calls
    - Replace local-only `fetch` with `GET /domain-models`
    - Replace local-only `create` with `POST /domain-models` (remove local ID generation)
    - Replace local-only `update` with `PUT /domain-models/{id}`
    - Replace local-only `remove` with `DELETE /domain-models/{id}`
    - Implement standard loading/error state lifecycle
    - Preserve builder UI state locally (activeTab, eventBuilderStep, etc.)
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.8, 13.9, 13.10_

  - [x] 8.2 Add domain model sub-resource save actions
    - Implement `saveEntities` calling `PUT /domain-models/{id}/entities`
    - Implement `saveEvents` calling `PUT /domain-models/{id}/events`
    - Implement `saveRules` calling `PUT /domain-models/{id}/rules`
    - Each action sets loading/error state appropriately
    - _Requirements: 13.5, 13.6, 13.7_

- [x] 9. Frontend: Agent runs store read-only refactor
  - [x] 9.1 Refactor `agent-runs-store.ts` to read-only with correct endpoint
    - Update `fetch` to call `GET /transfer-runs` with `runner_type=agent` query param
    - Support optional `status` filter query parameter
    - Remove `create` and `update` actions entirely
    - Retain `remove` as cancel operation calling `DELETE /transfer-runs/{id}`
    - Implement `setSelected` and `reset` actions
    - Implement standard loading/error state lifecycle
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10_

- [x] 10. Checkpoint — Store path corrections and API integrations complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Frontend: Missing stores creation
  - [x] 11.1 Create `notifications-store.ts` with BaseStoreActions pattern
    - Implement full CRUD calling `/notifications` endpoints
    - Follow standard loading/error state lifecycle
    - _Requirements: 5.1_

  - [x] 11.2 Create `policies-store.ts` with BaseStoreActions pattern
    - Implement full CRUD calling `/policies` endpoints
    - Follow standard loading/error state lifecycle
    - _Requirements: 5.2_

  - [x] 11.3 Create `schema-lineage-store.ts` with BaseStoreActions pattern
    - Implement full CRUD calling `/schema-lineage` endpoints
    - Follow standard loading/error state lifecycle
    - _Requirements: 5.3_

  - [x] 11.4 Create `contracts-store.ts` with BaseStoreActions pattern
    - Implement full CRUD calling `/contracts` endpoints
    - Follow standard loading/error state lifecycle
    - _Requirements: 5.4_

  - [x] 11.5 Create `data-endpoints-store.ts` with BaseStoreActions pattern
    - Implement full CRUD calling `/data-endpoints` endpoints
    - Follow standard loading/error state lifecycle
    - _Requirements: 5.5_

  - [x] 11.6 Create `users-store.ts` with BaseStoreActions pattern
    - Implement full CRUD calling `/users` endpoints
    - Follow standard loading/error state lifecycle
    - _Requirements: 5.6_

- [x] 12. Frontend: Workspace Zustand store standardization
  - [x] 12.1 Extend `workspace-store.ts` with BaseStoreActions CRUD
    - Add `fetch` action calling `GET /workspaces`
    - Add `create` action calling `POST /workspaces`
    - Add `update` action calling `PUT /workspaces/{id}`
    - Add `remove` action calling `DELETE /workspaces/{id}`
    - Add `setSelected` and `reset` actions
    - Preserve existing `fetchWorkspaces`, `provisionWorkspace`, `setActiveWorkspace` logic
    - Implement standard loading/error state lifecycle
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [x] 13. Frontend: Existing store error handling standardization
  - [x] 13.1 Audit and fix error handling in all existing stores
    - Ensure every `fetch` sets `loading: true, error: null` before call
    - Ensure every `fetch` sets `loading: false` after completion (success or failure)
    - Ensure every `create` appends server-returned item to `data` array
    - Ensure every `update` replaces matching item in `data` array
    - Ensure every `remove` filters item from `data` and clears `selectedItem` if matched
    - Ensure no store silently swallows errors — all set `error` state on failure
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [x] 14. Final checkpoint — All stores standardized
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Backend tasks (1–3) have no frontend dependencies and should be completed first
- Task 3 (router envelope refactoring) subtasks are independent and can be parallelized
- Frontend store tasks (5–13) depend on backend endpoints being correct
- Group F (missing stores, task 11) can be parallelized since each store is independent
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["1.3", "2.2", "3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "3.11", "3.12", "3.13", "3.14"] },
    { "id": 3, "tasks": ["1.4", "2.3"] },
    { "id": 4, "tasks": ["5.1", "5.2", "5.3", "5.4", "6.1", "6.2"] },
    { "id": 5, "tasks": ["7.1", "8.1", "9.1", "11.1", "11.2", "11.3", "11.4", "11.5", "11.6"] },
    { "id": 6, "tasks": ["7.2", "8.2", "12.1"] },
    { "id": 7, "tasks": ["13.1"] }
  ]
}
```
