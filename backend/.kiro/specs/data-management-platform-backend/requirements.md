# Requirements Document

## Introduction

This document defines the requirements for the Data Management Platform Backend (DataAgentX) — a comprehensive backend system that unifies data ingestion, transformation, modeling, pipeline orchestration, AI agent management, reporting, governance, and operations monitoring. The system follows a Manager/Provider architecture where all infrastructure dependencies are abstracted behind pluggable providers, enabling full configurability without code changes. Pipeline execution is orchestrated via Temporal workflows with a RuntimeEngineManager enabling dynamic selection of data processing engines (Polars, DuckDB, Pandas, Spark) per pipeline step. The initial implementation covers default providers only: MinIO (storage), etcd (config), PostgreSQL (database), Temporal (workflow), Keycloak (auth), Prometheus (metrics), Loki (logs), Tempo (traces), Grafana + Alloy (visualization), Local Docker (compute), and Polars (runtime engine).

## Glossary

- **API_Gateway**: The Django-based central entry point that handles routing, request validation, authentication delegation, job submission, and response formatting for all client requests.
- **ProviderRegistry**: A singleton registry that maps provider types to their implementations, instantiates providers from configuration, and caches instances for reuse.
- **BaseProvider**: The abstract base class that all infrastructure providers must implement, defining `initialize()`, `health_check()`, and `shutdown()` methods.
- **StorageManager**: The facade that delegates object storage operations (upload, download, delete, list, presigned URLs) to the configured StorageProvider.
- **ConfigManager**: The facade that delegates configuration CRUD, distributed locking, secret storage, and config watching to the configured ConfigProvider.
- **WorkflowManager**: The facade that delegates workflow orchestration (start, cancel, signal, schedule) to the configured WorkflowProvider.
- **AuthManager**: The facade that delegates authentication, token validation, and RBAC authorization to the configured AuthProvider.
- **ObservabilityManager**: The composite manager that holds separate MetricsProvider, LogProvider, and TraceProvider instances for independent backend selection.
- **ComputeManager**: The facade that delegates compute resource provisioning, job execution dispatch, and resource lifecycle management to the configured ComputeProvider.
- **JobService**: The central service for creating, tracking, and managing jobs across all domain modules using WorkflowManager for orchestration and Django ORM for persistence.
- **CleanupEngine**: The post-job resource reclamation service that uses StorageManager and ComputeManager to clean up temporary files and release compute resources.
- **AuditService**: The service that records all significant actions for compliance, debugging, and governance into an immutable audit log.
- **Pipeline**: A definition containing an ordered sequence of steps orchestrated as Temporal workflow activities, where each step specifies a runtime engine and transformation logic.
- **RuntimeEngineManager**: The facade that delegates data processing operations (query execution, data transformation, reading, writing) to the configured RuntimeEngineProvider selected per pipeline step.
- **RuntimeEngineProvider**: The abstract interface for data processing engine backends (Polars, DuckDB, Pandas, Spark), supporting operations like `execute_query()`, `transform_data()`, `read_data()`, and `write_data()`.
- **ConnectorManager**: The facade that resolves the appropriate ConnectorProvider based on the data source or destination type, enabling pluggable data connectors.
- **ConnectorProvider**: The abstract interface for data source/destination connector backends (PostgreSQL, MySQL, S3, REST API), supporting `test_connection()`, `discover_schema()`, `read_data()`, and `write_data()` operations.
- **SerializationEngine**: The backend service that converts UI-based ETL configurations into executable code (SQL, Python, YAML) and vice versa, using a plugin-based transformer architecture with an intermediate AST layer.
- **TransformerRegistry**: A registry of transformation type plugins (filter, join, aggregate, etc.) that implement `to_code()` and `from_code()` methods for bi-directional serialization.
- **CodeExecutionEngine**: The backend service that executes generated or custom code in sandboxed environments, supporting synchronous results, async job tracking, and real-time WebSocket streaming of logs and output.
- **Workspace**: A multi-tenant isolation boundary; all resources belong to exactly one workspace and cross-workspace access is prohibited.
- **WorkspaceMember**: A membership record linking a user to a workspace with a specific role (admin, editor, viewer).
- **DataSource**: An external data source connection with encrypted credentials stored via ConfigManager.
- **DataDestination**: A data export/write target with encrypted credentials stored via ConfigManager.
- **Connector**: A reusable definition linking a DataSource to a DataDestination with sync mode configuration.
- **DataObject**: A logical data entity definition with schema, versioning, and lifecycle status.
- **LineageRecord**: A record tracking data flow from source to target through transformations.
- **QualityRule**: A data quality rule definition targeting a specific resource with severity levels.
- **Agent**: An AI agent definition with type, configuration, prompt template, and tool definitions.
- **AIModel**: An AI model registry entry with provider, version, and deployment status.
- **Report**: A report definition with type, query/layout configuration, and optional schedule.
- **JobStatus**: The set of valid job states: PENDING, QUEUED, RUNNING, COMPLETED, FAILED, CANCELLED.
- **RetryPolicy**: Configuration for automatic retry behavior including max attempts, initial interval, backoff coefficient, and max interval.

## Requirements

### Requirement 1: Provider Registry and Resolution

**User Story:** As a platform operator, I want all infrastructure providers to be registered and resolved at runtime from configuration, so that I can swap any backend without code changes.

#### Acceptance Criteria

1. WHEN the application starts, THE ProviderRegistry SHALL register all available provider classes by type and name via the `register_all_providers()` function.
2. WHEN a Manager calls `ProviderRegistry.resolve()` with a provider type and configuration, THE ProviderRegistry SHALL instantiate the provider class identified by the `provider` key in the configuration, call its `initialize()` method, and return the initialized instance.
3. WHEN `ProviderRegistry.resolve()` is called multiple times with the same provider type and provider name, THE ProviderRegistry SHALL return the same cached instance.
4. IF `ProviderRegistry.resolve()` is called with a provider name that is not registered, THEN THE ProviderRegistry SHALL raise a `ProviderNotFoundError` that includes the list of available providers for that type.
5. IF a provider's `initialize()` method fails, THEN THE ProviderRegistry SHALL raise a `ProviderInitializationError` with provider-specific error details.
6. WHEN `ProviderRegistry.get_available()` is called with a provider type, THE ProviderRegistry SHALL return a list of all registered provider names for that type.
7. THE ProviderRegistry SHALL support a `reset()` method that clears all cached instances and registrations for testing purposes.

