# Requirements Document

## Introduction

The Pipeline Execution Engine extends the existing pipeline infrastructure in DataAgentX to support full end-to-end execution of data pipelines. It introduces dry-run validation, per-component code management, a runtime abstraction layer (supporting Snowflake, Databricks, and DataAgentX runtimes), a system runtimes configuration table, a code-merging mechanism that assembles component code into a single executable query dispatched to the target runtime, per-node data preview, execution metrics collection, live progress streaming via SSE, execution control capabilities (cancel, retry, timeout), schema discovery for introspecting runtime metadata catalogs, DDL operations for managing schema objects directly from the platform, session lifecycle management with workspace-scoped pooling, credential encryption and security, execution history with filtering and pagination, concurrency control to prevent resource conflicts, and error classification for intelligent retry behavior.

## Glossary

- **Pipeline_Execution_Engine**: The subsystem responsible for orchestrating pipeline execution including validation, code assembly, and runtime dispatch.
- **Pipeline_Component**: A single node within a pipeline draft that contains executable code (e.g., a SQL transformation, a staging step).
- **Component_Code**: The executable code string associated with a Pipeline_Component, stored in the database.
- **Runtime_Provider**: An abstract class representing a target execution environment (e.g., Snowflake, Databricks, DataAgentX).
- **RuntimeProviderBase**: The abstract base class defining the contract for all runtime provider implementations, including execution, preview, metrics, status, cancellation, and connection validation methods.
- **System_Runtime**: A database record in the `system_runtimes` table storing configuration for a registered runtime provider.
- **Code_Merger**: The subsystem responsible for gathering all component codes from a pipeline and assembling them into a single merged query in topological order.
- **Merged_Query**: The final assembled query produced by the Code_Merger, ready for dispatch to a Runtime_Provider.
- **Dry_Run**: A validation-only execution mode that performs code merging and validation without dispatching to the runtime.
- **Transfer_Run**: The existing execution log record tracking pipeline run status, metrics, and results.
- **Execution_Metrics**: Performance and resource usage data captured from Snowflake after query execution, including rows produced, bytes scanned, duration, credits consumed, partition pruning stats, and spill-to-disk indicators.
- **Data_Preview**: A limited result set (first N rows) with column metadata, retrievable per-node or for the full pipeline output.
- **Live_Logs**: Real-time streaming of execution progress and state changes via Server-Sent Events (SSE).
- **Query_ID**: Snowflake's unique identifier for a submitted query, used to track status, retrieve results, and fetch metrics.
- **SSE**: Server-Sent Events, a standard for pushing real-time updates from server to client over HTTP.
- **Schema_Discovery**: The capability to introspect a runtime's metadata catalog to list databases, schemas, tables, and column details.
- **DDL_Operation**: A Data Definition Language operation (CREATE, ALTER, DROP) executed against the runtime to manage schema objects.
- **Session_Pool**: A managed collection of reusable runtime sessions scoped to a workspace, avoiding the overhead of creating new connections per execution.
- **Error_Classification**: The categorization of runtime errors into `transient`, `permanent`, or `timeout` to drive retry behavior and user feedback.
- **Concurrency_Control**: The mechanism that prevents multiple simultaneous executions of the same pipeline and enforces workspace-level execution limits.

## Requirements

### Requirement 1: Execute Endpoint Dry-Run Support

**User Story:** As a pipeline developer, I want to validate my pipeline without executing it against the runtime, so that I can catch errors before committing to a full execution.

#### Acceptance Criteria

1. WHEN a POST request is received at `/{id}/execute` with a JSON body containing `dry_run: true`, THE Pipeline_Execution_Engine SHALL perform code merging and validation without dispatching to the Runtime_Provider.
2. WHEN a POST request is received at `/{id}/execute` with a JSON body containing `dry_run: false` or without the `dry_run` field, THE Pipeline_Execution_Engine SHALL perform a full execution including runtime dispatch.
3. WHEN a dry-run execution succeeds, THE Pipeline_Execution_Engine SHALL create a Transfer_Run record with `mode` set to `dry_run` and `status` set to `success`.
4. WHEN a dry-run execution fails validation, THE Pipeline_Execution_Engine SHALL create a Transfer_Run record with `mode` set to `dry_run`, `status` set to `failed`, and the `error` field populated with a descriptive validation error message.
5. WHEN a full execution is requested, THE Pipeline_Execution_Engine SHALL create a Transfer_Run record with `mode` set to `run` and `status` set to `running`.

### Requirement 2: Pipeline Component Code Storage

