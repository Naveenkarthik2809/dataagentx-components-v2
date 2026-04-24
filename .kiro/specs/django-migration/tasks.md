# Implementation Plan: Django Migration (MSquare)

## Overview

This plan migrates DataAgentX from FastAPI + Supabase to Django REST Framework. Tasks build incrementally: project configuration and models first, then service layers and APIs, then background workers and engines, and finally integration wiring. All new models use `managed = False` except `InstanceProvision`. All endpoints use `AllowAny` initially. The existing Manager/Provider pattern is extended throughout.

## Tasks

- [x] 1. Project configuration, dependencies, and Celery setup
  - [x] 1.1 Update `backend/requirements.txt` with new dependencies
    - Add celery, redis, temporalio, confluent-kafka, boto3, python-terraform, pandas, duckdb, polars, httpx, and hypothesis (dev)
    - _Requirements: 1.3_

  - [x] 1.2 Create new Django app directories and register in `INSTALLED_APPS`
    - Create apps: connectors, pipeline, system, subscriptions, personas, api_keys, workflows, kafka_consumer, temporal_worker, engines, infrastructure
    - Each app gets `__init__.py`, `apps.py`, `models.py`, `views.py`, `serializers.py`, `urls.py`, and `tests/__init__.py`
    - Register all apps in `config/settings.py` `INSTALLED_APPS`
    - _Requirements: 1.1, 1.5_

  - [x] 1.3 Configure Celery with Redis broker in `config/celery.py`
    - Create `config/celery.py` with Celery app using `CELERY_` namespace
    - Update `config/__init__.py` to import the Celery app
    - Add `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`, `CELERY_ACCEPT_CONTENT`, `CELERY_TASK_SERIALIZER`, `CELERY_RESULT_SERIALIZER`, `CELERY_BEAT_SCHEDULE` to `settings.py`
    - Celery app must autodiscover tasks from all installed apps
    - _Requirements: 1.2, 24.1, 24.2, 24.3, 24.5_

  - [x] 1.4 Add `ENCRYPTION_KEY` validation and new `PROVIDER_CONFIG` entries to `settings.py`
    - Add `ENCRYPTION_KEY` env var with startup validation: raise `ImproperlyConfigured` if missing in non-debug mode
    - Extend `PROVIDER_CONFIG` with `kafka`, `llm` (openai, anthropic, google) blocks
    - Add all new env vars: `KAFKA_BOOTSTRAP_SERVERS`, `LLM_OPENAI_BASE_URL`, `LLM_ANTHROPIC_BASE_URL`, `LLM_GOOGLE_BASE_URL`, `TERRAFORM_WORKING_DIR`, `DO_SPACES_KEY`, `DO_SPACES_SECRET`, `DO_SPACES_REGION`
    - Provide sensible defaults for local Docker Compose development
    - _Requirements: 1.4, 20.1, 20.2, 20.3, 20.4_

  - [x] 1.5 Implement custom DRF exception handler in `core/api/exceptions.py`
    - Create `custom_exception_handler` that wraps all DRF/Django exceptions in `ResponseEnvelope` format
    - Register as `EXCEPTION_HANDLER` in `REST_FRAMEWORK` settings
    - _Requirements: 23.1, 23.2, 23.3, 23.4_

  - [x] 1.6 Update `env/example.env` with all new environment variables
    - Add `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`, `KAFKA_BOOTSTRAP_SERVERS`, `ENCRYPTION_KEY`, LLM base URLs, Terraform/DO vars
    - _Requirements: 20.1, 20.2_