### Requirement 2: Storage Management

**User Story:** As a developer, I want to upload, download, list, and delete objects through a unified storage interface, so that the application works identically regardless of the underlying storage backend.

#### Acceptance Criteria

1. WHEN `StorageManager.upload()` is called with a bucket, key, data stream, content type, and optional metadata, THE StorageManager SHALL delegate to the active StorageProvider and return a `StorageObject` with the bucket, key, size, content type, and metadata.
2. WHEN `StorageManager.download()` is called with a bucket and key, THE StorageManager SHALL return an IO stream of the object's content from the active StorageProvider.
3. WHEN `StorageManager.delete()` is called with a bucket and key, THE StorageManager SHALL remove the object from the active StorageProvider.
4. WHEN `StorageManager.list_objects()` is called with a bucket and prefix, THE StorageManager SHALL return a list of `StorageObject` entries matching the prefix.
5. WHEN `StorageManager.generate_presigned_url()` is called with a bucket, key, and expiration time, THE StorageManager SHALL return a time-limited URL for direct client access.
6. WHEN `StorageManager.delete_prefix()` is called with a bucket and prefix, THE StorageManager SHALL delete all objects under that prefix and return the count of deleted objects.
7. WHEN `StorageManager.ensure_bucket()` is called, THE StorageManager SHALL create the bucket if it does not already exist.
8. WHEN `StorageManager.health_check()` is called, THE StorageManager SHALL return a boolean indicating whether the active StorageProvider is healthy and reachable.

### Requirement 3: Configuration and Secret Management

**User Story:** As a developer, I want to store and retrieve configuration values, secrets, and distributed locks through a unified interface, so that the application can manage state regardless of the config backend.

#### Acceptance Criteria

1. WHEN `ConfigManager.set()` is called with a key, value, and optional TTL, THE ConfigManager SHALL store the value in the active ConfigProvider.
2. WHEN `ConfigManager.get()` is called with a key, THE ConfigManager SHALL return the stored value from the active ConfigProvider.
3. WHEN `ConfigManager.delete()` is called with a key, THE ConfigManager SHALL remove the value from the active ConfigProvider.
4. WHEN `ConfigManager.watch()` is called with a key prefix and callback, THE ConfigManager SHALL invoke the callback whenever a value under that prefix changes.
5. WHEN `ConfigManager.distributed_lock()` is used as a context manager with a lock name and TTL, THE ConfigManager SHALL acquire the lock from the active ConfigProvider and release it when the context exits.
6. WHEN `ConfigManager.store_secret()` is called with a key and encrypted value, THE ConfigManager SHALL persist the encrypted credential in the active ConfigProvider.
7. WHEN `ConfigManager.get_secret()` is called with a key, THE ConfigManager SHALL retrieve and return the decrypted secret from the active ConfigProvider.
8. WHEN `ConfigManager.health_check()` is called, THE ConfigManager SHALL return a boolean indicating whether the active ConfigProvider is healthy and reachable.

### Requirement 4: Workflow Orchestration

**User Story:** As a developer, I want to start, cancel, signal, and schedule workflows through a unified interface, so that job orchestration works identically regardless of the workflow backend.

#### Acceptance Criteria

1. WHEN `WorkflowManager.start_workflow()` is called with a `WorkflowConfig`, THE WorkflowManager SHALL start a workflow in the active WorkflowProvider and return a `WorkflowRun` with the workflow ID, run ID, and status.
2. WHEN `WorkflowManager.cancel_workflow()` is called with a workflow ID, THE WorkflowManager SHALL cancel the running workflow in the active WorkflowProvider.
3. WHEN `WorkflowManager.get_workflow_status()` is called with a workflow ID, THE WorkflowManager SHALL return the current `WorkflowRun` status from the active WorkflowProvider.
4. WHEN `WorkflowManager.signal_workflow()` is called with a workflow ID, signal name, and data, THE WorkflowManager SHALL deliver the signal to the running workflow in the active WorkflowProvider.
5. WHEN `WorkflowManager.schedule_workflow()` is called with a `WorkflowConfig` and cron expression, THE WorkflowManager SHALL create a recurring workflow schedule in the active WorkflowProvider and return a `WorkflowRun`.
6. WHEN a `WorkflowConfig` includes a `RetryPolicy`, THE WorkflowProvider SHALL retry failed activities according to the specified max attempts, initial interval, backoff coefficient, and max interval.
7. WHEN `WorkflowManager.health_check()` is called, THE WorkflowManager SHALL return a boolean indicating whether the active WorkflowProvider is healthy and reachable.

### Requirement 5: Authentication and Authorization

**User Story:** As a platform operator, I want all API requests to be authenticated and authorized through a unified auth interface, so that security enforcement is consistent regardless of the identity provider.

#### Acceptance Criteria

1. WHEN `AuthManager.validate_token()` is called with a bearer token, THE AuthManager SHALL validate the token via the active AuthProvider and return a `UserContext` containing user ID, workspace ID, roles, and permissions.
2. WHEN `AuthManager.check_permission()` is called with a `UserContext`, resource name, and action, THE AuthManager SHALL return a boolean indicating whether the user has the required RBAC permission.
3. WHEN `AuthManager.get_workspace_roles()` is called with a user ID and workspace ID, THE AuthManager SHALL return the list of roles the user holds in that workspace.
4. WHEN `AuthManager.refresh_token()` is called with a refresh token, THE AuthManager SHALL return a new access token from the active AuthProvider.
5. WHEN `AuthManager.revoke_token()` is called with a token, THE AuthManager SHALL revoke the token in the active AuthProvider.
6. THE API_Gateway SHALL require a valid token verified via AuthManager for all endpoints except health checks.
7. WHEN a user attempts to access a protected action, THE API_Gateway SHALL verify the user has the corresponding RBAC permission via `AuthManager.check_permission()` before processing the request.
8. IF `AuthManager.validate_token()` fails due to an invalid token, THEN THE API_Gateway SHALL return HTTP 401.
9. IF the AuthProvider is unreachable, THEN THE API_Gateway SHALL return HTTP 503.

