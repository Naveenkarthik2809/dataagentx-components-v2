# Requirements Document

## Introduction

This document defines the requirements for the Databricks Runtime Provider implementation within the DataAgentX platform. The provider implements all abstract methods from RuntimeProviderBase using the `databricks-sdk` library, enabling Databricks SQL Warehouse connectivity, query execution via the SQL Statement Execution API, Unity Catalog discovery, error classification, and full pipeline integration. The implementation achieves feature parity with the existing SnowflakeRuntimeProvider while respecting Databricks-specific semantics (Unity Catalog three-level namespace, Delta Lake DDL, SQL Statement API async model, and backtick identifier quoting).

## Glossary

- **DatabricksRuntimeProvider**: The concrete RuntimeProviderBase implementation that connects to Databricks SQL Warehouses via the `databricks-sdk` library and executes queries through the SQL Statement Execution API.
- **WorkspaceClient**: The top-level client from `databricks-sdk` that provides access to all Databricks workspace APIs including SQL Statement Execution, Unity Catalog, and workspace management.
- **SQL_Statement_Execution_API**: The REST-based Databricks API that submits SQL statements for execution on a SQL Warehouse, returning a `statement_id` for async status polling, result retrieval, and cancellation.
- **SQL_Warehouse**: A Databricks compute resource (formerly SQL Endpoint) that executes SQL queries against data stored in Unity Catalog.
- **Unity_Catalog**: The Databricks governance layer providing a three-level namespace (catalog.schema.table) for data discovery, access control, and metadata management.
- **PAT_Authentication**: Personal Access Token authentication where a user-generated token is passed as a bearer credential to the Databricks workspace.
- **OAuth_Authentication**: OAuth 2.0 machine-to-machine authentication using service principals for production workloads (future-ready, not initially required).
- **Statement_ID**: A unique identifier returned by the SQL Statement Execution API upon query submission, used for status polling, result retrieval, and cancellation.
- **ErrorClassifier**: The shared utility that maps runtime-specific error codes and messages into categories: transient, permanent, or timeout.
- **SessionPoolManager**: The existing connection pool manager that creates and manages provider sessions via the `create_session(config)` interface.
- **RuntimeProviderBase**: The abstract base class defining 15 abstract methods plus opt-in methods that all runtime providers must implement.
- **Runtime_Registry**: The decorator-based registration system (`@register_runtime_provider`) that maps runtime type strings to provider classes.
- **PipelineContext**: The execution context object carrying `runtime_type` and `runtime_config` during pipeline execution, used by components to obtain a provider instance.

## Requirements

### Requirement 1: Provider Registration and Session Management

**User Story:** As a platform developer, I want the Databricks provider to register itself in the runtime registry and manage WorkspaceClient sessions, so that it can be instantiated and used through the standard provider factory.

#### Acceptance Criteria

1. WHEN the `databricks` module is imported, THE DatabricksRuntimeProvider SHALL register itself in the RUNTIME_PROVIDER_REGISTRY under the key "databricks" via the `@register_runtime_provider("databricks")` decorator.
2. WHEN `create_session(config)` is called with a config dict containing `host`, `token`, and `http_path`, THE DatabricksRuntimeProvider SHALL instantiate a WorkspaceClient using lazy-imported `databricks-sdk` and store it as the active session.
3. WHEN `create_session(config)` is called with `auth_method` set to "pat", THE DatabricksRuntimeProvider SHALL authenticate using the Personal Access Token from the `token` config field.
4. WHEN `create_session(config)` is called with `auth_method` set to "oauth", THE DatabricksRuntimeProvider SHALL configure the WorkspaceClient with OAuth credentials from the `client_id` and `client_secret` config fields.
5. WHEN `close_session()` is called, THE DatabricksRuntimeProvider SHALL release the WorkspaceClient reference and set the internal session to None.
6. IF `databricks-sdk` is not installed, THEN THE DatabricksRuntimeProvider SHALL raise an ImportError with a message indicating the required package.
7. WHEN any method requiring an active session is called without a prior `create_session()`, THE DatabricksRuntimeProvider SHALL raise a RuntimeError indicating no active session exists.

### Requirement 2: Query Execution via SQL Statement Execution API

**User Story:** As a pipeline developer, I want to execute SQL queries against Databricks SQL Warehouses with per-statement query ID tracking, so that multi-statement pipelines can track individual statement outcomes.

#### Acceptance Criteria