- [x] 2. Domain models and serializers
  - [x] 2.1 Create `ApiKey` model in `api_keys/models.py`
    - Implement exactly as specified in Requirement 2.1 with `PROVIDER_CHOICES`, `managed = False`, `db_table = "user_api_keys"`, `unique_together`
    - _Requirements: 2.1_

  - [x] 2.2 Create `Persona` model in `personas/models.py`
    - Implement exactly as specified in Requirement 2.2 with `slug`, `tags` JSONField, `is_system`, `managed = False`, `db_table = "agent_personas"`, `unique_together`
    - _Requirements: 2.2_

  - [x] 2.3 Create `WorkspaceConnector` model in `workspaces/models.py`
    - Implement exactly as specified in Requirement 2.3 with JSON fields, `managed = False`, `db_table = "workspace_connectors"`
    - _Requirements: 2.3_

  - [x] 2.4 Create `Subscription` model in `subscriptions/models.py`
    - UUID PK, `workspace_connector_id` UUID, `status` (active/paused/inactive), `last_event_at`, `config` JSONField, timestamps
    - `managed = False`, `db_table = "subscriptions"`
    - _Requirements: 2.5_

  - [x] 2.5 Create `InstanceProvision` model in `infrastructure/models.py`
    - Implement exactly as specified in Requirement 2.4 with `STATUS_CHOICES`, `CLOUD_CHOICES`, Terraform state, droplet metadata
    - `managed = True`, `db_table = "instance_provisions"`
    - _Requirements: 2.4, 16.1, 16.5_

  - [x] 2.6 Create DRF serializers for all models
    - `api_keys/serializers.py`: `ApiKeyCreateSerializer` (accepts plaintext key), `ApiKeyResponseSerializer` (masks key to last 4 chars)
    - `personas/serializers.py`: `PersonaSerializer` with temperature [0.0, 2.0] and max_tokens >= 1 validation
    - `workspaces/serializers.py`: `WorkspaceConnectorSerializer` with nested JSON fields
    - `subscriptions/serializers.py`: `SubscriptionSerializer`, `SubscriptionStatusSerializer` (includes last_event_at, event_count, consumer_lag)
    - `infrastructure/serializers.py`: `InstanceProvisionSerializer`, `InstanceProvisionStatusSerializer`
    - Add `help_text` on fields for OpenAPI schema generation
    - _Requirements: 16.2, 21.1, 21.4, 25.5_


- [x] 3. Checkpoint - Verify project structure and models
  - Ensure all new apps are registered, models are defined, serializers pass validation, and Celery app initializes. Ask the user if questions arise.

- [x] 4. Fernet encryption and API key service
  - [x] 4.1 Implement `FernetEncryption` utility in `api_keys/encryption.py`
    - `encrypt(plaintext) -> str` and `decrypt(ciphertext) -> str` static methods
    - `_get_fernet()` derives key from `ENCRYPTION_KEY` env var
    - Raise descriptive error if `ENCRYPTION_KEY` is not set
    - _Requirements: 12.5, 12.6_

  - [x] 4.2 Write property test for Fernet encryption round-trip
    - **Property 1: Fernet Encryption Round-Trip**
    - Test: for any non-empty string, `decrypt(encrypt(s)) == s`
    - Use `hypothesis.strategies.text(min_size=1)` for API key strings
    - **Validates: Requirements 12.7**

  - [x] 4.3 Write property test for API key masking
    - **Property 2: API Key Masking**
    - Test: for keys >= 4 chars, masked shows only last 4 chars prefixed with asterisks; for keys < 4 chars, masked shows only asterisks; masked value never reveals full key
    - Use `hypothesis.strategies.text(min_size=1, max_size=200)`
    - **Validates: Requirements 12.2, 12.3**

  - [x] 4.4 Implement API key CRUD views in `api_keys/views.py`
    - POST `/api-keys`: encrypt key with Fernet, store, return masked response
    - GET `/api-keys`: list user's keys with masked values (last 4 chars)
    - GET `/api-keys/{key_id}`: detail with masked value
    - DELETE `/api-keys/{key_id}`: deactivate (set `is_active = False`), return 204
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

  - [x] 4.5 Register API key URL patterns in `api_keys/urls.py`
    - `api-keys` and `api-keys/<uuid:key_id>` paths
    - _Requirements: 1.5, 22.1_