### Requirement 6: Observability

**User Story:** As a platform operator, I want metrics, logs, and traces collected through independent pluggable backends, so that I can choose the observability stack that fits my infrastructure.

#### Acceptance Criteria

1. WHEN `MetricsProvider.increment_counter()` is called with a name, value, and optional labels, THE MetricsProvider SHALL increment the named counter metric.
2. WHEN `MetricsProvider.set_gauge()` is called with a name, value, and optional labels, THE MetricsProvider SHALL set the named gauge metric.
3. WHEN `MetricsProvider.observe_histogram()` is called with a name, value, and optional labels, THE MetricsProvider SHALL record the observation in the named histogram.
4. WHEN `LogProvider.log_structured()` is called with a level, event name, and data dictionary, THE LogProvider SHALL emit a structured log entry.
5. WHEN `TraceProvider.start_span()` is called with a name and optional parent span, THE TraceProvider SHALL create and return a new trace span.
6. WHEN `TraceProvider.end_span()` is called with a span and status, THE TraceProvider SHALL finalize the span with the given status.
7. WHEN `TraceProvider.inject_context()` is called with request headers, THE TraceProvider SHALL add trace context to the headers for propagation.
8. WHEN `TraceProvider.extract_context()` is called with incoming headers, THE TraceProvider SHALL extract and return the trace context.
9. WHEN `ObservabilityManager.health_check()` is called, THE ObservabilityManager SHALL return a dictionary with health status for each sub-provider (metrics, logs, traces).
10. THE ObservabilityManager SHALL allow independent backend selection for metrics, logs, and traces.

### Requirement 7: Compute Management

**User Story:** As a developer, I want to provision, execute, monitor, and release compute resources through a unified interface, so that job execution works regardless of the compute backend.

#### Acceptance Criteria

1. WHEN `ComputeManager.provision()` is called with a job ID and resource specification, THE ComputeManager SHALL provision compute resources via the active ComputeProvider and return a `ComputeResource` with resource ID, provider type, status, and metadata.
2. WHEN `ComputeManager.execute()` is called with a `ComputeResource` and task definition, THE ComputeManager SHALL execute the task on the provisioned compute and return the result.
3. WHEN `ComputeManager.get_status()` is called with a resource ID, THE ComputeManager SHALL return the current `ComputeResource` status from the active ComputeProvider.
4. WHEN `ComputeManager.release()` is called with a resource ID, THE ComputeManager SHALL terminate and release the compute resource via the active ComputeProvider.
5. WHEN `ComputeManager.release_resources()` is called with a job ID, THE ComputeManager SHALL release all compute resources associated with that job and return the list of released resource IDs.
6. WHEN `ComputeManager.health_check()` is called, THE ComputeManager SHALL return a boolean indicating whether the active ComputeProvider is healthy and reachable.

### Requirement 8: Job Lifecycle Management

**User Story:** As a user, I want to submit, track, cancel, and retry jobs, so that I can manage data processing tasks across the platform.

#### Acceptance Criteria

1. WHEN a user submits a job via `JobService.submit_job()` with a valid `JobConfig`, THE JobService SHALL create a Job record with status PENDING, submit a workflow via WorkflowManager, update the status to QUEUED, and return the `JobResult`.
2. IF workflow submission fails during `JobService.submit_job()`, THEN THE JobService SHALL set the Job status to FAILED with the error message and emit a failure metric via ObservabilityManager.
3. WHEN a user calls `JobService.get_job()` with a job ID and workspace ID, THE JobService SHALL return the `JobResult` only if the job belongs to the specified workspace.
4. WHEN a user calls `JobService.cancel_job()` with a job ID and workspace ID, THE JobService SHALL cancel the workflow via WorkflowManager and update the Job status to CANCELLED.
5. WHEN a user calls `JobService.list_jobs()` with a workspace ID and optional filters, THE JobService SHALL return a paginated list of jobs belonging to that workspace, filtered by job type and status.
6. WHEN a user calls `JobService.retry_job()` with a failed job's ID and workspace ID, THE JobService SHALL create a new job with the same configuration and submit it.
7. THE JobService SHALL enforce that Job status transitions follow the valid state machine: PENDING → QUEUED → RUNNING → COMPLETED or FAILED; PENDING → FAILED; QUEUED → CANCELLED; RUNNING → CANCELLED.
8. WHEN a job is submitted, THE JobService SHALL map the job type to the appropriate workflow task queue (etl-workers, pipeline-workers, ml-workers, report-workers, export-workers, agent-workers, quality-workers).
9. THE JobService SHALL record an audit log entry for every job submission via AuditService.
10. THE JobService SHALL emit metrics via ObservabilityManager for job submissions and failures.

### Requirement 9: Temporal Workflow Pipeline Execution and RuntimeEngineManager

**User Story:** As a user, I want pipelines orchestrated as Temporal workflows with dynamically selectable processing engines per step, so that complex data transformations run reliably with the optimal engine for each operation.

#### Acceptance Criteria