**User Story:** As a pipeline developer, I want to store and update executable code for each pipeline component, so that the execution engine can assemble and run my pipeline.

#### Acceptance Criteria

1. THE Pipeline_Execution_Engine SHALL store Component_Code as a text column on a `pipeline_components` table, associated with a pipeline ID and a node ID.
2. WHEN a PATCH request is received at `/pipelines/{pipeline_id}/components/{node_id}`, THE Pipeline_Execution_Engine SHALL update only the fields provided in the request body without overwriting other fields on the component record.
3. WHEN a component record does not exist for the given pipeline ID and node ID, THE Pipeline_Execution_Engine SHALL create a new component record with the provided fields.
4. THE Pipeline_Execution_Engine SHALL enforce that each combination of `pipeline_id` and `node_id` is unique within a workspace.
5. WHEN a GET request is received at `/pipelines/{pipeline_id}/components`, THE Pipeline_Execution_Engine SHALL return all component records for the specified pipeline within the workspace.
6. WHEN a GET request is received at `/pipelines/{pipeline_id}/components/{node_id}`, THE Pipeline_Execution_Engine SHALL return the single component record matching the pipeline ID and node ID.

### Requirement 3: Runtime Provider Abstraction Layer

**User Story:** As a platform engineer, I want a pluggable runtime abstraction so that the execution engine can dispatch queries to different execution environments, retrieve data previews, collect metrics, poll query status, cancel queries, and validate connections without coupling to a specific provider.

#### Acceptance Criteria

1. THE Pipeline_Execution_Engine SHALL define a `RuntimeProviderBase` abstract class with the following methods: `validate_query(query: str) -> dict`, `execute_query(query: str, parameters: dict) -> dict`, `get_status() -> dict`, `preview_results(query_id: str, node_id: str, limit: int) -> dict`, `get_execution_metrics(query_id: str) -> dict`, `get_query_status(query_id: str) -> dict`, `cancel_query(query_id: str) -> bool`, `validate_connection() -> bool`, `discover_schema(level: str, database: str = None, schema: str = None, table: str = None) -> dict`, `execute_ddl(operation: str, target: str, definition: dict) -> dict`, `stream_execution_logs(query_ids: dict) -> AsyncGenerator`, `retry_query(query_id: str, node_id: str) -> dict`, `create_session(config: dict) -> Any`, `close_session() -> None`, and `classify_error(error: Exception) -> str`.
2. THE Pipeline_Execution_Engine SHALL implement a `SnowflakeRuntimeProvider` class that extends `RuntimeProviderBase` and uses the Snowflake Python SDK with Snowpark for query execution, result preview, metrics retrieval, status polling, query cancellation, and connection validation.
3. THE Pipeline_Execution_Engine SHALL implement a `DatabricksRuntimeProvider` class that extends `RuntimeProviderBase` as a placeholder with `NotImplementedError` for future implementation.
4. THE Pipeline_Execution_Engine SHALL implement a `DataAgentXRuntimeProvider` class that extends `RuntimeProviderBase` as a placeholder with `NotImplementedError` for future implementation.
5. THE Pipeline_Execution_Engine SHALL provide a `get_runtime_provider(runtime_type: str, config: dict)` factory function that returns the appropriate Runtime_Provider instance based on the `runtime_type` parameter.
6. IF an unsupported `runtime_type` is passed to the factory function, THEN THE Pipeline_Execution_Engine SHALL raise a ValueError with a message listing the supported runtime types.
7. THE `preview_results` method SHALL accept a `query_id`, a `node_id`, and a `limit` parameter and return a dictionary containing rows, column names, and column data types.
8. THE `get_execution_metrics` method SHALL accept a `query_id` and return a dictionary containing rows produced, bytes scanned, execution duration, credits consumed, partition pruning stats, and spill-to-disk indicators.
9. THE `get_query_status` method SHALL accept a `query_id` and return a dictionary containing the current query state (e.g., RUNNING, SUCCESS, FAILED) and associated metadata.
10. THE `cancel_query` method SHALL accept a `query_id` and return a boolean indicating whether the cancellation was successfully submitted.
11. THE `validate_connection` method SHALL return a boolean indicating whether the runtime provider can establish a connection with the configured credentials.
12. THE `discover_schema` method SHALL accept a `level` parameter (one of `databases`, `schemas`, `tables`, `table_details`), optional `database`, `schema`, and `table` parameters, and return a dictionary containing the requested metadata at the specified level.
13. THE `execute_ddl` method SHALL accept an `operation` parameter (one of `create`, `alter`, `drop`), a `target` parameter (one of `database`, `schema`, `table`), and a `definition` dictionary containing the DDL specification, and return a dictionary containing the operation result and status.
14. THE `stream_execution_logs` method SHALL accept a `query_ids` dictionary mapping node_ids to Query_IDs and return an AsyncGenerator that yields log entries containing the Query_ID, node_id, timestamp, and current state as each query transitions between states.
15. THE `retry_query(query_id: str, node_id: str) -> dict` method SHALL re-execute the query associated with the given query_id and node_id and return a dictionary containing the new Query_ID and execution status.
16. THE `create_session` method SHALL accept a configuration dictionary and establish a connection session with the runtime provider, returning the session object.
17. THE `close_session` method SHALL gracefully terminate the active session and release all associated resources.
18. THE `classify_error` method SHALL accept an exception and return a string classification of `transient`, `permanent`, or `timeout`.