- [x] 5. Persona CRUD with in-memory cache
  - [x] 5.1 Implement `PersonaCache` in `personas/cache.py`
    - Module-level `_persona_cache` dict and `_cache_loaded` flag
    - `get_all()`, `get(persona_id)`, `invalidate()`, `_load_if_needed()` static methods
    - Cache populated on first read, invalidated on any write
    - _Requirements: 10.7_

  - [x] 5.2 Implement Persona CRUD views in `personas/views.py`
    - POST `/personas`: create persona, invalidate cache, return created resource
    - GET `/personas`: list from cache (refresh if empty)
    - GET `/personas/{persona_id}`: detail from cache
    - PUT `/personas/{persona_id}`: update, invalidate cache, return updated resource
    - DELETE `/personas/{persona_id}`: delete (403 if `is_system=True`), invalidate cache, return 204
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

  - [x] 5.3 Write property test for persona cache consistency
    - **Property 6: Persona Cache Consistency**
    - Test: for any sequence of create/update/delete operations, cache reads after each write reflect current DB state
    - **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.7**

  - [x] 5.4 Register Persona URL patterns in `personas/urls.py`
    - `personas` and `personas/<uuid:persona_id>` paths
    - _Requirements: 1.5, 22.1_

- [x] 6. Connector registry, metadata, and OAuth APIs
  - [x] 6.1 Implement `ConnectorRegistry` in `connectors/registry.py`
    - In-memory registry of supported connector types (PostgreSQL, MySQL, Snowflake, BigQuery, Salesforce, QuickBooks, etc.)
    - Each entry: display name, category (database/warehouse/saas/file), required fields, optional fields, auth methods, docs URL
    - `list_all()` and `get(connector_type)` methods
    - _Requirements: 3.1, 3.2_

  - [x] 6.2 Implement `ConnectorService` in `connectors/service.py`
    - `test_connection(params)`: attempt connection, return success/failure with diagnostics
    - `get_schemas(connector_id)`, `get_tables(connector_id, schema)`, `get_columns(connector_id, table)`: metadata retrieval
    - `get_oauth_authorize_url(connector_type, workspace_id, redirect_uri)`: generate OAuth URL
    - `handle_oauth_callback(connector_type, code)`: exchange code for tokens, store encrypted credentials
    - `refresh_oauth_tokens(connector_id)`: refresh OAuth tokens
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4_

  - [x] 6.3 Implement connector views in `connectors/views.py`
    - GET `/connectors/registry`: list all connector types
    - GET `/connectors/registry/{connector_type}`: detail for one type
    - POST `/connectors/test`: test connection
    - GET `/connectors/{connector_id}/metadata/schemas`: list schemas
    - GET `/connectors/{connector_id}/metadata/tables`: list tables (optional schema filter)
    - GET `/connectors/{connector_id}/metadata/columns/{table_name}`: list columns
    - GET `/connectors/oauth/{connector_type}/authorize`: OAuth authorize URL
    - GET `/connectors/oauth/{connector_type}/callback`: OAuth callback handler
    - POST `/connectors/oauth/{connector_type}/refresh`: refresh OAuth tokens
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.4_

  - [x] 6.4 Register connector URL patterns in `connectors/urls.py`
    - Static paths (`registry`, `test`, `oauth/*`) ordered before dynamic paths (`{connector_id}/metadata/*`)
    - _Requirements: 1.5, 22.1, 22.2_