1. WHEN a pipeline is executed, THE WorkflowManager SHALL start a Temporal workflow where each pipeline step is dispatched as a separate Temporal activity.
2. WHEN a Temporal pipeline workflow starts, THE system SHALL execute pipeline steps as Temporal activities in the order defined by step dependencies, respecting the dependency graph.
3. IF a pipeline step has no unresolved dependencies, THEN THE Temporal workflow SHALL execute that step's activity in parallel with other independent steps in the same execution layer.
4. IF the pipeline definition contains a cycle in step dependencies, THEN THE system SHALL reject the pipeline definition with a `ValueError` before starting the Temporal workflow.
5. WHEN a pipeline step activity executes, THE RuntimeEngineManager SHALL resolve the RuntimeEngineProvider specified in the step configuration and delegate the data processing operation to that provider.
6. WHEN `RuntimeEngineManager.resolve_engine()` is called with an engine name, THE RuntimeEngineManager SHALL return the configured RuntimeEngineProvider instance via the ProviderRegistry.
7. THE RuntimeEngineProvider interface SHALL support `execute_query(query, params)`, `transform_data(input_data, transformation_config)`, `read_data(source_config)`, and `write_data(data, destination_config)` operations.
8. WHEN a pipeline step does not specify a runtime engine, THE RuntimeEngineManager SHALL use the default engine (PolarsEngineProvider).
9. THE initial implementation SHALL include `PolarsEngineProvider` as the default RuntimeEngineProvider, with `DuckDBEngineProvider`, `PandasEngineProvider`, and `SparkEngineProvider` as additional options.
10. WHEN a pipeline step activity completes, THE system SHALL read input data via StorageManager, process the transformation via the selected RuntimeEngineProvider, write output data via StorageManager, and update the step run status in the database.
11. IF a pipeline step activity fails, THEN THE Temporal workflow SHALL mark dependent steps as SKIPPED while allowing independent branches to continue execution.
12. WHEN a pipeline Temporal workflow completes, THE system SHALL update the PipelineRun status to COMPLETED, PARTIAL_FAILURE, or FAILED based on step activity outcomes.
13. WHEN a pipeline step activity executes a data transformation, THE system SHALL create a LineageRecord linking the step's input to its output with the transformation description, runtime engine used, and job ID.
14. WHEN a pipeline step activity fails, THE Temporal workflow SHALL retry the activity according to the RetryPolicy configured on the step before marking the step as FAILED.

### Requirement 10: Data Source and Destination Management

**User Story:** As a user, I want to connect external data sources and destinations with secure credential storage, so that I can ingest and export data.

#### Acceptance Criteria

1. WHEN a user creates a DataSource, THE system SHALL store the connection configuration in the database and the encrypted credentials via `ConfigManager.store_secret()`.
2. WHEN a user creates a DataSource, THE system SHALL initiate a connection test workflow via WorkflowManager and return the source with test status TESTING.
3. WHEN the connection test workflow completes, THE system SHALL update the DataSource connection_status to "connected" or "failed" and set last_tested_at.
4. IF a connection test succeeds, THEN THE system SHALL return schema metadata (tables, columns, types) from the data source.
5. IF a connection test fails, THEN THE system SHALL return error details with an actionable message without exposing plaintext credentials.
6. THE system SHALL enforce that DataSource names are unique within a workspace.
7. WHEN a user creates a DataDestination, THE system SHALL store the configuration in the database and the encrypted credentials via `ConfigManager.store_secret()`.
8. WHEN a user creates a Connector linking a DataSource to a DataDestination, THE system SHALL validate that the sync mode is one of: full, incremental, or cdc.

### Requirement 11: Data Modeling and Lineage

**User Story:** As a user, I want to define data objects with schemas, track relationships, enforce contracts, and trace data lineage, so that I can govern my data assets.

#### Acceptance Criteria

1. WHEN a user creates a DataObject, THE system SHALL store the schema definition, version, and status (draft, published, deprecated) in the database.
2. THE system SHALL enforce that DataObject names are unique within a workspace per version.
3. WHEN a user creates a DataRelationship, THE system SHALL link the source and target DataObjects with the specified relationship type (one_to_one, one_to_many, many_to_many) and mapping.
4. WHEN a user creates a DataContract for a DataObject, THE system SHALL store the contract definition with versioning and active status.
5. WHEN a data transformation occurs in a pipeline, THE system SHALL create a LineageRecord with source type, source ID, target type, target ID, transformation description, and job ID.
6. WHEN lineage is queried, THE system SHALL return all LineageRecords for a given source or target, enabling upstream and downstream tracing.

### Requirement 12: AI Agents and Models

**User Story:** As a user, I want to register, configure, and manage AI agents and models, so that I can deploy intelligent automation within the platform.

#### Acceptance Criteria

1. WHEN a user creates an Agent, THE system SHALL store the agent type (rag, tool_use, conversational), configuration, prompt template, and tool definitions.
2. WHEN a user registers an AIModel, THE system SHALL store the model type, provider, version, configuration, endpoint, and status (registered, deployed, retired).
3. THE system SHALL enforce that AIModel names are unique within a workspace per version.
4. WHEN a user creates a ModelEvaluation, THE system SHALL store the evaluation dataset reference (via StorageManager), metrics, and status.
5. WHEN an agent execution job is submitted, THE JobService SHALL route it to the agent-workers task queue via WorkflowManager.

### Requirement 13: Reports and Quality Rules

**User Story:** As a user, I want to define reports and data quality rules, so that I can monitor data health and generate insights.

#### Acceptance Criteria

1. WHEN a user creates a Report, THE system SHALL store the report type (dashboard, scheduled, ad_hoc), definition (query, layout, visualizations), and optional schedule.
2. WHEN a report generation job is submitted, THE JobService SHALL route it to the report-workers task queue via WorkflowManager.
3. WHEN a user creates a QualityRule, THE system SHALL store the rule type (schema, freshness, volume, custom), target reference, definition, and severity (info, warning, critical).
4. WHEN a quality check job executes, THE system SHALL evaluate the QualityRule against its target and create a QualityRuleResult with pass/fail status and details.
5. WHEN a quality check job is submitted, THE JobService SHALL route it to the quality-workers task queue via WorkflowManager.

### Requirement 14: Multi-Tenancy and Workspace Isolation

**User Story:** As a platform operator, I want all resources isolated by workspace, so that tenants cannot access each other's data.

#### Acceptance Criteria

1. THE system SHALL require a `workspace_id` on all resource models (except the Workspace model itself).
2. WHEN any API query is executed, THE system SHALL filter results by the requesting user's workspace_id, preventing cross-workspace data access.
3. WHEN a Workspace is created, THE system SHALL store the name, slug (unique), owner ID, settings, billing plan, and active status.
4. WHEN a WorkspaceMember is created, THE system SHALL enforce uniqueness of the (workspace_id, user_id) pair.
5. THE system SHALL enforce that WorkspaceMember roles are one of: admin, editor, viewer.
6. WHEN a user requests a resource from a workspace the user does not belong to, THE system SHALL deny access.

### Requirement 15: Audit Logging