### Requirement 4: System Runtimes Table

**User Story:** As a platform administrator, I want to register and manage runtime provider configurations in the database, so that pipelines can reference reusable runtime configurations across the application.

#### Acceptance Criteria

1. THE Pipeline_Execution_Engine SHALL create a `system_runtimes` table with columns: `id` (UUID v7 PK), `workspace_id`, `name` (text, required), `runtime_type` (text, required), `config` (JSONB, required), `status` (text, required), standard audit columns, and soft-delete support.
2. THE Pipeline_Execution_Engine SHALL enforce a unique constraint on `workspace_id` and `name` within the `system_runtimes` table for non-deleted records.
3. THE Pipeline_Execution_Engine SHALL constrain `runtime_type` to the values: `snowflake`, `databricks`, `dataagentx`.
4. THE Pipeline_Execution_Engine SHALL constrain `status` to the values: `active`, `inactive`, `error`.
5. WHEN a GET request is received at `/api/v1/system-runtimes`, THE Pipeline_Execution_Engine SHALL return all non-deleted system runtime records for the workspace.
6. WHEN a POST request is received at `/api/v1/system-runtimes`, THE Pipeline_Execution_Engine SHALL create a new system runtime record with the provided configuration.
7. WHEN a PUT request is received at `/api/v1/system-runtimes/{id}`, THE Pipeline_Execution_Engine SHALL update the specified system runtime record.
8. WHEN a DELETE request is received at `/api/v1/system-runtimes/{id}`, THE Pipeline_Execution_Engine SHALL soft-delete the specified system runtime record.

### Requirement 5: Code Merging

**User Story:** As a pipeline developer, I want the engine to automatically assemble all component codes into a single executable query, so that I do not have to manually combine them.

#### Acceptance Criteria

1. WHEN a pipeline execution is triggered, THE Code_Merger SHALL retrieve all Component_Code records associated with the pipeline.
2. THE Code_Merger SHALL determine execution order by performing a topological sort on the pipeline's node connections from the active draft.
3. IF a cycle is detected in the pipeline's node connections, THEN THE Code_Merger SHALL raise a validation error with a message identifying the nodes involved in the cycle.
4. IF a pipeline component referenced in the draft has no associated Component_Code record, THEN THE Code_Merger SHALL raise a validation error identifying the node that is missing code.
5. THE Code_Merger SHALL concatenate the component codes in topological order, separated by a configurable delimiter (defaulting to a newline followed by a semicolon and newline).
6. WHEN the code merging completes successfully, THE Code_Merger SHALL return the Merged_Query as a single string.

### Requirement 6: Pipeline Execution Orchestration

**User Story:** As a pipeline developer, I want the execution engine to merge my component codes and dispatch the result to the configured runtime, so that my pipeline runs end-to-end with a single API call and I can later inspect per-node results and metrics.

#### Acceptance Criteria

