# Requirements Document

## Introduction

This feature standardizes the full-stack CRUD integration across the DataAgentX platform. It ensures every backend router uses the response.py helpers consistently, fills missing Create/Update/Delete endpoints for the workspaces router, adds JSONB sub-entity CRUD endpoints for agents (tools, prompts, rag_contexts), corrects frontend store API path mismatches, and standardizes all frontend Zustand stores to follow the BaseStoreActions pattern with real API client calls. Missing Pydantic schemas and frontend stores are created for entities that lack them. Additionally, it integrates the semantic-model-store, domain-modeler-store, and agent-runs-store with their corresponding backend API endpoints, replacing local-only CRUD operations with real API calls.

## Glossary

- **Backend_Router**: A FastAPI APIRouter module that exposes HTTP endpoints for a specific entity
- **Response_Helper**: The `success_response`, `error_response`, and `validation_error_response` functions in `app/core/response.py` that produce a consistent JSON envelope
- **GenericCRUDService**: The reusable service class in `app/services/base.py` that provides workspace-scoped list, get, create, update, and soft-delete operations for any SQLAlchemy model
- **Zustand_Store**: A frontend state management store created with the Zustand library
- **BaseStoreActions_Pattern**: The standard interface (`fetch`, `create`, `update`, `remove`, `setSelected`, `reset`) defined in `frontend/stores/types.ts` that every entity store implements
- **RealApiClient**: The singleton `apiClient` instance in `frontend/lib/api/client.ts` that makes authenticated HTTP requests to the backend
- **Pydantic_Schema**: A Pydantic BaseModel class used for request validation (Create/Update) or response serialization (Response)
- **API_Envelope**: The standard response format `{ success, data, message, meta }` returned by all backend endpoints
- **Workspace_Router**: The backend router at `backend/app/routers/workspaces.py` that handles workspace CRUD operations
- **Agents_Router**: The backend router at `backend/app/routers/agents.py` that handles agent CRUD and sub-entity operations
- **JSONB_Sub_Entity**: A nested object stored within a JSONB array column on a parent entity (e.g., a tool object within `agents.tools`)
- **Sub_Resource_Endpoint**: A REST endpoint that operates on a JSONB array field of a parent entity using the pattern `/{parent_id}/{sub_resource}`
- **Soft_Delete**: The deletion pattern where a `deleted_at` timestamp is set rather than physically removing the record
- **Transfer_Runs_Router**: The backend router at `backend/app/routers/transfer_runs.py` that provides read-only access to run logs (runs are created by backend services, not via API)
- **Semantic_Models_Router**: The backend router at `backend/app/routers/semantic_models.py` that handles semantic model CRUD and sub-resource PUT endpoints
- **Domain_Models_Router**: The backend router at `backend/app/routers/domain_models.py` that handles domain model CRUD and sub-resource PUT endpoints
- **Semantic_Model_Store**: The frontend Zustand store at `frontend/stores/semantic-model-store.ts` that manages semantic model CRUD and wizard UI state
- **Semantic_Models_Router**: The backend router at `backend/app/routers/semantic_models.py` that exposes CRUD and sub-resource PUT endpoints for semantic models
- **Domain_Modeler_Store**: The frontend Zustand store at `frontend/stores/domain-modeler-store.ts` that manages domain model CRUD and builder UI state
- **Domain_Models_Router**: The backend router at `backend/app/routers/domain_models.py` that exposes CRUD and sub-resource PUT endpoints for domain models
- **Agent_Runs_Store**: The frontend Zustand store at `frontend/stores/agent-runs-store.ts` that manages transfer run listing and selection
- **Transfer_Runs_Router**: The backend router at `backend/app/routers/transfer_runs.py` that exposes read-only list and get endpoints for transfer runs
- **Runner_Type_Filter**: A query parameter `runner_type` used to filter transfer runs by their type (e.g., `agent`, `pipeline`)

## Requirements

### Requirement 1: Workspace Router CRUD Standardization

**User Story:** As a developer, I want the workspaces router to use GenericCRUDService and response helpers, so that workspace endpoints follow the same patterns as all other entity routers.

#### Acceptance Criteria