1. WHEN `execute_query(query)` is called with a SQL string containing multiple statements separated by semicolons, THE DatabricksRuntimeProvider SHALL split the query into individual statements and execute each statement separately via the SQL Statement Execution API.
2. WHEN a statement is submitted to the SQL Statement Execution API, THE DatabricksRuntimeProvider SHALL use the `warehouse_id` derived from the `http_path` config value.
3. WHEN a statement is submitted, THE DatabricksRuntimeProvider SHALL set the default catalog and schema from the config values `catalog` and `schema` as the execution context.
4. WHEN a statement execution completes, THE DatabricksRuntimeProvider SHALL return a dict mapping statement indices (as string keys) to their corresponding `statement_id` values.
5. IF a statement execution fails, THEN THE DatabricksRuntimeProvider SHALL log the error, store None for that statement index in the result dict, and raise the exception.
6. WHEN `execute_query(query)` is called with an empty or whitespace-only query, THE DatabricksRuntimeProvider SHALL return an empty dict without making API calls.

### Requirement 3: Query Status Tracking

**User Story:** As a pipeline orchestrator, I want to poll the execution status of submitted statements, so that the system can track when queries complete or fail.

#### Acceptance Criteria

1. WHEN `get_query_status(query_id)` is called with a valid statement_id, THE DatabricksRuntimeProvider SHALL call the SQL Statement Execution API to retrieve the current statement status.
2. WHEN the API returns a status, THE DatabricksRuntimeProvider SHALL return a dict containing `query_id`, `status` (mapped to uppercase: PENDING, RUNNING, SUCCEEDED, FAILED, CANCELLED), and `error_message` (populated when status is FAILED).
3. IF the statement_id does not exist or the API returns an error, THEN THE DatabricksRuntimeProvider SHALL return a dict with status "UNKNOWN" and a None error_message.

### Requirement 4: Query Cancellation

**User Story:** As a pipeline orchestrator, I want to cancel running queries on the Databricks SQL Warehouse, so that resources are freed when pipelines are stopped or timed out.

#### Acceptance Criteria

1. WHEN `cancel_query(query_id)` is called with a valid statement_id, THE DatabricksRuntimeProvider SHALL call the SQL Statement Execution API cancel endpoint for that statement.
2. WHEN cancellation is successfully submitted, THE DatabricksRuntimeProvider SHALL return True.
3. IF cancellation fails due to the statement being already completed or an API error, THEN THE DatabricksRuntimeProvider SHALL log the error and return False.

### Requirement 5: Query Metrics Retrieval

**User Story:** As a platform operator, I want to retrieve execution metrics for completed queries, so that I can monitor performance and resource consumption.

#### Acceptance Criteria

1. WHEN `get_execution_metrics(query_id)` is called with a valid statement_id, THE DatabricksRuntimeProvider SHALL retrieve the statement result metadata from the SQL Statement Execution API.
2. WHEN metrics are retrieved, THE DatabricksRuntimeProvider SHALL return a dict containing `query_id`, `rows_produced`, `bytes_scanned`, `execution_time_ms`, `status`, `start_time`, and `end_time`.
3. IF metrics are not available for the given statement_id, THEN THE DatabricksRuntimeProvider SHALL return a dict with `query_id` and an `error` field indicating no metrics were found.

### Requirement 6: Result Preview

**User Story:** As a pipeline developer, I want to preview a limited result set from a completed query, so that I can verify correctness during development and debugging.

#### Acceptance Criteria

1. WHEN `preview_results(query_id, node_id, limit)` is called with a valid statement_id, THE DatabricksRuntimeProvider SHALL retrieve the result data from the SQL Statement Execution API.
2. WHEN results are retrieved, THE DatabricksRuntimeProvider SHALL return a dict containing `node_id`, `columns` (list of column names), `column_types` (list of type strings), `rows` (list of row dicts), and `row_count`.
3. WHEN a column value is a string longer than 1000 characters, THE DatabricksRuntimeProvider SHALL truncate the value to 1000 characters followed by an ellipsis character.
4. WHEN the result set exceeds the `limit` parameter, THE DatabricksRuntimeProvider SHALL return only the first `limit` rows.

### Requirement 7: Connection Validation

**User Story:** As a platform operator, I want to verify that the Databricks runtime connection is healthy before executing pipelines, so that failures are detected early.

#### Acceptance Criteria

1. WHEN `validate_connection()` is called, THE DatabricksRuntimeProvider SHALL execute the statement "SELECT 1" via the SQL Statement Execution API.
2. WHEN the statement executes successfully, THE DatabricksRuntimeProvider SHALL return True.
3. IF the statement execution fails for any reason, THEN THE DatabricksRuntimeProvider SHALL log the error and return False.

### Requirement 8: Query Validation

**User Story:** As a pipeline developer, I want to validate SQL queries without executing them, so that syntax errors are caught before pipeline submission.

#### Acceptance Criteria