1. WHEN a full execution is triggered, THE Pipeline_Execution_Engine SHALL resolve the System_Runtime associated with the pipeline's configured runtime reference.
2. WHEN a full execution is triggered, THE Pipeline_Execution_Engine SHALL invoke the Code_Merger to produce the Merged_Query.
3. WHEN the Merged_Query is produced, THE Pipeline_Execution_Engine SHALL instantiate the appropriate Runtime_Provider using the factory function and the System_Runtime configuration.
4. WHEN the Runtime_Provider is instantiated, THE Pipeline_Execution_Engine SHALL call `execute_query` on the provider with the Merged_Query.
5. WHEN the runtime execution completes successfully, THE Pipeline_Execution_Engine SHALL update the Transfer_Run record with `status` set to `success`, `phase` set to `completed`, and `completed_at` set to the current timestamp.
6. IF the runtime execution fails, THEN THE Pipeline_Execution_Engine SHALL update the Transfer_Run record with `status` set to `failed`, `phase` set to `failed`, `error` populated with the failure message, and `completed_at` set to the current timestamp.
7. THE Pipeline_Execution_Engine SHALL record `duration_ms` on the Transfer_Run as the elapsed time from `started_at` to `completed_at`.
8. WHILE executing each Pipeline_Component, THE Pipeline_Execution_Engine SHALL store the Snowflake Query_ID returned for that component in the Transfer_Run `metrics` JSONB field under a `query_ids` key, mapping each `node_id` to its corresponding Query_ID.
9. WHEN execution completes, THE Pipeline_Execution_Engine SHALL persist the collected Execution_Metrics for the overall run in the Transfer_Run `metrics` JSONB field.

### Requirement 7: Data Preview

**User Story:** As a pipeline developer, I want to preview the output data of individual nodes and the final pipeline result after execution, so that I can verify correctness without querying the target system directly.

#### Acceptance Criteria

1. THE RuntimeProviderBase SHALL define a `preview_results(query_id: str, node_id: str, limit: int) -> dict` method as a separate abstract method dedicated to data preview retrieval.
2. WHEN a GET request is received at `/pipelines/{id}/runs/{run_id}/nodes/{node_id}/preview`, THE Pipeline_Execution_Engine SHALL return a preview of the result set for the specified node.
3. WHEN a GET request is received at `/pipelines/{id}/runs/{run_id}/preview`, THE Pipeline_Execution_Engine SHALL return a preview of the final pipeline output (the last node in topological order).
4. THE Data_Preview response SHALL include the column names, column data types, and the first N rows of the result set.
5. THE Data_Preview endpoint SHALL accept an optional `limit` query parameter with a default value of 100 rows.
6. WHEN a string value in the result set exceeds 1000 characters, THE Pipeline_Execution_Engine SHALL truncate the value to 1000 characters and append an ellipsis indicator.
7. THE Pipeline_Execution_Engine SHALL use the stored Query_ID from the Transfer_Run `metrics.query_ids` mapping to retrieve preview data for the requested node.
8. IF the requested node has no stored Query_ID in the Transfer_Run record, THEN THE Pipeline_Execution_Engine SHALL return a 404 response with a message indicating that no execution data is available for the specified node.

### Requirement 8: Execution Metrics

**User Story:** As a pipeline developer, I want to view detailed execution metrics for my pipeline runs, so that I can identify performance bottlenecks and optimize resource usage.

#### Acceptance Criteria

1. THE RuntimeProviderBase SHALL define a `get_execution_metrics(query_id: str) -> dict` method as a separate abstract method dedicated to metrics retrieval.
2. WHEN a GET request is received at `/pipelines/{id}/runs/{run_id}/metrics`, THE Pipeline_Execution_Engine SHALL return execution metrics for the specified run.
3. THE Execution_Metrics response SHALL include: rows produced or affected per statement, bytes scanned, execution duration per statement and total, credits consumed (from Snowflake QUERY_HISTORY), partition pruning statistics, and spill-to-disk indicators.
4. THE Pipeline_Execution_Engine SHALL store Execution_Metrics in the Transfer_Run `metrics` JSONB field after every completed run so that metrics can be retrieved without querying the runtime provider.
5. WHEN the `metrics` field on the Transfer_Run record already contains cached metrics, THE Pipeline_Execution_Engine SHALL return the cached metrics without querying the runtime provider.
6. WHEN a `refresh=true` query parameter is provided on the metrics endpoint, THE Pipeline_Execution_Engine SHALL query the runtime provider for fresh metrics using the stored Query_IDs and update the Transfer_Run record.
7. THE Execution_Metrics response SHALL include a per-node breakdown keyed by `node_id`, with each entry containing that node's individual metrics.
8. IF the runtime provider is unavailable when fresh metrics are requested, THEN THE Pipeline_Execution_Engine SHALL return the cached metrics with a warning indicating that the data may be stale.

### Requirement 9: Live Logs and Progress Streaming

**User Story:** As a pipeline developer, I want to see real-time execution progress and log entries as my pipeline runs, so that I can monitor long-running pipelines without polling.

#### Acceptance Criteria