1. WHEN a workspace Create request is received, THE Workspace_Router SHALL create the workspace using GenericCRUDService and return the result via Response_Helper `success_response` with status code 201
2. WHEN a workspace Update request is received, THE Workspace_Router SHALL update the workspace using GenericCRUDService and return the result via Response_Helper `success_response` with status code 200
3. WHEN a workspace Delete request is received, THE Workspace_Router SHALL soft-delete the workspace using GenericCRUDService and return status code 204
4. WHEN a workspace List request is received, THE Workspace_Router SHALL return the list via Response_Helper `success_response` with pagination metadata
5. WHEN a workspace Get-by-ID request is received, THE Workspace_Router SHALL return the workspace via Response_Helper `success_response`
6. WHEN a workspace provision request is received, THE Workspace_Router SHALL return the result via Response_Helper `success_response`
7. IF a workspace is not found, THEN THE Workspace_Router SHALL return a Response_Helper `error_response` with status code 404
8. IF an unexpected error occurs during a workspace operation, THEN THE Workspace_Router SHALL return a Response_Helper `error_response` with status code 500

### Requirement 2: Workspace Router Pydantic Schemas

**User Story:** As a developer, I want Pydantic schemas for workspace Create and Update operations, so that request validation is consistent with other entity routers.

#### Acceptance Criteria

1. THE Pydantic_Schema module for workspaces SHALL define a `WorkspaceCreate` schema with required fields `name` and `slug`, and optional fields `description` and `settings`
2. THE Pydantic_Schema module for workspaces SHALL define a `WorkspaceUpdate` schema with all fields optional to support partial updates
3. THE Pydantic_Schema module for workspaces SHALL define a `WorkspaceResponse` schema that serializes workspace model fields including `id`, `name`, `slug`, `description`, `owner_id`, `created_at`, and `updated_at`
4. WHEN a workspace Create or Update request contains invalid data, THE Workspace_Router SHALL return a validation error response with status code 422

### Requirement 3: Response Helper Consistency Across All Routers

**User Story:** As a developer, I want all routers to use response.py helpers instead of raw dict returns, so that the API envelope format is guaranteed consistent across the entire backend.

#### Acceptance Criteria

1. THE Workspace_Router SHALL use `success_response` for all successful responses instead of returning raw dictionaries
2. THE Workspace_Router SHALL use `error_response` for all error responses instead of returning raw dictionaries
3. WHEN any Backend_Router returns a successful list response, THE Backend_Router SHALL include pagination metadata in the `meta` field of the API_Envelope
4. WHEN any Backend_Router returns a successful single-item response, THE Backend_Router SHALL wrap the item data in the `data` field of the API_Envelope

### Requirement 4: Workspace Zustand Store Standardization

**User Story:** As a frontend developer, I want the workspace store to implement the BaseStoreActions pattern, so that workspace state management is consistent with all other entity stores.

#### Acceptance Criteria

1. THE Zustand_Store for workspaces SHALL implement the `fetch` action that calls RealApiClient `GET /workspaces`
2. THE Zustand_Store for workspaces SHALL implement the `create` action that calls RealApiClient `POST /workspaces`
3. THE Zustand_Store for workspaces SHALL implement the `update` action that calls RealApiClient `PUT /workspaces/{id}`
4. THE Zustand_Store for workspaces SHALL implement the `remove` action that calls RealApiClient `DELETE /workspaces/{id}`
5. THE Zustand_Store for workspaces SHALL implement the `setSelected` and `reset` actions as defined by BaseStoreActions_Pattern
6. THE Zustand_Store for workspaces SHALL maintain backward compatibility with existing workspace provisioning and active workspace selection logic

### Requirement 5: Missing Frontend Stores Creation

**User Story:** As a frontend developer, I want Zustand stores for all entities that have backend CRUD endpoints, so that every entity can be managed from the frontend.

#### Acceptance Criteria