- [x] 7. Workspace connector CRUD and field mapping APIs
  - [x] 7.1 Implement workspace connector CRUD views in `workspaces/views.py`
    - POST `/workspaces/{workspace_id}/connectors`: create connector
    - GET `/workspaces/{workspace_id}/connectors`: paginated list
    - GET `/workspaces/{workspace_id}/connectors/{connector_id}`: detail
    - PUT `/workspaces/{workspace_id}/connectors/{connector_id}`: update
    - DELETE `/workspaces/{workspace_id}/connectors/{connector_id}`: soft-delete, return 204
    - Return 404 if connector not found or doesn't belong to workspace
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 7.2 Write property test for workspace connector CRUD round-trip
    - **Property 7: Workspace Connector CRUD Round-Trip**
    - Test: for any valid connector config, POST then GET produces matching fields (excluding server-generated fields)
    - **Validates: Requirements 5.1, 5.3**

  - [x] 7.3 Implement field mapping views in `workspaces/views.py`
    - POST `/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping`: create mapping
    - GET `/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping`: get current mapping
    - PUT `/workspaces/{workspace_id}/connectors/{connector_id}/field-mapping`: update mapping
    - POST `/workspaces/{workspace_id}/connectors/{connector_id}/mapping-run`: SSE streaming mapping validation run
    - Detect client disconnection and terminate gracefully
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 7.4 Write property test for field mapping CRUD round-trip
    - **Property 8: Field Mapping CRUD Round-Trip**
    - Test: for any valid field mapping config, POST then GET produces matching mapping fields
    - **Validates: Requirements 6.1, 6.2**

  - [x] 7.5 Register workspace connector and field mapping URL patterns in `workspaces/urls.py`
    - Paths under `workspaces/<uuid:workspace_id>/connectors/...`
    - _Requirements: 1.5, 22.1_

  - [x] 7.6 Implement pagination utility in `core/api/pagination.py`
    - Custom paginator that includes `page`, `page_size`, `total_count`, `total_pages` in `metadata` field
    - Integrate with `EnvelopeRenderer` metadata
    - _Requirements: 21.3_

  - [x] 7.7 Write property test for pagination metadata correctness
    - **Property 12: Pagination Metadata Correctness**
    - Test: for N items and page_size P, `total_count = N`, `total_pages = ceil(N/P)`, current page items = `min(P, N - (page-1)*P)`
    - Use `hypothesis.strategies.integers` for counts and page sizes
    - **Validates: Requirements 21.3**

- [x] 8. Checkpoint - Verify CRUD APIs and services
  - Ensure all CRUD endpoints return correct envelope responses, pagination works, Fernet encryption round-trips, and persona cache invalidates on writes. Ask the user if questions arise.

- [x] 9. Pipeline validation, DAG service, and system metadata
  - [x] 9.1 Implement `DAGValidator` in `pipeline/dag_validator.py`
    - `validate(dag)`: check for cycles, missing node references, invalid edges; return `ValidationResult`
    - `detect_cycles(nodes, edges)`: return list of nodes involved in cycles
    - `topological_sort(nodes, edges)`: Kahn's algorithm returning execution order
    - _Requirements: 7.1, 7.5_

  - [x] 9.2 Write property test for DAG cycle detection
    - **Property 3: DAG Cycle Detection**
    - Test: for any directed graph, validator returns valid=true iff no cycles; for graphs with cycles, at least one cycle node is identified
    - Custom strategy generating random directed graphs with and without cycles
    - **Validates: Requirements 7.1, 7.5**

  - [x] 9.3 Write property test for topological sort edge ordering
    - **Property 4: Topological Sort Respects Edge Dependencies**
    - Test: for any valid acyclic DAG, for every edge (u, v), index of u < index of v in sorted output
    - Custom strategy generating random acyclic directed graphs
    - **Validates: Requirements 7.2, 14.2**

  - [x] 9.4 Implement `PipelineService` in `pipeline/service.py`
    - `validate_dag(definition)`: delegate to `DAGValidator`
    - `preview_dag(definition)`: return DAG preview with node positions, edges, execution order
    - `generate_dag(description, workspace_id)`: use `LLMClient` to generate DAG from natural language
    - `trigger_pipeline(pipeline_id, params)`: submit to `WorkflowManager`, return workflow run ID
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6_

  - [x] 9.5 Implement pipeline views in `pipeline/views.py`
    - POST `/pipeline/validate`: validate DAG
    - POST `/pipeline/preview-dag`: preview DAG structure
    - POST `/pipeline/generate-dag`: generate DAG from NL description
    - POST `/pipeline/trigger`: trigger pipeline execution
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

  - [x] 9.6 Register pipeline URL patterns in `pipeline/urls.py`
    - _Requirements: 1.5, 22.1_

  - [x] 9.7 Implement system metadata view in `system/views.py`
    - GET `/system/metadata`: return platform version, available connector types, feature flags, API version
    - Endpoint does NOT require authentication
    - Add path to auth middleware `EXEMPT_PATHS`
    - _Requirements: 8.1, 8.2_

  - [x] 9.8 Register system URL patterns in `system/urls.py`
    - _Requirements: 1.5_