1. THE RuntimeProviderBase SHALL define a `stream_execution_logs(query_ids: dict) -> AsyncGenerator` method as a separate abstract method dedicated to streaming execution logs from the runtime.
2. WHEN a GET request is received at `/pipelines/{id}/runs/{run_id}/logs/stream`, THE Pipeline_Execution_Engine SHALL invoke the `stream_execution_logs` method on the Runtime_Provider and return a streaming response using FastAPI Server-Sent Events (SSE).
3. WHILE a pipeline execution is in progress, THE Pipeline_Execution_Engine SHALL stream log entries containing the Query_ID, node_id, timestamp, and current state (e.g., QUEUED, RUNNING, SUCCESS, FAILED) for each executing component.
4. WHEN a runtime query transitions between states (RUNNING to SUCCESS or RUNNING to FAILED), THE Runtime_Provider's `stream_execution_logs` method SHALL yield a log entry with the state change details.
5. THE Pipeline_Execution_Engine SHALL append each log entry to the Transfer_Run `tasks` JSONB array so that the full execution log is persisted for later retrieval.
6. WHEN the pipeline execution completes (all nodes succeed or a node fails), THE Pipeline_Execution_Engine SHALL emit a final SSE event with type `complete` or `error` and close the stream.
7. IF the SSE client disconnects before execution completes, THE Pipeline_Execution_Engine SHALL continue execution and persist logs to the Transfer_Run record without interruption.
8. WHEN a GET request is received at `/pipelines/{id}/runs/{run_id}/logs`, THE Pipeline_Execution_Engine SHALL return the persisted log entries from the Transfer_Run `tasks` array as a standard JSON response.
9. THE SnowflakeRuntimeProvider SHALL implement `stream_execution_logs` by polling Snowflake query history for state transitions and yielding log entries as an async generator.

### Requirement 10: Execution Control

**User Story:** As a pipeline developer, I want to cancel running queries, retry failed nodes, and configure timeouts, so that I have control over pipeline execution behavior.

#### Acceptance Criteria

1. THE RuntimeProviderBase SHALL define `cancel_query(query_id: str) -> bool` and `retry_query(query_id: str, node_id: str) -> dict` as separate abstract methods dedicated to execution control, so that all runtime providers implement cancellation and retry logic.
2. WHEN a POST request is received at `/pipelines/{id}/runs/{run_id}/cancel`, THE Pipeline_Execution_Engine SHALL invoke `cancel_query` on the Runtime_Provider for all currently running Query_IDs associated with the run.
3. WHEN a cancellation is successfully submitted, THE Pipeline_Execution_Engine SHALL update the Transfer_Run record with `status` set to `cancelled` and `completed_at` set to the current timestamp.
4. IF the runtime provider reports that a query cannot be cancelled (already completed or not found), THEN THE Pipeline_Execution_Engine SHALL return a 409 response with a message indicating the current query state.
5. WHEN a POST request is received at `/pipelines/{id}/runs/{run_id}/retry`, THE Pipeline_Execution_Engine SHALL invoke `retry_query` on the Runtime_Provider for each failed node, creating a new Transfer_Run record linked to the same pipeline.
6. THE Pipeline_Execution_Engine SHALL support a configurable `retry_count` (default 0) on the pipeline execution request, specifying the number of automatic retries for failed nodes before marking the run as failed.
7. THE Pipeline_Execution_Engine SHALL support a `node_timeout_ms` configuration per Pipeline_Component, specifying the maximum execution time for a single node before it is cancelled and marked as timed out.
8. THE Pipeline_Execution_Engine SHALL support a `pipeline_timeout_ms` configuration on the pipeline execution request, specifying the maximum total execution time for the entire pipeline run.
9. IF a node exceeds its configured `node_timeout_ms`, THEN THE Pipeline_Execution_Engine SHALL invoke `cancel_query` on the Runtime_Provider for that node and mark the node as `timed_out` in the Transfer_Run tasks.
10. IF the total pipeline execution exceeds `pipeline_timeout_ms`, THEN THE Pipeline_Execution_Engine SHALL invoke `cancel_query` on the Runtime_Provider for all running queries and update the Transfer_Run with `status` set to `failed` and `error` indicating a pipeline timeout.
11. THE SnowflakeRuntimeProvider SHALL implement `cancel_query` using the Snowflake Python SDK to cancel a running query by its Query_ID, and `retry_query` by re-submitting the original SQL for the specified node.

### Requirement 11: Schema Discovery API

**User Story:** As a pipeline developer, I want to discover the schema of my runtime's metadata catalog (databases, schemas, tables, and column details), so that I can browse and understand the data structures available for my pipelines.

#### Acceptance Criteria

