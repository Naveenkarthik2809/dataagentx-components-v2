# Implementation Plan: Pipeline Execution Engine

## Overview

This plan implements the Pipeline Execution Engine feature in logical order: data layer first (models, migrations), then core services (credential encryption, error classification, code merger, session pool, concurrency control, execution orchestrator), then the runtime abstraction layer (base, factory, providers), then the API layer (schemas, routers), and finally integration wiring. Each task builds incrementally on previous work.

## Tasks

- [ ] 1. Data layer — New database models
  - [ ] 1.1 Create the `pipeline_components` model
    - Create `backend/app/models/pipeline_components.py`
    - Define `PipelineComponent` class inheriting from `Base, BaseModel`
    - Add columns: `pipeline_id` (UUID FK to pipelines), `node_id` (Text), `code` (Text nullable), `language` (Text default 'sql'), `config` (JSONB default '{}'), `node_timeout_ms` (Integer nullable)
    - Add `UniqueConstraint("workspace_id", "pipeline_id", "node_id", name="uq_pipeline_components_node")`
    - Add partial index `idx_pipeline_components_pipeline` on `pipeline_id` where `deleted_at IS NULL`
    - Register import in `backend/app/models/__init__.py` or `base.py` so `Base.metadata` discovers it
    - _Requirements: 2.1, 2.4_

  - [ ] 1.2 Create the `system_runtimes` model
    - Create `backend/app/models/system_runtimes.py`
    - Define `SystemRuntime` class inheriting from `Base, BaseModel`
    - Add columns: `name` (Text), `runtime_type` (Text), `config` (JSONB default '{}'), `status` (Text default 'active')
    - Add `CheckConstraint` for `runtime_type IN ('snowflake', 'databricks', 'dataagentx')`
    - Add `CheckConstraint` for `status IN ('active', 'inactive', 'error')`
    - Add `UniqueConstraint("workspace_id", "name", name="uq_system_runtimes_name")`
    - Add partial index `idx_system_runtimes_workspace` on `workspace_id` where `deleted_at IS NULL`
    - Register import so `Base.metadata` discovers it
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [ ]* 1.3 Write property tests for data model constraints
    - **Property 2: Pipeline component uniqueness** — generate random (workspace_id, pipeline_id, node_id) tuples and verify duplicate insertion is rejected
    - **Property 5: System runtime constraint validation** — generate random invalid `runtime_type` and `status` values and verify rejection
    - **Property 6: System runtime name uniqueness** — generate random (workspace_id, name) tuples and verify duplicate insertion is rejected
    - **Validates: Requirements 2.4, 4.2, 4.3, 4.4**

- [ ] 2. Credential encryption service
  - [ ] 2.1 Implement `CredentialEncryptor`
    - Create `backend/app/services/runtimes/credential_encryptor.py`
    - Implement `__init__(self, encryption_key: str)` using `cryptography.fernet.Fernet`
    - Define `SENSITIVE_FIELDS = {"password", "private_key", "token", "secret", "passphrase"}`
    - Implement `encrypt_config(config: dict) -> dict` — encrypt values of sensitive fields in-place
    - Implement `decrypt_config(config: dict) -> dict` — decrypt values of sensitive fields
    - Implement `mask_config(config: dict) -> dict` — replace sensitive values with `****` (≤4 chars) or `****` + last 4 chars (>4 chars)
    - _Requirements: 14.1, 14.4_

  - [ ]* 2.2 Write property tests for credential encryption
    - **Property 12: Credential encryption round-trip** — generate random config dicts with random sensitive field values, verify encrypt then decrypt produces original
    - **Property 13: Credential masking** — generate random config dicts, verify masking rules (≤4 chars → `****`, >4 chars → asterisks + last 4), non-sensitive fields unchanged
    - **Validates: Requirements 14.1, 14.4**

- [ ] 3. Error classification service
  - [ ] 3.1 Implement `ErrorClassifier`
    - Create `backend/app/services/runtimes/error_classifier.py`
    - Define `TRANSIENT_CODES`, `PERMANENT_CODES`, `TIMEOUT_CODES` sets per design
    - Implement `classify(error: Exception) -> str` — extract error code, map to category, default to `transient`
    - _Requirements: 17.1, 17.8, 17.10_

  - [ ]* 3.2 Write property tests for error classification
    - **Property 4: Error classification completeness** — generate random exceptions with known/unknown error codes, verify return is always one of `transient`, `permanent`, `timeout` and known codes map correctly
    - **Validates: Requirements 3.18, 17.8, 17.10**