- [x] 10. Agent execution with SSE streaming and LLM client
  - [x] 10.1 Implement `LLMClient` in `agents/llm_client.py`
    - `stream_completion(provider, workspace_id, messages, model, temperature, max_tokens)`: async generator yielding tokens
    - `_resolve_api_key(provider, workspace_id)`: query `ApiKey` model, decrypt with Fernet
    - `_get_provider_url(provider)`: resolve from `PROVIDER_CONFIG["llm"]`
    - Support OpenAI, Anthropic, Google providers via `httpx` async streaming
    - Raise descriptive exceptions for invalid keys, missing keys, auth errors
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5_

  - [x] 10.2 Implement agent execution SSE view in `agents/views.py`
    - POST `/agents/run`: accept persona_id, conversation context, user message
    - Resolve persona from `PersonaCache`, resolve API key from `ApiKey` model
    - Return `StreamingHttpResponse` with `content_type="text/event-stream"`
    - SSE events: `{type: "token", content, metadata}`, `{type: "done"}`, `{type: "error", content}`
    - Detect client disconnection and cancel in-flight LLM request
    - Set `Cache-Control: no-cache` and `X-Accel-Buffering: no` headers
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 10.3 Register agent URL patterns in `agents/urls.py`
    - `agents/run` path
    - _Requirements: 1.5_

- [x] 11. Subscription management and workflow control APIs
  - [x] 11.1 Implement `SubscriptionService` in `subscriptions/service.py`
    - `activate(connector_id, config)`: create/reactivate Subscription, register CDC topic
    - `pause(connector_id)`: set status to paused, pause Kafka consumer for topic
    - `get_status(connector_id)`: return status, last_event_at, event_count, consumer_lag
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 11.2 Implement subscription views in `subscriptions/views.py`
    - POST `/subscriptions/{connector_id}/activate`: activate subscription
    - POST `/subscriptions/{connector_id}/pause`: pause subscription
    - GET `/subscriptions/{connector_id}/status`: get subscription status
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 11.3 Register subscription URL patterns in `subscriptions/urls.py`
    - _Requirements: 1.5_

  - [x] 11.4 Implement workflow control views in `workflows/views.py`
    - POST `/workflows/{workflow_id}/pause`: send pause signal to Temporal
    - POST `/workflows/{workflow_id}/resume`: send resume signal
    - POST `/workflows/{workflow_id}/cancel`: request cancellation
    - POST `/workflows/{workflow_id}/terminate`: forceful termination
    - POST `/workflows/{workflow_id}/retry`: retry from last checkpoint
    - GET `/workflows/{workflow_id}/status`: query Temporal for execution status
    - Return 404 if workflow_id not found
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_

  - [x] 11.5 Register workflow URL patterns in `workflows/urls.py`
    - Static paths not needed here; all paths are dynamic with `{workflow_id}`
    - _Requirements: 1.5, 22.1_

- [x] 12. Checkpoint - Verify all API endpoints
  - Ensure all API endpoints return correct envelope responses, SSE streaming works for agent execution and field mapping, pipeline validation detects cycles, and workflow control views are wired. Ask the user if questions arise.

- [x] 13. Temporal worker and ETL workflow
  - [x] 13.1 Implement `ETLWorkflow` and activities in `temporal_worker/workflows.py`
    - `ETLWorkflow.run(dag)`: execute nodes in topological order via Kahn's algorithm
    - `execute_step` activity: resolve RuntimeEngine via `RuntimeEngineProvider`, execute transformation, return snapshot
    - `compensate_step` activity: restore data from snapshot
    - Saga pattern: on step failure, compensate all completed steps in reverse order
    - _Requirements: 14.2, 14.3, 14.4, 14.5_

  - [x] 13.2 Implement Temporal worker runner in `temporal_worker/worker.py`
    - Connect to Temporal server using `TEMPORAL_HOST` and `TEMPORAL_PORT`
    - Poll `dataagentx` task queue
    - Register all workflow and activity definitions on startup
    - Retry connection with exponential backoff on failure
    - _Requirements: 14.1, 14.6, 14.7_

  - [x] 13.3 Write property test for Saga compensation reverse order
    - **Property 5: Saga Compensation Reverse Order**
    - Test: for N completed steps followed by failure at N+1, compensation executes in reverse order of completion
    - Random step sequences with configurable failure point
    - **Validates: Requirements 14.4**