1. THE RuntimeProviderBase SHALL define a `discover_schema(level: str, database: str = None, schema: str = None, table: str = None) -> dict` method as a separate abstract method dedicated to Schema_Discovery.
2. WHEN a GET request is received at `/api/v1/system-runtimes/{id}/schema`, THE Pipeline_Execution_Engine SHALL invoke the `discover_schema` method on the appropriate Runtime_Provider instance.
3. WHEN the `level` query parameter is set to `databases`, THE Pipeline_Execution_Engine SHALL return a list of all accessible database names from the runtime.
4. WHEN the `level` query parameter is set to `schemas` and a `database` parameter is provided, THE Pipeline_Execution_Engine SHALL return a list of all schema names within the specified database.
5. WHEN the `level` query parameter is set to `tables` and both `database` and `schema` parameters are provided, THE Pipeline_Execution_Engine SHALL return a list of all table names within the specified schema.
6. WHEN the `level` query parameter is set to `table_details` and `database`, `schema`, and `table` parameters are provided, THE Pipeline_Execution_Engine SHALL return full table details including column names, data types, nullable flags, primary key indicators, and constraint information.
7. IF a required parameter for the requested level is missing (e.g., `database` not provided when `level` is `schemas`), THEN THE Pipeline_Execution_Engine SHALL return a 400 response with a message indicating the missing parameter.
8. THE SnowflakeRuntimeProvider SHALL implement `discover_schema` using Snowpark methods or equivalent SQL commands (`SHOW DATABASES`, `SHOW SCHEMAS`, `SHOW TABLES`, `DESCRIBE TABLE`) to retrieve metadata at each level.
9. IF the runtime provider cannot connect or the requested object does not exist, THEN THE Pipeline_Execution_Engine SHALL return an appropriate error response with a descriptive message.

### Requirement 12: Schema DDL Operations

**User Story:** As a pipeline developer, I want to create, alter, and drop schema objects (databases, schemas, tables) on my runtime, so that I can manage the data structures required by my pipelines directly from the platform.

#### Acceptance Criteria

1. THE RuntimeProviderBase SHALL define an `execute_ddl(operation: str, target: str, definition: dict) -> dict` method as a separate abstract method dedicated to DDL_Operation execution.
2. WHEN a POST request is received at `/api/v1/system-runtimes/{id}/ddl`, THE Pipeline_Execution_Engine SHALL invoke the `execute_ddl` method on the appropriate Runtime_Provider instance.
3. THE `execute_ddl` method SHALL support `operation` values of `create`, `alter`, and `drop`.
4. THE `execute_ddl` method SHALL support `target` values of `database`, `schema`, and `table`.
5. WHEN the `operation` is `create` and the `target` is `table`, THE `definition` dictionary SHALL contain `database`, `schema`, `table_name`, and a `columns` array where each entry specifies `name`, `data_type`, `nullable`, and optional constraint information.
6. WHEN the `operation` is `alter` and the `target` is `table`, THE `definition` dictionary SHALL contain `database`, `schema`, `table_name`, and an `alterations` array where each entry specifies the alteration type (`add_column`, `modify_column`, `rename_column`, `drop_column`) and the relevant column details.
7. WHEN the `operation` is `drop`, THE `definition` dictionary SHALL contain the fully qualified name of the target object (`database`, and optionally `schema` and `table_name` depending on the target level).
8. THE Pipeline_Execution_Engine SHALL validate the DDL definition before execution by checking required fields, valid data types, and structural correctness, returning a 400 response with validation errors if the definition is invalid.
9. THE SnowflakeRuntimeProvider SHALL implement `execute_ddl` by generating and executing appropriate DDL SQL statements via the Snowflake Python SDK.
10. WHEN a DDL_Operation completes successfully, THE Pipeline_Execution_Engine SHALL return a response containing the operation status (`success`), the generated SQL statement, and any relevant metadata (e.g., object name created).
11. IF a DDL_Operation fails at the runtime level, THEN THE Pipeline_Execution_Engine SHALL return an error response containing the operation status (`failed`), the generated SQL statement, and the error message from the runtime.
12. WHEN a `dry_run: true` field is included in the request body, THE Pipeline_Execution_Engine SHALL validate the DDL definition and return the generated SQL statement without executing it against the runtime.

### Requirement 13: Connection and Session Management

**User Story:** As a platform engineer, I want runtime providers to manage session lifecycles with pooling and reuse, so that the system avoids the overhead of creating new connections per execution and handles failures gracefully.

#### Acceptance Criteria