1. THE Zustand_Store for notifications SHALL implement the BaseStoreActions_Pattern calling RealApiClient endpoints at `/notifications`
2. THE Zustand_Store for policies SHALL implement the BaseStoreActions_Pattern calling RealApiClient endpoints at `/policies`
3. THE Zustand_Store for schema lineage SHALL implement the BaseStoreActions_Pattern calling RealApiClient endpoints at `/schema-lineage`
4. THE Zustand_Store for contracts SHALL implement the BaseStoreActions_Pattern calling RealApiClient endpoints at `/contracts`
5. THE Zustand_Store for data endpoints SHALL implement the BaseStoreActions_Pattern calling RealApiClient endpoints at `/data-endpoints`
6. THE Zustand_Store for users SHALL implement the BaseStoreActions_Pattern calling RealApiClient endpoints at `/users`

### Requirement 6: Existing Store Standardization

**User Story:** As a frontend developer, I want all existing stores to follow the same error handling and loading state patterns, so that UI behavior is predictable across all entity pages.

#### Acceptance Criteria

1. WHEN a `fetch` action is invoked, THE Zustand_Store SHALL set `loading` to true and `error` to null before the API call
2. WHEN a `fetch` action completes successfully, THE Zustand_Store SHALL set `loading` to false and populate `data` and `meta` from the API_Envelope
3. IF a `fetch` action fails, THEN THE Zustand_Store SHALL set `loading` to false and `error` to the error message
4. WHEN a `create` action completes successfully, THE Zustand_Store SHALL append the new item to the `data` array
5. WHEN an `update` action completes successfully, THE Zustand_Store SHALL replace the matching item in the `data` array with the updated item
6. WHEN a `remove` action completes successfully, THE Zustand_Store SHALL filter the removed item from the `data` array and clear `selectedItem` if it matches the removed ID
7. THE Zustand_Store for operations SHALL call the correct backend endpoint `/operations` instead of `/operations/alerts`

### Requirement 7: Workspace Router WorkspaceContext Integration

**User Story:** As a developer, I want the workspaces router CRUD endpoints to use WorkspaceContext dependency injection, so that workspace-scoped access control is enforced consistently.

#### Acceptance Criteria

1. WHEN a workspace Create endpoint is called, THE Workspace_Router SHALL accept a Pydantic_Schema `WorkspaceCreate` request body
2. WHEN a workspace Update endpoint is called, THE Workspace_Router SHALL accept a Pydantic_Schema `WorkspaceUpdate` request body
3. THE Workspace_Router SHALL retain the existing `/provision` and `/me` endpoints alongside the new standard CRUD endpoints
4. THE Workspace_Router SHALL use the `get_current_user` dependency for authentication on all endpoints

### Requirement 8: Frontend Store API Path Correctness

**User Story:** As a frontend developer, I want all stores to call the correct backend API paths, so that frontend-backend communication works without path mismatches.

#### Acceptance Criteria

1. THE Zustand_Store for data sources SHALL call RealApiClient endpoints at `/data-endpoints` with query parameter `direction=source`
2. THE Zustand_Store for destinations SHALL call RealApiClient endpoints at `/data-endpoints` with query parameter `direction=destination`
3. THE Zustand_Store for connectors SHALL call RealApiClient endpoints at `/connections`
4. WHEN a Zustand_Store `remove` action is invoked, THE Zustand_Store SHALL handle API errors by setting the `error` state instead of silently failing

### Requirement 9: Agent JSONB Sub-Entity CRUD Endpoints

**User Story:** As a developer, I want dedicated backend endpoints for managing JSONB sub-entities within agents (tools, prompts, rag_contexts), so that the frontend can perform CRUD operations on individual sub-items without replacing the entire array.

#### Acceptance Criteria