1. WHEN `validate_query(query)` is called with a SQL string, THE DatabricksRuntimeProvider SHALL split the query into individual statements and validate each by executing an EXPLAIN statement via the SQL Statement Execution API.
2. WHEN all statements are valid, THE DatabricksRuntimeProvider SHALL return a dict with `valid` set to True and a `statements` list containing per-statement validation results.
3. IF any statement fails validation, THEN THE DatabricksRuntimeProvider SHALL return a dict with `valid` set to False and the `statements` list containing error details for the failed statements.

### Requirement 9: Schema Discovery via Unity Catalog

**User Story:** As a pipeline developer, I want to discover catalogs, schemas, tables, and table details from Unity Catalog, so that I can configure pipeline inputs and outputs.

#### Acceptance Criteria

1. WHEN `discover_schema(level="databases")` is called, THE DatabricksRuntimeProvider SHALL list all accessible catalogs via the Unity Catalog REST API and return them as a dict with `level` "databases" and an `items` list.
2. WHEN `discover_schema(level="schemas", database=catalog_name)` is called, THE DatabricksRuntimeProvider SHALL list all schemas within the specified catalog via the Unity Catalog REST API.
3. WHEN `discover_schema(level="tables", database=catalog_name, schema=schema_name)` is called, THE DatabricksRuntimeProvider SHALL list all tables within the specified catalog and schema via the Unity Catalog REST API.
4. WHEN `discover_schema(level="table_details", database=catalog_name, schema=schema_name, table=table_name)` is called, THE DatabricksRuntimeProvider SHALL retrieve column metadata (name, data type, nullable, comment) via the Unity Catalog REST API.
5. IF a required parameter is missing for the requested discovery level, THEN THE DatabricksRuntimeProvider SHALL raise a ValueError with a message specifying the missing parameter.

### Requirement 10: DDL Execution

**User Story:** As a pipeline developer, I want to execute DDL operations (create, alter, drop) on Databricks objects, so that pipelines can create target tables and manage schema evolution.

#### Acceptance Criteria

1. WHEN `execute_ddl(operation, target, definition)` is called, THE DatabricksRuntimeProvider SHALL generate Databricks-compatible DDL SQL using Delta Lake syntax and execute it via the SQL Statement Execution API.
2. WHEN the operation is "create" and target is "table", THE DatabricksRuntimeProvider SHALL generate CREATE TABLE DDL with Delta format, supporting PARTITIONED BY, TBLPROPERTIES, and COMMENT clauses.
3. WHEN the operation is "create" and target is "database", THE DatabricksRuntimeProvider SHALL generate CREATE CATALOG or CREATE SCHEMA DDL depending on the context.
4. WHEN the definition includes `dry_run` set to True, THE DatabricksRuntimeProvider SHALL return the generated SQL without executing it.
5. WHEN DDL execution succeeds, THE DatabricksRuntimeProvider SHALL return a dict with `status` "success", `sql`, `operation`, and `target`.
6. IF DDL execution fails, THEN THE DatabricksRuntimeProvider SHALL return a dict with `status` "failed", the generated `sql`, and an `error` field.

### Requirement 11: Error Classification

**User Story:** As a pipeline orchestrator, I want runtime errors classified into transient, permanent, or timeout categories, so that the retry logic can make informed decisions about re-execution.

#### Acceptance Criteria

1. WHEN `classify_error(error)` is called, THE DatabricksRuntimeProvider SHALL inspect the error message and any available error code to determine the classification.
2. WHEN the error indicates a network timeout, warehouse startup delay, or throttling condition, THE DatabricksRuntimeProvider SHALL return "transient".
3. WHEN the error indicates a syntax error, permission denied, or object not found condition, THE DatabricksRuntimeProvider SHALL return "permanent".
4. WHEN the error indicates a query execution timeout, THE DatabricksRuntimeProvider SHALL return "timeout".
5. WHEN the error cannot be classified from known patterns, THE DatabricksRuntimeProvider SHALL default to returning "transient".

### Requirement 12: Provider Status and Monitoring

**User Story:** As a platform operator, I want to query the current state of the Databricks runtime provider, so that health dashboards and alerting systems can monitor connectivity.

#### Acceptance Criteria

1. WHEN `get_status()` is called, THE DatabricksRuntimeProvider SHALL return a dict containing `provider` ("databricks"), `connected` (boolean), `host` (from config), and `session_active` (boolean).
2. WHEN `get_status()` is called with an active session, THE DatabricksRuntimeProvider SHALL verify connectivity by executing a lightweight API call and set `connected` accordingly.
3. WHEN `get_status()` is called without an active session, THE DatabricksRuntimeProvider SHALL return `connected` as False and `session_active` as False.

### Requirement 13: Execution Log Streaming

**User Story:** As a pipeline orchestrator, I want to receive real-time state transition events for submitted queries, so that the pipeline UI can display live execution progress.