1. THE RuntimeProviderBase SHALL define `create_session(config: dict) -> Any` and `close_session() -> None` as abstract methods that all runtime provider implementations must implement.
2. WHEN `create_session` is invoked, THE Runtime_Provider SHALL establish a connection session using the provided configuration dictionary and return the session object.
3. WHEN `close_session` is invoked, THE Runtime_Provider SHALL gracefully terminate the active session and release all associated resources.
4. THE Pipeline_Execution_Engine SHALL maintain a Session_Pool scoped to each workspace, reusing existing sessions across multiple pipeline executions within the same workspace.
5. WHEN a pipeline execution is triggered, THE Pipeline_Execution_Engine SHALL retrieve an existing session from the Session_Pool for the workspace rather than creating a new session.
6. IF no active session exists in the Session_Pool for the workspace, THEN THE Pipeline_Execution_Engine SHALL invoke `create_session` with the System_Runtime configuration to establish a new session.
7. WHEN a session encounters an unrecoverable error, THE Pipeline_Execution_Engine SHALL invoke `close_session`, remove the session from the Session_Pool, and create a new session on the next execution request.
8. THE Pipeline_Execution_Engine SHALL implement a session health check that validates session liveness before reuse, invoking `close_session` and `create_session` if the session is no longer responsive.
9. WHEN a pipeline execution specifies execution context parameters (warehouse, database, schema, role), THE Pipeline_Execution_Engine SHALL set the execution context on the session before dispatching queries.
10. THE SnowflakeRuntimeProvider SHALL implement `create_session` using `snowflake.snowpark.Session.builder` with connection parameters sourced from the `system_runtimes.config` JSONB field.
11. THE SnowflakeRuntimeProvider SHALL implement `close_session` by calling `session.close()` on the active Snowpark session.
12. IF an exception occurs during pipeline execution, THEN THE Pipeline_Execution_Engine SHALL invoke `close_session` in a finally block to ensure the session is released regardless of the execution outcome.

### Requirement 14: Credential Security

**User Story:** As a platform administrator, I want sensitive credentials stored in system runtime configurations to be encrypted and never exposed in API responses, so that the platform protects access credentials from unauthorized disclosure.

#### Acceptance Criteria

1. THE Pipeline_Execution_Engine SHALL encrypt sensitive fields within the `system_runtimes.config` JSONB column at rest using the application's `ENCRYPTION_KEY` from settings.
2. THE Pipeline_Execution_Engine SHALL support multiple authentication methods per runtime provider: password-based, key-pair, and OAuth token.
3. THE Pipeline_Execution_Engine SHALL store the authentication method type alongside credentials in the `system_runtimes.config` field so that the Runtime_Provider can determine the appropriate authentication flow.
4. WHEN a GET request returns system runtime records, THE Pipeline_Execution_Engine SHALL mask all sensitive credential fields in the response, displaying only the last 4 characters or `****` for shorter values.
5. WHEN a POST request is received at `/api/v1/system-runtimes/{id}/test-connection`, THE Pipeline_Execution_Engine SHALL decrypt the stored credentials, invoke `validate_connection()` on the appropriate Runtime_Provider, and return the connection test result.
6. WHEN a `test-connection` request is received for a runtime that has not yet been saved, THE Pipeline_Execution_Engine SHALL accept credentials in the request body and validate them without persisting.
7. THE Pipeline_Execution_Engine SHALL support credential rotation by allowing updates to credential fields without disrupting active sessions in the Session_Pool.
8. WHEN credentials are rotated for a System_Runtime that has active sessions, THE Pipeline_Execution_Engine SHALL mark existing sessions for graceful replacement on their next health check cycle rather than terminating them immediately.
9. IF the `ENCRYPTION_KEY` is not configured in settings, THEN THE Pipeline_Execution_Engine SHALL refuse to start and log an error indicating that credential encryption is required.
10. THE Pipeline_Execution_Engine SHALL log credential access events (creation, rotation, test-connection) to the audit log without including the credential values.

### Requirement 15: Execution History and Audit

**User Story:** As a pipeline developer, I want to query the execution history of my pipelines with filtering and pagination, so that I can track run outcomes and identify performance trends over time.

#### Acceptance Criteria