**User Story:** As a compliance officer, I want all significant actions recorded in an immutable audit log, so that I can review and investigate platform activity.

#### Acceptance Criteria

1. WHEN any mutating action is performed, THE AuditService SHALL create an AuditLog entry with workspace ID, user ID, action name, resource type, resource ID, details, IP address, and timestamp.
2. THE system SHALL store audit log entries as immutable records that cannot be modified or deleted through the API.
3. WHEN `AuditService.query_audit_log()` is called with filters, THE AuditService SHALL return a paginated list of matching audit entries scoped to the specified workspace.
4. THE AuditService SHALL index audit logs by (workspace_id, action), (workspace_id, resource_type), and (created_at) for efficient querying.

### Requirement 16: Cleanup Engine

**User Story:** As a platform operator, I want completed and failed jobs to have their temporary resources cleaned up automatically, so that storage and compute costs are controlled.

#### Acceptance Criteria

1. WHEN `CleanupEngine.cleanup_job()` is called for a job in terminal state (completed, failed, cancelled), THE CleanupEngine SHALL delete all temporary files under `temp/{workspace_id}/{job_id}/` via StorageManager.
2. WHEN `CleanupEngine.cleanup_job()` is called, THE CleanupEngine SHALL release all compute resources associated with the job via ComputeManager.
3. WHEN cleanup completes successfully, THE CleanupEngine SHALL update the Job's cleanup_status to "done".
4. IF cleanup partially fails (storage cleanup succeeds but compute release fails, or vice versa), THEN THE CleanupEngine SHALL set cleanup_status to "partial" with error details.
5. THE CleanupEngine SHALL return a `CleanupResult` with the count of files deleted, bytes freed, list of released resource IDs, and success status.
6. WHEN `CleanupEngine.schedule_cleanup()` is called with a delay, THE CleanupEngine SHALL defer cleanup execution by the specified number of seconds.
7. THE CleanupEngine SHALL only process jobs whose cleanup_status is not already "done".

### Requirement 17: API Gateway Request Handling and Standardized Responses

**User Story:** As a developer, I want all API requests validated, authenticated, and routed through a consistent gateway with a standardized response format, so that the API is reliable, secure, and predictable for all consumers.

#### Acceptance Criteria

1. WHEN a request arrives at the API_Gateway, THE API_Gateway SHALL validate the request payload using Django serializers before processing.
2. WHEN a job submission request is accepted, THE API_Gateway SHALL return HTTP 202 Accepted with the job ID and status.
3. WHEN a resource creation request succeeds, THE API_Gateway SHALL return HTTP 201 Created with the resource representation.
4. IF request validation fails, THEN THE API_Gateway SHALL return HTTP 400 with a list of validation errors.
5. THE API_Gateway SHALL enforce rate limiting per user and per workspace via Django middleware.
6. THE API_Gateway SHALL emit observability signals (metrics, logs, traces) for all requests via ObservabilityManager.
7. THE API_Gateway SHALL support pagination on all list endpoints with a default page size of 50 and maximum of 200.
8. ALL list endpoints SHALL accept `sort_by` and `sort_order` (asc/desc) query parameters to allow sorting by any applicable field. When no sort parameter is provided, the default sort SHALL be by `created_at` descending.
9. ALL list endpoints SHALL accept filter query parameters specific to the resource type (e.g., `status`, `job_type`, `source_type`, `is_active`, `created_after`, `created_before`, `name`, `tags`). Filters SHALL be combinable (AND logic) and the API SHALL ignore unrecognized filter parameters.
10. THE API_Gateway SHALL wrap all API responses in a standardized envelope containing `success` (boolean), `data` (response payload), `message` (human-readable description), and optionally `metadata` (pagination info, counts, or other meta information).
11. WHEN an API request succeeds, THE API_Gateway SHALL return a response with `success` set to `true`, `data` containing the response payload, and `message` containing a success description.
12. WHEN an API request fails, THE API_Gateway SHALL return a response with `success` set to `false`, `data` set to `null`, and `message` containing the error description.
13. WHEN a list endpoint returns paginated results, THE API_Gateway SHALL include pagination details (page, page_size, total_count, total_pages), applied sort (sort_by, sort_order), and active filters in the `metadata` field of the standardized response.
14. THE system SHALL use `drf-spectacular` to auto-generate an OpenAPI 3.0+ specification from all DRF serializers, viewsets, and endpoints.
15. THE system SHALL expose the generated OpenAPI schema at `/api/schema/` and a Swagger UI at `/api/docs/` for interactive API exploration.
16. ALL API views SHALL include `drf-spectacular` decorators (`@extend_schema`) to provide accurate request/response schemas, query parameter documentation, and example payloads for the standardized response envelope.

### Requirement 18: Data Model Validation Rules

**User Story:** As a developer, I want all data models to enforce validation constraints, so that the database maintains integrity.

#### Acceptance Criteria

1. THE system SHALL validate that `Job.status` is one of: pending, queued, running, completed, failed, cancelled.
2. THE system SHALL validate that `Job.priority` is between 1 and 10 inclusive.
3. THE system SHALL validate that `Connector.sync_mode` is one of: full, incremental, cdc.
4. THE system SHALL validate that `QualityRule.severity` is one of: info, warning, critical.
5. THE system SHALL validate that `WorkspaceMember.role` is one of: admin, editor, viewer.
6. THE system SHALL enforce that `DataSource.name` is unique within a workspace.
7. THE system SHALL enforce that `Pipeline.name` is unique within a workspace.
8. THE system SHALL enforce that `AIModel` name and version combination is unique within a workspace.
9. THE system SHALL enforce that `DataObject` name and version combination is unique within a workspace.

### Requirement 19: Credential Security

**User Story:** As a security engineer, I want all data source credentials stored encrypted and never exposed in API responses or logs, so that sensitive information is protected.

#### Acceptance Criteria

1. THE system SHALL store DataSource and DataDestination credentials encrypted via `ConfigManager.store_secret()`, using a provider-agnostic secret reference (`credentials_ref`) in the database.
2. THE system SHALL retrieve credentials only via `ConfigManager.get_secret()` at the time of use.
3. THE system SHALL exclude plaintext credentials from all API responses.
4. THE system SHALL exclude plaintext credentials from all log output.
5. THE system SHALL load provider-specific credentials (API tokens, access keys) from environment variables, not from hardcoded values.

