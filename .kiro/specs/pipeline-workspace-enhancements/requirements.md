# Requirements Document

## Introduction

This feature enhances the pipeline workspace by introducing a dedicated `PipelineProject` container model, adding `pipeline_type` to pipelines, creating system-level node type definitions, implementing batch component sync on workspace exit, adding single-node execution, unifying pipeline types on the frontend, and fixing alignment gaps between frontend and backend schemas.

## Glossary

- **Pipeline_System**: The backend FastAPI application managing pipeline resources
- **Frontend_App**: The Next.js frontend application with Zustand stores
- **PipelineProject**: A pipeline-specific container model replacing the generic Project FK for pipelines
- **NodeTypeDefinition**: A system-level record defining a node type's metadata and category
- **NodeConfigSchema**: A system-level record defining the configuration fields for a node type
- **PipelineComponent**: An executable code unit associated with a specific node in a pipeline
- **Batch_Upsert**: An operation that replaces all components for a pipeline in a single request
- **Single_Node_Execute**: Running a single node in isolation assuming upstream data exists
- **Workspace_Context**: The authenticated context providing workspace_id and user identity

## Requirements

### Requirement 1: PipelineProject Model

**User Story:** As a platform developer, I want pipelines grouped under pipeline-specific projects, so that pipeline organization is decoupled from the generic project model used by agents and reports.

#### Acceptance Criteria

1.1. THE Pipeline_System SHALL provide a `pipeline_projects` table with fields: id, workspace_id, name, slug, description, environment, status, owner_id, tags, settings, created_at, updated_at, created_by, updated_by, deleted_at

1.2. WHEN a PipelineProject is created, THE Pipeline_System SHALL enforce a unique constraint on (workspace_id, slug) among non-deleted records

1.3. WHEN a PipelineProject is created, THE Pipeline_System SHALL enforce a CHECK constraint that environment is one of ('DEV', 'STAGING', 'PROD')

1.4. WHEN a PipelineProject is created, THE Pipeline_System SHALL enforce a CHECK constraint that status is one of ('active', 'draft', 'archived')

1.5. THE Pipeline_System SHALL expose CRUD endpoints for PipelineProject at POST /pipeline-projects, GET /pipeline-projects, GET /pipeline-projects/{id}, PUT /pipeline-projects/{id}, DELETE /pipeline-projects/{id}

1.6. WHEN a PipelineProject CRUD endpoint is called, THE Pipeline_System SHALL scope all operations to the authenticated workspace_id

### Requirement 2: Pipeline Model Changes

**User Story:** As a platform developer, I want pipelines to reference PipelineProject instead of the generic Project, and carry their own pipeline_type, so that the data model accurately reflects pipeline-specific concerns.

#### Acceptance Criteria

2.1. THE Pipeline_System SHALL remove the `project_id` foreign key from the Pipeline model and replace it with `pipeline_project_id` (nullable, FK to pipeline_projects.id, ondelete SET NULL)

2.2. THE Pipeline_System SHALL add a `pipeline_type` column to the Pipeline model with type TEXT NOT NULL and a CHECK constraint restricting values to ('orchestration', 'transformation')

2.3. WHEN a pipeline is created, THE Pipeline_System SHALL require `pipeline_type` in the request body

2.4. WHEN a pipeline is created, THE Pipeline_System SHALL inject `owner_id` from the authenticated user context rather than requiring it in the request body

2.5. THE Pipeline_System SHALL update PipelineCreate schema to remove `owner_id` (server-injected), remove `project_id`, add optional `pipeline_project_id`, and add required `pipeline_type`

### Requirement 3: Node Type Definitions

**User Story:** As a platform developer, I want node types defined in the database as system-level records, so that the frontend can dynamically load available node types instead of hardcoding them.

#### Acceptance Criteria

3.1. THE Pipeline_System SHALL provide a `node_type_definitions` table with fields: id, node_type (unique), label, description, icon, category, default_config (JSONB), supported_pipeline_types (TEXT[]), is_active (boolean), sort_order (integer), created_at, updated_at

3.2. THE Pipeline_System SHALL provide a `node_config_schemas` table with fields: id, node_type (references node_type_definitions.node_type), fields (JSONB array of ConfigField), created_at, updated_at

3.3. THE Pipeline_System SHALL NOT include workspace_id on node_type_definitions or node_config_schemas tables since these are system-level shared resources

3.4. THE Pipeline_System SHALL provide a seed migration populating node_type_definitions with all 23 node types: source, source-table, transform, transform-pipeline, model, virtual-object, test, snapshot, exposure, semantic-model, domain-model, start, ddl, transaction, join, merge, filter, aggregate, logic, rules, import, destination, custom