- [ ] 4. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Code merger service
  - [ ] 5.1 Implement `CodeMergerService`
    - Create `backend/app/services/pipelines/code_merger.py`
    - Implement `__init__(self, delimiter: str = "\n;\n")`
    - Implement `merge(db: Session, pipeline_id: UUID, workspace_id: UUID) -> str`
      - Fetch pipeline record and extract active draft's nodes and connections
      - Build adjacency graph from connections (source_node → target_node)
      - Call `_topological_sort` to determine execution order
      - Fetch `PipelineComponent` records for each node
      - Raise `ValidationError` if any node is missing a component code record
      - Concatenate codes in topological order with delimiter
    - Implement `_topological_sort(nodes: list[str], edges: list[tuple[str, str]]) -> list[str]`
      - Use Kahn's algorithm
      - Raise `ValidationError` on cycle detection with involved node IDs
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [ ]* 5.2 Write property tests for topological sort
    - **Property 7: Topological sort correctness** — generate random DAGs, verify every edge (source, target) has source before target in output; generate cyclic graphs, verify ValidationError is raised
    - **Validates: Requirements 5.2, 5.3**

  - [ ]* 5.3 Write property tests for code merger
    - **Property 8: Code merger completeness and ordering** — generate random pipeline graphs with N nodes all having code, verify merged output has exactly N segments in topological order; generate graphs with missing code, verify ValidationError
    - **Validates: Requirements 5.4, 5.5**

- [ ] 6. Session pool manager
  - [ ] 6.1 Implement `SessionPoolManager`
    - Create `backend/app/services/runtimes/session_pool.py`
    - Implement workspace-scoped in-memory pool: `_pools: dict[UUID, dict[UUID, Any]]`
    - Implement `get_session(workspace_id, runtime_id, provider, config) -> Any` — return existing or create new
    - Implement `release_session(workspace_id, runtime_id)` — no-op for pool reuse
    - Implement `invalidate_session(workspace_id, runtime_id)` — close and remove session
    - Implement `health_check(workspace_id, runtime_id) -> bool` — validate liveness, recreate if dead
    - _Requirements: 13.4, 13.5, 13.6, 13.7, 13.8_

- [ ] 7. Concurrency controller
  - [ ] 7.1 Implement `ConcurrencyController`
    - Create `backend/app/services/pipelines/concurrency.py`
    - Implement `__init__(max_concurrent_per_workspace: int = 5, stale_threshold_ms: int = 3_600_000)`
    - Implement `check_can_execute(db, pipeline_id, workspace_id, force=False) -> None`
      - Query `TransferRun` for active runs of same pipeline (status=running, within stale threshold)
      - If found and not force: raise HTTPException(409) with active run ID
      - Query workspace-wide running count; if >= max: raise HTTPException(429)
      - Detect zombie runs (running + started_at older than stale threshold): update to failed, allow execution
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8_

  - [ ]* 7.2 Write property tests for concurrency control
    - **Property 14: Concurrency control per-pipeline** — generate pipeline states with/without active runs, verify 409 without force, allowed with force
    - **Property 15: Workspace execution limit enforcement** — generate workspace states at various run counts, verify 429 when at/above limit
    - **Property 16: Zombie run detection** — generate TransferRuns with various timestamps, verify stale runs are marked failed and new executions allowed
    - **Validates: Requirements 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7**