### Requirement 20: Provider Health and Isolation

**User Story:** As a platform operator, I want each provider's health independently monitored and failures isolated, so that a single provider failure does not cascade to unrelated functionality.

#### Acceptance Criteria

1. THE BaseProvider interface SHALL define a `health_check()` method that returns a boolean indicating provider health.
2. WHEN a provider's `health_check()` returns False, THE system SHALL affect only operations that depend on that provider; other managers with healthy providers SHALL continue to function normally.
3. THE system SHALL ensure that each Manager uses exactly one provider at any time, with no silent fallback to a different provider.
4. WHEN a provider change is required, THE system SHALL require a restart or explicit re-initialization of the affected Manager.

### Requirement 21: Error Handling

**User Story:** As a developer, I want the system to handle errors gracefully with clear messages and recovery paths, so that failures are diagnosable and recoverable.

#### Acceptance Criteria

1. IF the WorkflowProvider is unreachable during job submission, THEN THE API_Gateway SHALL return HTTP 503 with a retry-after header and THE JobService SHALL set the job status to FAILED.
2. IF a data source is unreachable during ETL execution, THEN THE WorkflowProvider SHALL retry the activity according to the RetryPolicy (up to 3 attempts with exponential backoff).
3. IF a pipeline step fails, THEN THE Temporal pipeline workflow SHALL mark dependent steps as SKIPPED, allow independent branches to continue, and set the PipelineRun status to PARTIAL_FAILURE.
4. IF the StorageProvider is unavailable during data read/write, THEN THE ComputeManager-dispatched job SHALL retry with backoff; if persistent, the job SHALL be marked FAILED.
5. IF the AuthProvider is unreachable, THEN THE API_Gateway SHALL return HTTP 503; no job processing SHALL occur.
6. IF a provider name in configuration is not registered, THEN THE ProviderRegistry SHALL raise `ProviderNotFoundError` at startup with the list of available providers.
7. IF a provider fails to initialize, THEN THE ProviderRegistry SHALL raise `ProviderInitializationError` with provider-specific error details.

### Requirement 22: Database Indexing and Performance

**User Story:** As a developer, I want database queries to be efficient through proper indexing, so that the platform performs well under load.

#### Acceptance Criteria

1. THE system SHALL maintain composite indexes on Job for (workspace_id, status) and (workspace_id, job_type, status).
2. THE system SHALL maintain an index on Job for (created_at).
3. THE system SHALL maintain indexes on LineageRecord for (source_type, source_id) and (target_type, target_id).
4. THE system SHALL maintain indexes on AuditLog for (workspace_id, action), (workspace_id, resource_type), and (created_at).
5. THE system SHALL use cursor-based or offset pagination on all list endpoints with a default of 50 and maximum of 200 results.
6. THE system SHALL maintain database indexes on commonly sorted and filtered fields (e.g., `created_at`, `status`, `name`, `is_active`) to support efficient pagination, sorting, and filtering.

### Requirement 23: Implementation Scope Constraints

**User Story:** As a project manager, I want the initial implementation limited to default providers only, so that the team delivers a working system before expanding provider support.

#### Acceptance Criteria

1. THE initial implementation SHALL include `MinIOStorageProvider` as the default StorageProvider.
2. THE initial implementation SHALL include `EtcdConfigProvider` as the default ConfigProvider.
3. THE initial implementation SHALL use Django ORM with PostgreSQL as the database backend.
4. THE initial implementation SHALL include `TemporalWorkflowProvider` as the default WorkflowProvider.
5. THE initial implementation SHALL include `KeycloakAuthProvider` as the default AuthProvider.
6. THE initial implementation SHALL include `PrometheusMetricsProvider` as the default MetricsProvider.
7. THE initial implementation SHALL include `LokiLogProvider` as the default LogProvider.
8. THE initial implementation SHALL include `TempoTraceProvider` as the default TraceProvider.
9. THE initial implementation SHALL include `LocalDockerProvider` as the default ComputeProvider.
10. THE initial implementation SHALL include `PolarsEngineProvider` as the default RuntimeEngineProvider.
11. THE initial implementation SHALL define all Manager and Provider abstract interfaces so that future providers can be added without core code changes.
12. THE initial implementation SHALL include `PostgresConnectorProvider` as the default ConnectorProvider, with the ConnectorManager and ConnectorProvider abstract interfaces defined for future connector additions.

### Requirement 24: Deployment Infrastructure

**User Story:** As a platform operator, I want a Docker Compose setup for local development and Kubernetes manifests for production, so that the platform can be deployed consistently across environments.

#### Acceptance Criteria

1. THE system SHALL provide a `docker-compose.yml` file that starts the complete platform for local development, including Django, PostgreSQL, MinIO, etcd, Temporal, Keycloak, Prometheus, Loki, Tempo, and Grafana with Alloy.
2. WHEN a developer runs `docker-compose up`, THE system SHALL start all services with pre-configured networking, health checks, and dependency ordering so that the platform is fully operational.
3. THE Docker Compose setup SHALL expose all necessary ports for local development and include volume mounts for data persistence across restarts.
4. THE Docker Compose setup SHALL include environment variable configuration for all provider connections so that no code changes are needed to run locally.
5. THE system SHALL provide Kubernetes manifests (Deployments, Services, ConfigMaps, Secrets, Ingress) for production deployment of all platform services.
6. THE Kubernetes manifests SHALL define resource requests and limits, liveness and readiness probes, and horizontal pod autoscaling for the Django API Gateway.
7. THE Kubernetes manifests SHALL use ConfigMaps for non-sensitive configuration and Secrets for credentials and API tokens.
8. THE Kubernetes manifests SHALL define Ingress resources for external access to the API Gateway and Grafana dashboard.

### Requirement 25: CORS Configuration

**User Story:** As a frontend developer, I want the backend to support configurable CORS headers, so that the separate frontend application can communicate with the API securely.

#### Acceptance Criteria