- [x] 14. Kafka consumer and CDC event handling
  - [x] 14.1 Implement `CDCHandlerRegistry` in `kafka_consumer/handlers.py`
    - Registry of handler functions keyed by source type (generic, salesforce, quickbooks)
    - `register(source_type, handler)` and `dispatch(event)` methods
    - Dispatch to correct handler based on event's source type field
    - _Requirements: 15.2_

  - [x] 14.2 Write property test for CDC handler dispatch correctness
    - **Property 9: CDC Handler Dispatch Correctness**
    - Test: for any CDC event with a source type matching a registered handler, dispatch goes to the correct handler and no other
    - Random CDC events with random source types
    - **Validates: Requirements 15.2**

  - [x] 14.3 Implement `KafkaConsumerService` in `kafka_consumer/consumer.py`
    - Connect to Kafka using `KAFKA_BOOTSTRAP_SERVERS`
    - Subscribe to configured CDC topics
    - Blocking consumer loop: consume, parse, dispatch to `CDCHandlerRegistry`
    - Commit offsets only after successful handler execution (at-least-once semantics)
    - Log errors with offset and topic on parse/handler failures; continue consuming
    - Retry connection with exponential backoff if broker unreachable
    - _Requirements: 15.1, 15.3, 15.4, 15.5, 15.6_

  - [x] 14.4 Write property test for Kafka offset commit after success only
    - **Property 10: Kafka Offset Commit After Success Only**
    - Test: for any sequence of events where some handlers succeed and some fail, offsets committed only for successful events
    - Random event sequences with success/failure outcomes
    - **Validates: Requirements 15.5**

- [x] 15. Data processing engine providers
  - [x] 15.1 Implement `PandasEngineProvider` in `engines/pandas_engine.py`
    - Implement `RuntimeEngineProvider` interface: `execute_query()`, `transform_data()`, `read_data()`, `write_data()`
    - Use pandas library for all operations
    - Register with `ProviderRegistry` under `runtime_engine` type as `"pandas"`
    - _Requirements: 17.1, 17.5_

  - [x] 15.2 Implement `DuckDBEngineProvider` in `engines/duckdb_engine.py`
    - Implement `RuntimeEngineProvider` interface using duckdb for in-process SQL analytics
    - Register with `ProviderRegistry` as `"duckdb"`
    - _Requirements: 17.2, 17.5_

  - [x] 15.3 Implement `PolarsEngineProvider` in `engines/polars_engine.py`
    - Implement `RuntimeEngineProvider` interface using polars with LazyFrame operations
    - Register with `ProviderRegistry` as `"polars"`
    - _Requirements: 17.3, 17.5_

  - [x] 15.4 Implement `SparkEngineProvider` in `engines/spark_engine.py`
    - Implement `RuntimeEngineProvider` interface using PySpark
    - `polars_to_spark(pl_df)`: convert Polars DataFrame to Spark via Arrow interchange (`pl_df.to_arrow()` → Spark DataFrame)
    - `spark_to_polars(spark_df)`: convert Spark DataFrame to Polars via Arrow (`spark_df.toArrow()` → `pl.from_arrow()`)
    - Register with `ProviderRegistry` as `"spark"`
    - _Requirements: 17.4, 17.5_

  - [x] 15.5 Write property test for Spark-Polars Arrow interchange round-trip
    - **Property 11: Spark-Polars Arrow Interchange Round-Trip**
    - Test: for any valid Polars DataFrame, `spark_to_polars(polars_to_spark(df))` produces equivalent data (same columns, types, values)
    - Random Polars DataFrames with various dtypes
    - **Validates: Requirements 17.4**

  - [x] 15.6 Implement `RuntimeEngineManager` in `engines/manager.py`
    - `resolve_engine()`: return engine provider configured via `RUNTIME_ENGINE_PROVIDER` env var
    - Delegate to `ProviderRegistry.resolve("runtime_engine", config)`
    - _Requirements: 17.6_

  - [x] 15.7 Register all engine providers in `engines/apps.py` `ready()` method
    - Register PandasEngineProvider, DuckDBEngineProvider, PolarsEngineProvider, SparkEngineProvider with ProviderRegistry
    - _Requirements: 17.5, 17.6_