- [ ] 8. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Runtime provider abstraction layer
  - [ ] 9.1 Create `RuntimeProviderBase` abstract class
    - Create `backend/app/services/runtimes/__init__.py` package
    - Create `backend/app/services/runtimes/base.py`
    - Define `RuntimeProviderBase(ABC)` with all 15 abstract methods per design
    - Methods: `validate_query`, `execute_query`, `get_status`, `preview_results`, `get_execution_metrics`, `get_query_status`, `cancel_query`, `validate_connection`, `discover_schema`, `execute_ddl`, `stream_execution_logs`, `retry_query`, `create_session`, `close_session`, `classify_error`
    - _Requirements: 3.1_

  - [ ] 9.2 Create runtime factory and registry
    - Create `backend/app/services/runtimes/factory.py`
    - Define `RUNTIME_PROVIDER_REGISTRY: Dict[str, Type[RuntimeProviderBase]]`
    - Implement `register_runtime_provider(runtime_type: str)` decorator
    - Implement `get_runtime_provider(runtime_type: str, config: dict) -> RuntimeProviderBase` factory function
    - Raise `ValueError` with supported types message for unknown runtime_type
    - _Requirements: 3.5, 3.6_

  - [ ]* 9.3 Write property tests for runtime factory
    - **Property 3: Runtime factory correctness** — generate random strings, verify registered types return correct instance, unregistered types raise ValueError listing supported types
    - **Validates: Requirements 3.5, 3.6**

  - [ ] 9.4 Implement `SnowflakeRuntimeProvider`
    - Create `backend/app/services/runtimes/providers/__init__.py`
    - Create `backend/app/services/runtimes/providers/snowflake.py`
    - Decorate with `@register_runtime_provider("snowflake")`
    - Implement `create_session` using `snowflake.snowpark.Session.builder`
    - Implement `execute_query` — execute SQL via Snowpark, return `{node_id: query_id}` mapping
    - Implement `validate_query` — use `EXPLAIN` or dry-run validation
    - Implement `preview_results` — fetch limited result set with column metadata
    - Implement `get_execution_metrics` — query `QUERY_HISTORY` for metrics
    - Implement `get_query_status` — poll query state
    - Implement `cancel_query` — cancel via SDK
    - Implement `validate_connection` — test connectivity
    - Implement `discover_schema` — use `SHOW DATABASES/SCHEMAS/TABLES`, `DESCRIBE TABLE`
    - Implement `execute_ddl` — generate and execute DDL SQL
    - Implement `stream_execution_logs` — async generator polling query history for state transitions
    - Implement `retry_query` — re-submit SQL for failed node
    - Implement `close_session` — call `session.close()`
    - Implement `classify_error` — map Snowflake error codes to categories
    - _Requirements: 3.2, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 3.13, 3.14, 3.15, 3.16, 3.17, 3.18, 10.11, 11.8, 12.9, 13.10, 13.11_

  - [ ] 9.5 Create placeholder `DatabricksRuntimeProvider`
    - Create `backend/app/services/runtimes/providers/databricks.py`
    - Decorate with `@register_runtime_provider("databricks")`
    - All methods raise `NotImplementedError("Databricks provider not yet implemented")`
    - _Requirements: 3.3_

  - [ ] 9.6 Create placeholder `DataAgentXRuntimeProvider`
    - Create `backend/app/services/runtimes/providers/dataagentx.py`
    - Decorate with `@register_runtime_provider("dataagentx")`
    - All methods raise `NotImplementedError("DataAgentX provider not yet implemented")`
    - _Requirements: 3.4_

- [ ] 10. Execution orchestrator
  - [ ] 10.1 Implement `ExecutionOrchestrator`
    - Create `backend/app/services/pipelines/execution_orchestrator.py`
    - Implement `__init__` accepting `CodeMergerService`, `SessionPoolManager`, `ConcurrencyController`
    - Implement `execute(db, pipeline_id, workspace_id, actor_id, options) -> TransferRun`
      - Call `concurrency_controller.check_can_execute`
      - Create TransferRun record (status=running, mode based on dry_run flag)
      - Resolve SystemRuntime for the pipeline
      - Call `code_merger.merge` (for dry_run: validate only, skip runtime dispatch)
      - Get/create session via `session_pool.get_session`
      - Call `runtime_provider.execute_query` (skip for dry_run)
      - Collect metrics via `runtime_provider.get_execution_metrics`
      - Update TransferRun with status, metrics, duration_ms, completed_at
      - Handle errors: classify, retry if transient, fail if permanent/timeout
    - Implement `cancel(db, run_id, workspace_id) -> TransferRun`
      - Retrieve running query_ids from TransferRun metrics
      - Call `runtime_provider.cancel_query` for each
      - Update TransferRun status to cancelled
    - Implement `retry(db, run_id, workspace_id, actor_id) -> TransferRun`
      - Create new TransferRun linked to same pipeline
      - Call `runtime_provider.retry_query` for failed nodes
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 10.2, 10.3, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 17.3, 17.4, 17.5, 17.6, 17.7_

  - [ ]* 10.2 Write property tests for retry behavior
    - **Property 17: Error category determines retry behavior** — generate random error categories and retry_count values, verify transient errors retry up to count, permanent errors fail immediately, timeout errors mark as timed_out
    - **Validates: Requirements 17.4, 17.5, 17.6**