1. THE API_Gateway SHALL use `django-cors-headers` middleware to handle Cross-Origin Resource Sharing (CORS).
2. THE system SHALL support configuring allowed origins, methods, and headers via environment variables or settings (e.g., `CORS_ALLOWED_ORIGINS`, `CORS_ALLOW_METHODS`, `CORS_ALLOW_HEADERS`).
3. THE system SHALL default to restrictive CORS settings in production (no wildcard origins) and allow permissive settings (`CORS_ALLOW_ALL_ORIGINS=True`) only in local development via Docker Compose.
4. THE system SHALL support credentials in CORS requests (`CORS_ALLOW_CREDENTIALS=True`) to enable cookie-based or token-based authentication from the frontend.
5. THE system SHALL allow preflight request caching via `CORS_PREFLIGHT_MAX_AGE` to reduce OPTIONS request overhead.

### Requirement 26: API Versioning

**User Story:** As a platform operator, I want all API endpoints versioned via URL path, so that breaking changes can be introduced in new versions without disrupting existing consumers.

#### Acceptance Criteria

1. ALL API endpoints SHALL be served under a versioned URL prefix following the pattern `/api/v{N}/` (e.g., `/api/v1/jobs/`, `/api/v1/pipelines/`).
2. THE system SHALL use DRF's `URLPathVersioning` as the default versioning scheme.
3. WHEN a new API version is introduced, THE system SHALL maintain the previous version's endpoints until a documented deprecation period has passed.
4. THE OpenAPI schema generated by `drf-spectacular` SHALL include the API version in the schema info and group endpoints by version.
5. IF a client requests an unsupported API version, THEN THE API_Gateway SHALL return HTTP 404 with a message indicating the available versions.

### Requirement 27: Health Check and Readiness Endpoints

**User Story:** As a platform operator, I want unified health and readiness endpoints that aggregate all provider statuses, so that load balancers and Kubernetes probes can monitor the platform.

#### Acceptance Criteria

1. THE system SHALL expose a `/health/live` endpoint that returns HTTP 200 if the Django process is running, without checking any external dependencies. This endpoint SHALL NOT require authentication.
2. THE system SHALL expose a `/health/ready` endpoint that aggregates `health_check()` results from all active managers (StorageManager, ConfigManager, WorkflowManager, AuthManager, ObservabilityManager, ComputeManager, RuntimeEngineManager) and returns HTTP 200 only if all providers are healthy. This endpoint SHALL NOT require authentication.
3. WHEN any provider's `health_check()` returns False, THE `/health/ready` endpoint SHALL return HTTP 503 with a response body identifying which providers are unhealthy.
4. THE health check response SHALL follow the standardized response envelope (`success`, `data`, `message`, `metadata`) with `data` containing per-provider health status.
5. THE Kubernetes readiness probe SHALL be configured to use `/health/ready` and the liveness probe SHALL use `/health/live`.

### Requirement 28: Database Migration Strategy

**User Story:** As a developer, I want a clear database migration strategy using Django migrations, so that schema changes are applied safely and support zero-downtime deployments.

#### Acceptance Criteria

1. THE system SHALL use Django's built-in migration framework for all schema changes, with migration files committed to version control.
2. ALL migrations SHALL be backward-compatible with the previous application version to support zero-downtime rolling deployments (i.e., the old code must work with the new schema during rollout).
3. WHEN a destructive schema change is required (column removal, type change), THE system SHALL split it into multiple migrations across releases: first add the new column/deprecate the old, then remove the old in a subsequent release.
4. THE Docker Compose setup SHALL automatically run `python manage.py migrate` on startup to apply pending migrations for local development.
5. THE Kubernetes deployment SHALL run migrations as a pre-deployment Job or init container before rolling out new application pods.
6. THE system SHALL include a `python manage.py check_migrations` CI step that fails if there are unapplied or missing migration files.

### Requirement 29: Dry Run / Preview Mode

**User Story:** As a user, I want to dry-run any ETL, ingestion, or automation job on a small sample of records and see a preview of the output, so that I can validate transformations before committing to a full run.

#### Acceptance Criteria

1. ALL job submission endpoints SHALL accept an optional `dry_run` boolean parameter (default `false`). WHEN `dry_run` is `true`, THE system SHALL execute the job against a limited sample of records instead of the full dataset.
2. THE system SHALL support a configurable sample size for dry runs (default 100 records), overridable per request via a `sample_size` parameter.
3. WHEN a dry run completes, THE system SHALL return a preview response containing: input record count, output record count, sample output rows, schema of the output, and any warnings or validation errors encountered.
4. THE dry run SHALL execute through the same code path as a full run (same RuntimeEngineProvider, same transformation logic, same Temporal activity) but with a `LIMIT` applied to the input data read via StorageManager or ConnectorManager.
5. THE dry run SHALL NOT persist output data to the final destination. Output SHALL be stored temporarily via StorageManager under a `preview/{workspace_id}/{job_id}/` prefix and auto-cleaned after a configurable TTL (default 1 hour).
6. THE dry run Job record SHALL have `job_type` suffixed with `_dry_run` (e.g., `etl_sync_dry_run`, `pipeline_run_dry_run`) to distinguish it from full runs in job listings and metrics.
7. WHEN a pipeline dry run executes, THE system SHALL run all pipeline steps in order but each step SHALL process only the sample subset, and the PipelineRun SHALL be marked with `is_dry_run=True`.
8. THE dry run preview response SHALL follow the standardized response envelope with the preview data in `data` and sample metadata (record counts, schema) in `metadata`.

### Requirement 30: ConnectorManager and Pluggable Data Source Connectors

**User Story:** As a platform operator, I want data source connectors abstracted behind a Manager/Provider pattern, so that new connector types can be added in the future without code changes to the core system.

#### Acceptance Criteria