1. WHEN a POST request is received at `/agents/{id}/tools`, THE Agents_Router SHALL append the tool object to the agent's `tools` JSONB array and return the updated tools array via Response_Helper `success_response` with status code 201
2. WHEN a PUT request is received at `/agents/{id}/tools/{toolId}`, THE Agents_Router SHALL update the matching tool object in the agent's `tools` JSONB array and return the updated tools array via Response_Helper `success_response`
3. WHEN a DELETE request is received at `/agents/{id}/tools/{toolId}`, THE Agents_Router SHALL remove the matching tool object from the agent's `tools` JSONB array and return status code 204
4. WHEN a GET request is received at `/agents/{id}/tools`, THE Agents_Router SHALL return the agent's `tools` JSONB array via Response_Helper `success_response`
5. WHEN a POST request is received at `/agents/{id}/prompts`, THE Agents_Router SHALL append the prompt object to the agent's `prompts` JSONB array and return the updated prompts array via Response_Helper `success_response` with status code 201
6. WHEN a PUT request is received at `/agents/{id}/prompts/{promptId}`, THE Agents_Router SHALL update the matching prompt object in the agent's `prompts` JSONB array and return the updated prompts array via Response_Helper `success_response`
7. WHEN a DELETE request is received at `/agents/{id}/prompts/{promptId}`, THE Agents_Router SHALL remove the matching prompt object from the agent's `prompts` JSONB array and return status code 204
8. WHEN a GET request is received at `/agents/{id}/prompts`, THE Agents_Router SHALL return the agent's `prompts` JSONB array via Response_Helper `success_response`
9. WHEN a POST request is received at `/agents/{id}/rag-contexts`, THE Agents_Router SHALL append the RAG context object to the agent's `rag_contexts` JSONB array and return the updated rag_contexts array via Response_Helper `success_response` with status code 201
10. WHEN a PUT request is received at `/agents/{id}/rag-contexts/{contextId}`, THE Agents_Router SHALL update the matching RAG context object in the agent's `rag_contexts` JSONB array and return the updated rag_contexts array via Response_Helper `success_response`
11. WHEN a DELETE request is received at `/agents/{id}/rag-contexts/{contextId}`, THE Agents_Router SHALL remove the matching RAG context object from the agent's `rag_contexts` JSONB array and return status code 204
12. WHEN a GET request is received at `/agents/{id}/rag-contexts`, THE Agents_Router SHALL return the agent's `rag_contexts` JSONB array via Response_Helper `success_response`
13. IF the specified sub-entity ID is not found within the JSONB array, THEN THE Agents_Router SHALL return a Response_Helper `error_response` with status code 404
14. IF the parent agent is not found, THEN THE Agents_Router SHALL return a Response_Helper `error_response` with status code 404
15. WHEN a sub-entity is created, THE Agents_Router SHALL assign a unique UUID `id` field to the new sub-entity object before appending it to the array

### Requirement 10: Frontend Tools and Prompts Store Path Corrections

**User Story:** As a frontend developer, I want the tools-store and prompts-store to call the correct agent sub-resource endpoints, so that tool and prompt CRUD operations reach the backend successfully.

#### Acceptance Criteria

1. THE Zustand_Store for tools SHALL call RealApiClient `GET /agents/{agentId}/tools` for the `fetch` action instead of `/agent-tools`
2. THE Zustand_Store for tools SHALL call RealApiClient `POST /agents/{agentId}/tools` for the `create` action instead of `/agent-tools`
3. THE Zustand_Store for tools SHALL call RealApiClient `PUT /agents/{agentId}/tools/{id}` for the `update` action instead of `/agent-tools/{id}`
4. THE Zustand_Store for tools SHALL call RealApiClient `DELETE /agents/{agentId}/tools/{id}` for the `remove` action instead of `/agent-tools/{id}`
5. THE Zustand_Store for prompts SHALL call RealApiClient `GET /agents/{agentId}/prompts` for the `fetch` action instead of `/prompts`
6. THE Zustand_Store for prompts SHALL call RealApiClient `POST /agents/{agentId}/prompts` for the `create` action instead of `/prompts`
7. THE Zustand_Store for prompts SHALL call RealApiClient `PUT /agents/{agentId}/prompts/{id}` for the `update` action instead of `/prompts/{id}`
8. THE Zustand_Store for prompts SHALL call RealApiClient `DELETE /agents/{agentId}/prompts/{id}` for the `remove` action instead of `/prompts/{id}`
9. THE Zustand_Store for tools SHALL accept an `agentId` parameter in the `fetch`, `create`, `update`, and `remove` actions to construct the correct sub-resource URL
10. THE Zustand_Store for prompts SHALL accept an `agentId` parameter in the `fetch`, `create`, `update`, and `remove` actions to construct the correct sub-resource URL