- [ ] 11. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 12. Pydantic schemas for API layer
  - [ ] 12.1 Create pipeline component schemas
    - Create or extend `backend/app/schemas/pipeline_components.py`
    - Define `PipelineComponentCreate(SchemaBase)` — pipeline_id, node_id, code, language, config, node_timeout_ms
    - Define `PipelineComponentUpdate(SchemaBase)` — all fields optional for PATCH
    - Define `PipelineComponentResponse(SchemaBase)` — full representation with id, workspace_id, timestamps
    - _Requirements: 2.1, 2.2, 2.3_

  - [ ]* 12.2 Write property test for partial update preservation
    - **Property 1: Partial update preserves unpatched fields** — generate random component state and random field subsets, verify unpatched fields remain unchanged after PATCH
    - **Validates: Requirements 2.2**

  - [ ] 12.3 Create system runtime schemas
    - Create `backend/app/schemas/system_runtimes.py`
    - Define `SystemRuntimeCreate(SchemaBase)` — name, runtime_type, config, status
    - Define `SystemRuntimeUpdate(SchemaBase)` — all fields optional
    - Define `SystemRuntimeResponse(SchemaBase)` — full representation with masked config
    - _Requirements: 4.5, 4.6, 4.7, 4.8_

  - [ ] 12.4 Create execution-related schemas
    - Create `backend/app/schemas/execution.py`
    - Define `ExecutionOptions(SchemaBase)` — dry_run, retry_count, pipeline_timeout_ms, force
    - Define `ExecutionMetricsResponse(SchemaBase)` — per-node breakdown, aggregate metrics
    - Define `DataPreviewResponse(SchemaBase)` — columns, column_types, rows
    - Define `LogEntry(SchemaBase)` — query_id, node_id, timestamp, state
    - Define `SchemaDiscoveryRequest/Response` schemas
    - Define `DDLRequest/Response` schemas
    - _Requirements: 1.1, 7.4, 8.2, 8.3, 9.3, 11.2, 12.2_

  - [ ]* 12.5 Write property test for string truncation
    - **Property 9: String value truncation** — generate random strings of length 0-5000, verify strings >1000 chars are truncated to 1000 + ellipsis, strings ≤1000 are unchanged
    - **Validates: Requirements 7.6**

- [ ] 13. API layer — Pipeline execution endpoints
  - [ ] 13.1 Extend pipeline router with execution endpoints
    - Modify `backend/app/routers/pipelines.py`
    - Replace existing `execute_pipeline` endpoint to accept `ExecutionOptions` body (dry_run, retry_count, pipeline_timeout_ms, force)
    - Wire to `ExecutionOrchestrator.execute`
    - Add `POST /{id}/runs/{run_id}/cancel` → `ExecutionOrchestrator.cancel`
    - Add `POST /{id}/runs/{run_id}/retry` → `ExecutionOrchestrator.retry`
    - _Requirements: 1.1, 1.2, 10.2, 10.3, 10.5_

  - [ ] 13.2 Add pipeline component endpoints
    - Add `GET /{id}/components` — list all components for pipeline
    - Add `GET /{id}/components/{node_id}` — get single component
    - Add `PATCH /{id}/components/{node_id}` — upsert component (create if not exists, update if exists)
    - Use `GenericCRUDService` or custom logic for upsert behavior
    - _Requirements: 2.2, 2.3, 2.5, 2.6_

  - [ ] 13.3 Add execution history endpoint
    - Add `GET /{id}/runs` — list TransferRun records for pipeline
    - Support filters: status, date range, triggered_by, mode
    - Support pagination using existing `PaginationParams`
    - Order by `started_at` descending by default, support `sort` param
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.6, 15.7_

  - [ ] 13.4 Add data preview endpoints
    - Add `GET /{id}/runs/{run_id}/preview` — final pipeline output preview (last node in topological order)
    - Add `GET /{id}/runs/{run_id}/nodes/{node_id}/preview` — per-node preview
    - Accept optional `limit` query param (default 100)
    - Truncate string values >1000 chars with ellipsis
    - Return 404 if node has no stored query_id
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_

  - [ ] 13.5 Add execution metrics endpoint
    - Add `GET /{id}/runs/{run_id}/metrics` — return cached metrics or refresh from runtime
    - Support `refresh=true` query param to fetch fresh metrics
    - Return cached metrics with warning if runtime unavailable during refresh
    - _Requirements: 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_

  - [ ] 13.6 Add live logs streaming endpoint
    - Add `GET /{id}/runs/{run_id}/logs/stream` — SSE endpoint using `sse-starlette` EventSourceResponse
    - Invoke `runtime_provider.stream_execution_logs` and forward events
    - Emit final `complete` or `error` event and close stream
    - Persist log entries to TransferRun `tasks` array
    - Handle client disconnect gracefully (continue execution, persist logs)
    - Add `GET /{id}/runs/{run_id}/logs` — return persisted logs from TransferRun tasks
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_