#### Acceptance Criteria

1. WHEN `stream_execution_logs(query_ids)` is called with a dict mapping node IDs to statement IDs, THE DatabricksRuntimeProvider SHALL poll the SQL Statement Execution API for status changes.
2. WHEN a statement transitions to a new state, THE DatabricksRuntimeProvider SHALL yield a log entry dict containing `query_id`, `node_id`, `timestamp` (ISO 8601 UTC), `state`, and `error_message`.
3. WHEN all tracked statements reach a terminal state (SUCCEEDED, FAILED, CANCELLED), THE DatabricksRuntimeProvider SHALL stop polling and end the async generator.
4. THE DatabricksRuntimeProvider SHALL poll at a configurable interval with a default of 2 seconds between poll cycles.

### Requirement 14: Query Retry

**User Story:** As a pipeline orchestrator, I want to re-execute a failed query using its original SQL, so that transient failures can be recovered without re-planning the entire pipeline.

#### Acceptance Criteria

1. WHEN `retry_query(query_id, node_id)` is called, THE DatabricksRuntimeProvider SHALL re-submit the original SQL statement via the SQL Statement Execution API.
2. WHEN the retry submission succeeds, THE DatabricksRuntimeProvider SHALL return a dict with `node_id`, `new_query_id` (the new statement_id), `status` "submitted", and `original_query_id`.
3. IF the original statement cannot be found or the retry submission fails, THEN THE DatabricksRuntimeProvider SHALL return a dict with `status` "failed" and an `error` field.

### Requirement 15: Time Travel Clause Generation

**User Story:** As a pipeline developer, I want time travel queries generated with Databricks-native syntax, so that historical data access works correctly in pipeline Table Input nodes.

#### Acceptance Criteria

1. WHEN `build_time_travel_clause(time_offset)` is called with a numeric string representing a version number, THE DatabricksRuntimeProvider SHALL return " VERSION AS OF {version}".
2. WHEN `build_time_travel_clause(time_offset)` is called with a timestamp string, THE DatabricksRuntimeProvider SHALL return " TIMESTAMP AS OF '{timestamp}'".
3. WHEN `build_time_travel_clause(time_offset)` is called with an empty or None value, THE DatabricksRuntimeProvider SHALL return an empty string.

### Requirement 16: Identifier Quoting

**User Story:** As a pipeline developer, I want identifiers quoted with Databricks-native backtick syntax, so that reserved words and special characters in table and column names are handled correctly.

#### Acceptance Criteria

1. WHEN `quote_identifier(name)` is called with an unquoted identifier, THE DatabricksRuntimeProvider SHALL return the identifier wrapped in backticks.
2. WHEN `quote_identifier(name)` is called with an already backtick-quoted identifier, THE DatabricksRuntimeProvider SHALL return it unchanged.
3. WHEN `quote_identifier(name)` is called with an empty string, THE DatabricksRuntimeProvider SHALL return the empty string unchanged.

### Requirement 17: Dependency and Configuration

**User Story:** As a DevOps engineer, I want the `databricks-sdk` dependency declared in the project requirements and environment variables documented, so that deployment and configuration are straightforward.

#### Acceptance Criteria

1. THE system SHALL include `databricks-sdk` as a dependency in `requirements.txt`.
2. THE DatabricksRuntimeProvider SHALL use lazy imports for `databricks-sdk` modules, allowing the provider module to load even when the SDK is not installed.
3. WHEN the runtime resolver resolves a "databricks" runtime type in system mode, THE resolver SHALL read configuration from environment variables: DATABRICKS_HOST, DATABRICKS_TOKEN, DATABRICKS_HTTP_PATH, DATABRICKS_CATALOG, and DATABRICKS_SCHEMA.

### Requirement 18: Pipeline and Temporal Workflow Compatibility

**User Story:** As a pipeline developer, I want the Databricks provider to integrate seamlessly with the existing PipelineContext and Temporal workflow execution model, so that Databricks pipelines run identically to Snowflake pipelines from the orchestration perspective.

#### Acceptance Criteria

1. WHEN PipelineContext carries `runtime_type` "databricks", THE system SHALL obtain a DatabricksRuntimeProvider instance via `get_runtime_provider("databricks", runtime_config)`.
2. THE DatabricksRuntimeProvider SHALL conform to the same return value contracts (dict shapes, key names) as SnowflakeRuntimeProvider for all RuntimeProviderBase abstract methods.
3. WHEN SessionPoolManager calls `create_session(config)` on the DatabricksRuntimeProvider, THE provider SHALL return a WorkspaceClient instance compatible with the pool's lifecycle management.
4. THE DatabricksRuntimeProvider SHALL support concurrent usage from multiple Temporal activity workers via thread-safe session management.