### Requirement 11: Workspaces Router Response Helper Adoption

**User Story:** As a developer, I want the workspaces router to import and use response.py helpers, so that it is the last router brought into compliance with the standard API envelope pattern.

#### Acceptance Criteria

1. THE Workspace_Router SHALL import `success_response` and `error_response` from `app.core.response`
2. WHEN the Workspace_Router `/me` endpoint returns workspace data, THE Workspace_Router SHALL use `success_response` with the workspace list as the `data` parameter
3. WHEN the Workspace_Router `/provision` endpoint creates a workspace, THE Workspace_Router SHALL use `success_response` with the workspace dict as the `data` parameter and status code 201
4. WHEN the Workspace_Router `GET /{id}` endpoint returns a workspace, THE Workspace_Router SHALL use `success_response` with the workspace dict as the `data` parameter
5. WHEN the Workspace_Router `DELETE /{id}` endpoint soft-deletes a workspace, THE Workspace_Router SHALL return status code 204 with no response body
6. IF any Workspace_Router endpoint encounters an exception, THEN THE Workspace_Router SHALL use `error_response` with the error message and appropriate status code

### Requirement 12: Semantic Model Store Backend Integration

**User Story:** As a frontend developer, I want the semantic-model-store to call the `/semantic-models` backend endpoints instead of performing local-only CRUD, so that semantic model changes are persisted to the database.

#### Acceptance Criteria

1. THE Zustand_Store for semantic models SHALL call RealApiClient `GET /semantic-models` for the `fetch` action instead of operating on local state only
2. THE Zustand_Store for semantic models SHALL call RealApiClient `POST /semantic-models` for the `create` action instead of operating on local state only
3. THE Zustand_Store for semantic models SHALL call RealApiClient `PUT /semantic-models/{id}` for the `update` action instead of operating on local state only
4. THE Zustand_Store for semantic models SHALL call RealApiClient `DELETE /semantic-models/{id}` for the `remove` action instead of operating on local state only
5. THE Zustand_Store for semantic models SHALL call RealApiClient `PUT /semantic-models/{id}/tables` for updating the tables sub-resource
6. THE Zustand_Store for semantic models SHALL call RealApiClient `PUT /semantic-models/{id}/mappings` for updating the mappings sub-resource
7. THE Zustand_Store for semantic models SHALL call RealApiClient `PUT /semantic-models/{id}/relations` for updating the relations sub-resource
8. THE Zustand_Store for semantic models SHALL call RealApiClient `PUT /semantic-models/{id}/metrics` for updating the metrics sub-resource
9. THE Zustand_Store for semantic models SHALL call RealApiClient `PUT /semantic-models/{id}/rules` for updating the validation rules sub-resource
10. THE Zustand_Store for semantic models SHALL call RealApiClient `PUT /semantic-models/{id}/security` for updating the security sub-resource
11. THE Zustand_Store for semantic models SHALL follow the BaseStoreActions_Pattern for error handling and loading state management

### Requirement 13: Domain Modeler Store Backend Integration

**User Story:** As a frontend developer, I want the domain-modeler-store to call the `/domain-models` backend endpoints instead of performing local-only CRUD, so that domain model changes are persisted to the database.

#### Acceptance Criteria

1. THE Zustand_Store for domain models SHALL call RealApiClient `GET /domain-models` for the `fetch` action instead of operating on local state only
2. THE Zustand_Store for domain models SHALL call RealApiClient `POST /domain-models` for the `create` action instead of operating on local state only
3. THE Zustand_Store for domain models SHALL call RealApiClient `PUT /domain-models/{id}` for the `update` action instead of operating on local state only
4. THE Zustand_Store for domain models SHALL call RealApiClient `DELETE /domain-models/{id}` for the `remove` action instead of operating on local state only
5. THE Zustand_Store for domain models SHALL call RealApiClient `PUT /domain-models/{id}/entities` for updating the entities sub-resource
6. THE Zustand_Store for domain models SHALL call RealApiClient `PUT /domain-models/{id}/events` for updating the events sub-resource
7. THE Zustand_Store for domain models SHALL call RealApiClient `PUT /domain-models/{id}/rules` for updating the rules sub-resource
8. THE Zustand_Store for domain models SHALL follow the BaseStoreActions_Pattern for error handling and loading state management