- [x] 16. Checkpoint - Verify background workers and engines
  - Ensure Temporal worker connects and registers workflows, Kafka consumer dispatches events correctly, all four engine providers are registered and resolvable via ProviderRegistry. Ask the user if questions arise.

- [x] 17. Infrastructure stubs (deferred — Requirement 16)
  - [x] 17.1 Implement stub views in `infrastructure/views.py`
    - All endpoints return HTTP 501 with message: "Feature planned for future release"
    - Stub endpoints: provision, destroy, status, list under `/api/v1/infrastructure/`
    - _Requirements: 16.3, 16.6_

  - [x] 17.2 Register infrastructure URL patterns in `infrastructure/urls.py`
    - Include in root URL config under `api/v1/infrastructure/`
    - _Requirements: 16.3, 16.4_

- [x] 18. URL routing, wiring, and OpenAPI documentation
  - [x] 18.1 Wire all app URL patterns into `config/urls.py` `api_v1_patterns`
    - Include all app URL patterns: connectors, workspaces, pipeline, system, subscriptions, personas, agents, api_keys, workflows, infrastructure
    - Order static path segments before dynamic path segments to prevent route shadowing
    - _Requirements: 1.5, 22.1, 22.2, 22.3_

  - [x] 18.2 Configure `drf-spectacular` settings for complete schema generation
    - Ensure `SPECTACULAR_SETTINGS` has title `"DataAgentX API"`, correct version, `SERVE_INCLUDE_SCHEMA = False`
    - Add `@extend_schema` decorators on views where needed for accurate request/response schemas
    - Document `ResponseEnvelope` wrapper as top-level response shape
    - Document per-endpoint error responses (400, 404, 500, 501)
    - _Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 25.6, 25.7, 25.8_

- [x] 19. Serializer and validation property tests
  - [x] 19.1 Write property test for serializer round-trip
    - **Property 13: Serializer Round-Trip**
    - Test: for any valid model instance (ApiKey, Persona, WorkspaceConnector, Subscription, InstanceProvision), serializing then validating produces equivalent data
    - Custom strategies per model generating valid instances
    - **Validates: Requirements 21.4**

  - [x] 19.2 Write property test for validation errors producing envelope-wrapped 400
    - **Property 14: Validation Errors Produce Envelope-Wrapped 400**
    - Test: for any serializer and any invalid payload, response is HTTP 400 with `success=false` and field-level error details
    - Custom strategies generating invalid payloads
    - **Validates: Requirements 23.1**

- [x] 20. Docker Compose extensions
  - [x] 20.1 Add Redis, Celery worker, Celery beat, Kafka, Zookeeper, and Temporal worker services to `docker-compose.yml`
    - Redis on port 6379
    - Celery worker: `celery -A config worker`, depends on Redis and PostgreSQL
    - Celery beat: `celery -A config beat`, depends on Redis
    - Kafka on port 9092, Zookeeper on port 2181
    - Temporal worker service running DataAgentX Temporal worker, depends on Temporal server
    - Uncomment and activate existing Temporal and Temporal UI service definitions
    - All services on `dataagentx-network` with health checks
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_

- [x] 21. Final checkpoint - Full integration verification
  - Ensure all tests pass, all endpoints are accessible in Swagger UI at `/api/docs/`, OpenAPI schema includes all new endpoints with correct request/response shapes, and Docker Compose services are properly configured. Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document (14 properties total)
- Unit tests validate specific examples and edge cases
- Requirement 16 (infrastructure provisioning) is deferred — only model, serializer, and 501 stub views
- All models use `managed = False` except `InstanceProvision` which uses `managed = True`
- All endpoints use `AllowAny` initially; authentication enforcement deferred to hardening phase
- SparkEngineProvider includes Polars integration via Apache Arrow interchange