1. WHEN a GET request is received at `/pipelines/{id}/runs`, THE Pipeline_Execution_Engine SHALL return all Transfer_Run records associated with the specified pipeline within the workspace.
2. THE Pipeline_Execution_Engine SHALL support filtering Transfer_Run records by `status` (running, success, failed, cancelled), date range on `started_at`, `triggered_by` value, and `mode` (run, dry_run).
3. THE Pipeline_Execution_Engine SHALL support pagination on the `/pipelines/{id}/runs` endpoint using the existing cursor-based or offset-based pagination pattern.
4. THE Pipeline_Execution_Engine SHALL include summary metrics in each Transfer_Run list item: `duration_ms`, `status`, total node count, and completed node count.
5. WHEN a `compare=true` query parameter is provided, THE Pipeline_Execution_Engine SHALL include performance trending data comparing the current page of runs against historical averages for duration and resource consumption.
6. THE Pipeline_Execution_Engine SHALL enforce pipeline-scoped access, returning only Transfer_Run records that belong to the specified pipeline and workspace.
7. THE Pipeline_Execution_Engine SHALL order Transfer_Run records by `started_at` descending by default, with support for ascending order via a `sort` query parameter.

### Requirement 16: Concurrency Control

**User Story:** As a platform engineer, I want to prevent multiple simultaneous executions of the same pipeline and enforce workspace-level execution limits, so that the system avoids resource conflicts and protects against runaway executions.

#### Acceptance Criteria

1. WHEN a pipeline execution is requested, THE Pipeline_Execution_Engine SHALL check whether the same pipeline already has a Transfer_Run record with `status` equal to `running`.
2. IF the pipeline already has an active running Transfer_Run, THEN THE Pipeline_Execution_Engine SHALL return a 409 Conflict response containing the active run ID.
3. WHEN the execution request includes a `force: true` flag, THE Pipeline_Execution_Engine SHALL bypass the per-pipeline Concurrency_Control check and allow the execution to proceed.
4. THE Pipeline_Execution_Engine SHALL enforce a configurable maximum number of concurrent executions per workspace, stored in workspace settings or system configuration.
5. IF the workspace concurrent execution limit is reached, THEN THE Pipeline_Execution_Engine SHALL return a 429 Too Many Requests response indicating the limit and the number of currently running executions.
6. THE Pipeline_Execution_Engine SHALL maintain a `running_since` timestamp on each active Transfer_Run and compare it against a configurable stale threshold.
7. IF a Transfer_Run has been in `running` status for longer than the configured stale threshold, THEN THE Pipeline_Execution_Engine SHALL treat the run as a zombie and allow new executions for that pipeline regardless of the concurrency check.
8. WHEN a zombie run is detected during a concurrency check, THE Pipeline_Execution_Engine SHALL update the zombie Transfer_Run record with `status` set to `failed` and `error` indicating a stale execution timeout.

### Requirement 17: Error Classification

**User Story:** As a pipeline developer, I want runtime errors to be classified by type so that the system can intelligently retry transient failures and immediately surface permanent errors, giving me clear feedback on what went wrong.

#### Acceptance Criteria

1. THE Pipeline_Execution_Engine SHALL define three error categories: `transient` (network timeout, warehouse suspended, resource contention), `permanent` (syntax error, permission denied, object not found), and `timeout` (node or pipeline timeout exceeded).
2. THE RuntimeProviderBase SHALL define a `classify_error(error: Exception) -> str` abstract method that accepts an exception and returns one of the three error category strings.
3. WHEN a runtime execution fails, THE Pipeline_Execution_Engine SHALL invoke `classify_error` on the Runtime_Provider to determine the error category before deciding on retry behavior.
4. WHEN an error is classified as `transient`, THE Pipeline_Execution_Engine SHALL automatically retry the failed operation up to the configured `retry_count` from Requirement 10.
5. WHEN an error is classified as `permanent`, THE Pipeline_Execution_Engine SHALL immediately mark the node as failed and surface the error to the user without retrying.
6. WHEN an error is classified as `timeout`, THE Pipeline_Execution_Engine SHALL mark the node as `timed_out` and surface the error to the user without retrying.
7. THE Pipeline_Execution_Engine SHALL store the error category in the Transfer_Run record alongside the error message in the `error` field or `metrics` JSONB.
8. THE SnowflakeRuntimeProvider SHALL implement `classify_error` by mapping Snowflake error codes to categories (e.g., `002003` syntax error maps to `permanent`, `000625` warehouse suspended maps to `transient`).
9. THE SnowflakeRuntimeProvider SHALL include the Snowflake Query_ID in error responses so that users can cross-reference the error in the Snowflake console.
10. IF `classify_error` encounters an unrecognized error code, THEN THE Runtime_Provider SHALL default to classifying the error as `transient` to allow retry attempts.