### Requirement 14: Agent Runs Store Path Correction and Read-Only Enforcement

**User Story:** As a frontend developer, I want the agent-runs-store to call the correct backend endpoint and only perform read operations, so that it aligns with the transfer_runs table which is write-only from backend services.

#### Acceptance Criteria

1. THE Zustand_Store for agent runs SHALL call RealApiClient `GET /transfer-runs` with query parameter `runner_type=agent` for the `fetch` action instead of calling `/agent-runs`
2. THE Zustand_Store for agent runs SHALL call RealApiClient `GET /transfer-runs/{id}` for fetching a single run detail instead of calling `/agent-runs/{id}`
3. THE Zustand_Store for agent runs SHALL NOT implement a `create` action that calls the backend, since transfer runs are created exclusively by backend services (agent execution, pipeline execution, sync services)
4. THE Zustand_Store for agent runs SHALL NOT implement an `update` action that calls the backend, since transfer run status is managed exclusively by backend services
5. THE Zustand_Store for agent runs SHALL NOT implement a `remove` action that calls the backend, since transfer runs are append-only audit records
6. THE Zustand_Store for agent runs SHALL implement a read-only variant of BaseStoreActions_Pattern with only `fetch`, `setSelected`, and `reset` actions
7. THE Zustand_Store for agent runs SHALL support filtering by `status` query parameter when calling `GET /transfer-runs`
8. THE Zustand_Store for agent runs SHALL follow the standard loading and error state patterns (set `loading` true before fetch, set `error` on failure)

### Requirement 12: Semantic Model Store API Integration

**User Story:** As a frontend developer, I want the semantic-model-store to persist model data via the backend API instead of operating locally, so that semantic model changes are saved to the database and shared across sessions.

#### Acceptance Criteria

1. WHEN the `fetch` action is invoked, THE Semantic_Model_Store SHALL call RealApiClient `GET /semantic-models` and populate the `data` array from the API_Envelope response instead of using local seed data
2. WHEN the `create` action is invoked, THE Semantic_Model_Store SHALL call RealApiClient `POST /semantic-models` with the model payload and append the server-returned model to the `data` array instead of generating a local `sm-${Date.now()}` ID
3. WHEN the `update` action is invoked, THE Semantic_Model_Store SHALL call RealApiClient `PUT /semantic-models/{id}` with the updated fields and replace the matching item in the `data` array with the server-returned model instead of updating local state only
4. WHEN the `remove` action is invoked, THE Semantic_Model_Store SHALL call RealApiClient `DELETE /semantic-models/{id}` and filter the item from the `data` array only after a successful API response instead of filtering the local array directly
5. WHEN tables are saved for a semantic model, THE Semantic_Model_Store SHALL call RealApiClient `PUT /semantic-models/{id}/tables` with the tables array payload
6. WHEN mappings are saved for a semantic model, THE Semantic_Model_Store SHALL call RealApiClient `PUT /semantic-models/{id}/mappings` with the mappings array payload
7. WHEN relations are saved for a semantic model, THE Semantic_Model_Store SHALL call RealApiClient `PUT /semantic-models/{id}/relations` with the relations array payload
8. WHEN validation rules are saved for a semantic model, THE Semantic_Model_Store SHALL call RealApiClient `PUT /semantic-models/{id}/rules` with the rules array payload
9. WHEN metrics are saved for a semantic model, THE Semantic_Model_Store SHALL call RealApiClient `PUT /semantic-models/{id}/metrics` with the metrics array payload
10. WHEN security configuration is saved for a semantic model, THE Semantic_Model_Store SHALL call RealApiClient `PUT /semantic-models/{id}/security` with the security object payload
11. THE Semantic_Model_Store SHALL maintain wizard UI state (wizardActive, wizardStep, wizardModelName, wizardConnectionId, wizardTableIds, wizardMode, wizardModelId) locally without API persistence
12. WHEN a `fetch` action is invoked, THE Semantic_Model_Store SHALL set `loading` to true before the API call and set `loading` to false after completion
13. IF any Semantic_Model_Store API call fails, THEN THE Semantic_Model_Store SHALL set the `error` state to the error message and set `loading` to false