3.5. THE Pipeline_System SHALL expose GET /node-types to list all active node type definitions

3.6. THE Pipeline_System SHALL expose GET /node-types/{node_type}/config-schema to retrieve the config schema for a specific node type

### Requirement 4: Batch Component Sync

**User Story:** As a frontend developer, I want components to accumulate locally and sync to the backend only when the user exits the workspace, so that we minimize network requests during active editing.

#### Acceptance Criteria

4.1. THE Frontend_App SHALL maintain a local Zustand store (`pipeline-components-store`) that accumulates component data keyed by node_id

4.2. WHEN the user navigates away or the browser fires beforeunload, THE Frontend_App SHALL call a `syncToBackend(pipelineId)` action that sends all accumulated components to the backend

4.3. THE Pipeline_System SHALL expose POST /pipelines/{id}/components/batch that accepts an array of components and performs a replace-all upsert for that pipeline

4.4. WHEN a batch upsert is received, THE Pipeline_System SHALL delete all existing components for the pipeline and insert the provided set as the new complete state

### Requirement 5: Single-Node Execution

**User Story:** As a pipeline user, I want to execute a single node in isolation, so that I can test individual transformations without running the entire pipeline.

#### Acceptance Criteria

5.1. THE Pipeline_System SHALL expose POST /pipelines/{id}/nodes/{node_id}/execute that runs only the target node

5.2. WHEN a single-node execute request is received, THE Pipeline_System SHALL assume upstream data exists and execute only the specified node

5.3. WHEN a single-node execution completes, THE Pipeline_System SHALL return the execution result including status, duration, and any output data reference

5.4. IF the specified node_id does not exist in the pipeline drafts, THEN THE Pipeline_System SHALL return a 404 error

### Requirement 6: Frontend Pipeline Type Unification

**User Story:** As a frontend developer, I want PipelineListItem to be a derived subset of the full Pipeline type, so that type definitions are structurally linked and consistent.

#### Acceptance Criteria

6.1. THE Frontend_App SHALL define `PipelineListItem` as `Pick<Pipeline, 'id' | 'name' | 'status' | ...>` derived from the full Pipeline interface

6.2. THE Frontend_App SHALL extend the Pipeline interface to include environment, pipelineType, pipelineProjectId, and drafts fields

6.3. THE Frontend_App SHALL update `mapBackendToFrontend()` in the pipelines store to map environment, pipeline_type, pipeline_project_id, and drafts from backend responses

### Requirement 7: Frontend Schema and Store Alignment

**User Story:** As a frontend developer, I want the Zod schema, stores, and types aligned with the backend changes, so that validation and data flow are consistent end-to-end.

#### Acceptance Criteria

7.1. THE Frontend_App SHALL extend the pipeline Zod schema to validate `environment` as a required enum ('DEV' | 'STAGING' | 'PROD') and `pipelineType` as a required enum ('orchestration' | 'transformation')

7.2. THE Frontend_App SHALL add `pipelineProjectId` as an optional UUID string field in the Zod schema

7.3. THE Frontend_App SHALL add execution store actions: `executePipeline(id, options)`, `cancelRun(id, runId)`, `retryRun(id, runId)`, and `executeNode(pipelineId, nodeId, options)`

7.4. THE Frontend_App SHALL add a `saveDrafts(id, drafts)` action to the pipelines store that calls PUT /pipelines/{id} with the drafts field

7.5. WHEN the user exits the pipeline builder, THE Frontend_App SHALL call `pipeline-components-store.syncToBackend()` and `pipelines-store.saveDrafts()` to persist canvas state

7.6. THE Frontend_App SHALL create a `pipeline-projects-store.ts` providing CRUD operations for pipeline projects via the /pipeline-projects API

7.7. THE Frontend_App SHALL create a `pipeline-node-types-store.ts` that fetches and caches node type definitions and config schemas from the backend

### Requirement 8: Draft Persistence

**User Story:** As a pipeline user, I want my canvas state (nodes and connections) persisted to the backend, so that I can resume editing from any device.

#### Acceptance Criteria

8.1. WHEN the user saves or exits the pipeline workspace, THE Frontend_App SHALL serialize the current nodes and connections into the drafts field and call PUT /pipelines/{id}

8.2. THE Pipeline_System SHALL accept and persist the `drafts` field in PipelineUpdate requests

8.3. WHEN a pipeline is loaded, THE Frontend_App SHALL restore canvas state from the drafts field returned by GET /pipelines/{id}