- [ ] 14. API layer — System runtimes router
  - [ ] 14.1 Create system runtimes router
    - Create `backend/app/routers/system_runtimes.py`
    - Add `GET /` — list all non-deleted system runtimes for workspace (mask sensitive config fields)
    - Add `POST /` — create system runtime (encrypt sensitive config fields before storage)
    - Add `PUT /{id}` — update system runtime (encrypt sensitive fields on update)
    - Add `DELETE /{id}` — soft-delete system runtime
    - Add `POST /{id}/test-connection` — decrypt credentials, instantiate provider, call `validate_connection()`
    - Add `GET /{id}/schema` — schema discovery with `level`, `database`, `schema`, `table` query params
    - Add `POST /{id}/ddl` — execute DDL operation with validation
    - Register router in `backend/app/main.py` ROUTER_REGISTRY with prefix `/api/v1/system-runtimes`
    - _Requirements: 4.5, 4.6, 4.7, 4.8, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.10, 12.11, 12.12, 14.4, 14.5, 14.6_

  - [ ]* 14.2 Write property tests for schema discovery and DDL validation
    - **Property 10: Schema discovery parameter validation** — generate requests with missing required params per level, verify 400 response
    - **Property 11: DDL definition validation** — generate DDL requests with missing required fields per operation/target, verify 400 response
    - **Validates: Requirements 11.7, 12.8**

- [ ] 15. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 16. Integration wiring and startup validation
  - [ ] 16.1 Wire dependencies and register router
    - Ensure `system_runtimes` router is registered in `ROUTER_REGISTRY` in `main.py`
    - Ensure all model imports are registered for `Base.metadata.create_all`
    - Create dependency injection setup for `ExecutionOrchestrator`, `CodeMergerService`, `SessionPoolManager`, `ConcurrencyController`, `CredentialEncryptor`
    - Add startup validation: check `ENCRYPTION_KEY` is configured, refuse to start if missing
    - Import runtime providers package to trigger `@register_runtime_provider` decorators
    - _Requirements: 14.9, 3.5_

  - [ ] 16.2 Add `sse-starlette` dependency
    - Add `sse-starlette` to project dependencies (requirements.txt or pyproject.toml)
    - Add `cryptography` to project dependencies (for Fernet encryption)
    - Add `snowflake-snowpark-python` to project dependencies
    - _Requirements: 9.2, 14.1, 3.2_

- [ ] 17. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The implementation uses Python with SQLAlchemy 2.0, FastAPI, and Pydantic, matching the existing codebase
- All services follow the existing Abstract Base + Factory + Registry decorator pattern
- All models follow the existing `Base, BaseModel` pattern with UUID v7 PK, workspace-scoped, audit columns, soft delete
- All routers use `Depends(get_workspace_context)` and `Depends(get_db)` for multi-tenant isolation
- **IMPORTANT**: All tests, app-related commands (pytest, alembic, pip install, etc.) must be run inside the FastAPI Docker container, not on the host machine