### Requirement 13: Domain Model Store API Integration

**User Story:** As a frontend developer, I want the domain-modeler-store to persist model data via the backend API instead of operating locally, so that domain model changes are saved to the database and shared across sessions.

#### Acceptance Criteria

1. WHEN the `fetch` action is invoked, THE Domain_Modeler_Store SHALL call RealApiClient `GET /domain-models` and populate the `data` array from the API_Envelope response instead of operating on local data only
2. WHEN the `create` action is invoked, THE Domain_Modeler_Store SHALL call RealApiClient `POST /domain-models` with the model payload and append the server-returned model to the `data` array instead of generating a local `mockId` based ID
3. WHEN the `update` action is invoked, THE Domain_Modeler_Store SHALL call RealApiClient `PUT /domain-models/{id}` with the updated fields and replace the matching item in the `data` array with the server-returned model instead of updating local state only
4. WHEN the `remove` action is invoked, THE Domain_Modeler_Store SHALL call RealApiClient `DELETE /domain-models/{id}` and filter the item from the `data` array only after a successful API response instead of filtering the local array directly
5. WHEN entities are saved for a domain model, THE Domain_Modeler_Store SHALL call RealApiClient `PUT /domain-models/{id}/entities` with the entities array payload
6. WHEN events are saved for a domain model, THE Domain_Modeler_Store SHALL call RealApiClient `PUT /domain-models/{id}/events` with the events array payload
7. WHEN rules are saved for a domain model, THE Domain_Modeler_Store SHALL call RealApiClient `PUT /domain-models/{id}/rules` with the rules array payload
8. THE Domain_Modeler_Store SHALL maintain UI state (activeTab, eventBuilderStep, editingEvent, triggerViewMode, dataSelectionMode, editingRule, ruleJsonViewOpen, actionSequence, completedStages, draftSavedAt) locally without API persistence
9. WHEN a `fetch` action is invoked, THE Domain_Modeler_Store SHALL set `loading` to true before the API call and set `loading` to false after completion
10. IF any Domain_Modeler_Store API call fails, THEN THE Domain_Modeler_Store SHALL set the `error` state to the error message and set `loading` to false

### Requirement 14: Run History Store API Integration

**User Story:** As a frontend developer, I want the agent-runs-store to call the correct backend endpoint and support filtering by runner type, so that run history displays accurately for both agent runs and pipeline runs.

#### Acceptance Criteria

1. THE Agent_Runs_Store SHALL call RealApiClient `GET /transfer-runs` for the `fetch` action instead of `/agent-runs`
2. WHEN the `fetch` action is invoked with a `runner_type` parameter, THE Agent_Runs_Store SHALL pass `runner_type` as a query parameter to `GET /transfer-runs` to filter results by type
3. THE Agent_Runs_Store SHALL remove the `create` action since transfer runs are created internally by backend services and are not user-initiated
4. THE Agent_Runs_Store SHALL remove the `update` action since transfer runs are read-only records managed by backend services
5. THE Agent_Runs_Store SHALL retain the `remove` action as a cancel operation that calls RealApiClient `DELETE /transfer-runs/{id}` for soft-cancellation of in-progress runs
6. THE Transfer_Runs_Router SHALL accept an optional `runner_type` query parameter on the list endpoint to filter transfer runs by their runner type value
7. WHEN the `runner_type` query parameter is provided, THE Transfer_Runs_Router SHALL return only transfer runs where the `runner_type` field matches the provided value
8. WHEN the `runner_type` query parameter is omitted, THE Transfer_Runs_Router SHALL return all transfer runs regardless of runner type
9. WHEN a `fetch` action is invoked, THE Agent_Runs_Store SHALL set `loading` to true before the API call and set `loading` to false after completion
10. IF the Agent_Runs_Store `fetch` action fails, THEN THE Agent_Runs_Store SHALL set the `error` state to the error message and set `loading` to false