1. THE system SHALL define a `ConnectorProvider` abstract interface extending `BaseProvider` with methods: `test_connection(config, credentials) -> ConnectionTestResult`, `discover_schema(config, credentials) -> SchemaMetadata`, `read_data(config, credentials, query_params) -> DataStream`, and `write_data(config, credentials, data, write_params) -> WriteResult`.
2. THE system SHALL define a `ConnectorManager` facade that resolves the appropriate `ConnectorProvider` based on the `source_type` or `destination_type` field of a DataSource or DataDestination record.
3. WHEN `ConnectorManager.resolve_connector()` is called with a connector type name (e.g., `"postgres"`, `"mysql"`, `"s3"`, `"api"`), THE ConnectorManager SHALL return the registered ConnectorProvider instance via the ProviderRegistry.
4. THE ConnectorProvider interface SHALL support `discover_schema()` to introspect the remote source and return table names, column names, column types, and row count estimates.
5. THE ConnectorProvider interface SHALL support `read_data()` with parameters for table/query selection, row limit, offset, and optional filter conditions, returning a streaming data iterator.
6. THE ConnectorProvider interface SHALL support `write_data()` with parameters for target table, write mode (append, overwrite, upsert), and batch size.
7. THE initial implementation SHALL include `PostgresConnectorProvider` as the default ConnectorProvider. Future connectors (MySQL, S3, REST API, Salesforce, etc.) SHALL be added by implementing the `ConnectorProvider` interface and registering with the ProviderRegistry.
8. WHEN a DataSource connection test is initiated, THE system SHALL use `ConnectorManager.resolve_connector(source_type)` to get the appropriate provider and call `test_connection()`.
9. WHEN a DataSource schema discovery is requested, THE system SHALL use the resolved ConnectorProvider's `discover_schema()` method.
10. WHEN an ETL sync job reads from a DataSource, THE system SHALL use the resolved ConnectorProvider's `read_data()` method to stream data from the source.
11. THE ConnectorManager SHALL support multiple active connector providers simultaneously (one per connector type), following the same pattern as RuntimeEngineManager.
12. ALL ConnectorProvider implementations SHALL support a `health_check()` method inherited from BaseProvider to verify connectivity to the underlying system.

### Requirement 31: ETL Configuration Serialization Engine

**User Story:** As a user, I want to convert UI-based ETL pipeline configurations into executable code (SQL, Python, YAML) and vice versa, so that I can work in either visual or code mode and switch between them seamlessly.

#### Acceptance Criteria

1. THE system SHALL define a structured ETL configuration model where each pipeline consists of ordered stages, each stage having an `id`, `type` (e.g., filter, join, aggregate, source, sink, transform), `config` (parameters), and optional `dependencies`.
2. THE system SHALL expose a `POST /api/v1/serializer/config-to-code` endpoint that accepts an ETL configuration (JSON) and a target language (`sql`, `python`, `yaml`) and returns the generated code string along with metadata (execution hints, dependencies, runtime engine).
3. THE system SHALL expose a `POST /api/v1/serializer/code-to-config` endpoint that accepts code (SQL, Python, or YAML) and a language type, and returns the reconstructed ETL configuration as structured JSON.
4. THE serialization engine SHALL use a plugin-based transformer architecture where each transformation type (filter, join, aggregate, source, sink, etc.) implements `to_code(config, language) -> str` and `from_code(code, language) -> config` methods.
5. THE serialization engine SHALL maintain an intermediate AST (Abstract Syntax Tree) representation between UI config and code to ensure accurate and lossless round-trip conversion.
6. THE round-trip property SHALL hold: for any valid ETL config C, `code_to_config(config_to_code(C, lang), lang)` SHALL produce a config semantically equivalent to C.
7. THE plugin-based transformer architecture SHALL be extensible so that new transformation types can be added by implementing the transformer interface and registering with a TransformerRegistry, without modifying existing code.
8. THE `config-to-code` endpoint SHALL support generating Python code targeting the RuntimeEngineManager's configured engine (e.g., Polars syntax, Pandas syntax, PySpark syntax) based on a `runtime_engine` parameter in the request.
9. THE serialization engine SHALL validate the ETL configuration before code generation, rejecting invalid stage types, missing required config fields, or circular dependencies with appropriate error messages.
10. BOTH serialization endpoints SHALL follow the standardized response envelope (`success`, `data`, `message`, `metadata`).

### Requirement 32: Code Execution Engine

**User Story:** As a user, I want to execute generated or custom code interactively and view results in real time, so that I can test and iterate on data transformations quickly.

#### Acceptance Criteria

1. THE system SHALL expose a `POST /api/v1/executor/run` endpoint that accepts code (SQL, Python, or other supported language), an execution context (data source connection reference, runtime engine, timeout, memory limits), and returns the execution result containing output data (JSON/tabular), logs, and errors.
2. THE system SHALL expose a WebSocket endpoint `WS /api/v1/executor/stream` that streams execution logs and output in real time for long-running code executions.
3. THE code execution engine SHALL execute code within sandboxed environments via ComputeManager (Docker containers in default LocalDockerProvider) with configurable resource limits (CPU, memory, timeout).
4. THE code execution engine SHALL support executing code against the RuntimeEngineManager's configured engines — SQL queries via ConnectorManager against connected data sources, and Python code via the selected RuntimeEngineProvider (Polars, DuckDB, Pandas, Spark).
5. THE system SHALL support partial execution — running a single stage or a subset of stages from a pipeline, not just the full pipeline.
6. THE code execution engine SHALL run jobs asynchronously, returning a `job_id` immediately via HTTP 202, with results retrievable via polling or WebSocket streaming.
7. THE system SHALL cache execution results for repeated identical executions (same code + same data source + same parameters) with a configurable cache TTL (default 15 minutes) via StorageManager.
8. THE execution result SHALL include: output data (limited to a configurable max rows for preview, default 1000), execution duration, rows processed, runtime engine used, and any warnings or errors.
9. THE code execution engine SHALL enforce per-user and per-workspace execution concurrency limits to prevent resource exhaustion.
10. THE code execution engine SHALL log all execution attempts via AuditService, including the code executed (or a hash for large code blocks), execution context, result status, and duration.
11. ALL execution endpoints SHALL follow the standardized response envelope (`success`, `data`, `message`, `metadata`) for HTTP responses, and the WebSocket stream SHALL send JSON frames with `type` (log, output, error, complete) and `payload` fields.
12. THE system SHALL support a `POST /api/v1/executor/cancel/{job_id}` endpoint to cancel a running execution via WorkflowManager.
