# Design Document: Django Migration (MSquare)

## Overview

This design covers the migration of DataAgentX from FastAPI + Supabase to Django REST Framework. The existing Django backend already provides a Manager/Provider architecture with `ProviderRegistry`, Keycloak authentication (`AuthManager` + `KeycloakAuthProvider`), health checks, CORS, API versioning, response envelope (`EnvelopeRenderer`), and OpenAPI documentation via `drf-spectacular`.

The migration extends this foundation with 11 new Django apps, 4+ domain models, REST API parity across connectors, pipelines, personas, API keys, workflows, subscriptions, system metadata, and infrastructure stubs. It adds Temporal workflow orchestration for ETL pipelines, Kafka CDC consumption, Celery task infrastructure, SSE streaming for agent execution and field mapping, LLM client integration, and four data processing engine providers (Pandas, DuckDB, Polars, Spark with Polars/Arrow interchange).

All new models targeting existing Supabase tables use `managed = False`. Authentication enforcement is deferred — all endpoints use `AllowAny` initially. The existing Manager/Provider pattern is extended, not replaced.

### Key Design Decisions

1. **Unmanaged models for Supabase tables**: Avoids DDL conflicts during the migration period. Only `InstanceProvision` uses `managed = True` as a new table.
2. **AllowAny permissions initially**: Authentication enforcement is deferred to a hardening phase. The Keycloak middleware is already in place.
3. **In-memory Persona cache**: Module-level dictionary avoids DB round-trips on the read-heavy agent execution path. Invalidated on writes.
4. **Fernet encryption for API keys**: Uses `cryptography.fernet.Fernet` with a key derived from `ENCRYPTION_KEY` env var. Round-trip property guaranteed.
5. **SSE via StreamingHttpResponse**: Django's native streaming response with `text/event-stream` content type for agent token streaming and field mapping progress.
6. **Kahn's algorithm for DAG execution**: Topological sort with Saga pattern compensation and snapshot-based rollback in Temporal workflows.
7. **Spark + Polars via Arrow interchange**: `SparkEngineProvider` converts between Polars and Spark DataFrames using Apache Arrow for zero-copy interop.
8. **Requirement 16 deferred**: Infrastructure provisioning is stub-only (501 responses). No Terraform or Celery tasks.

## Architecture

The system follows a layered architecture extending the existing Django project:

```mermaid
graph TB
    subgraph "API Layer (Django REST Framework)"
        URLs["URL Router<br/>api/v1/*"]
        Views["ViewSets & APIViews"]
        Serializers["DRF Serializers"]
        Envelope["EnvelopeRenderer"]
    end

    subgraph "Service Layer"
        ConnSvc["ConnectorService"]
        PipeSvc["PipelineService"]
        PersonaSvc["PersonaService + Cache"]
        ApiKeySvc["ApiKeyService + Fernet"]
        LLMClient["LLMClient (httpx)"]
        AgentSvc["AgentService + SSE"]
        SubSvc["SubscriptionService"]
        SysSvc["SystemMetadataService"]
    end

    subgraph "Manager/Provider Layer (Existing Pattern)"
        AuthMgr["AuthManager"]
        WfMgr["WorkflowManager"]
        RtMgr["RuntimeEngineManager"]
        Registry["ProviderRegistry"]
    end

    subgraph "Infrastructure Providers"
        Keycloak["KeycloakAuthProvider"]
        Temporal["TemporalWorkflowProvider"]
        Engines["Pandas | DuckDB | Polars | Spark"]
    end

    subgraph "Background Workers"
        CeleryW["Celery Worker"]
        CeleryB["Celery Beat"]
        TempW["Temporal Worker"]
        KafkaC["Kafka Consumer"]
    end

    subgraph "Data Layer"
        Models["Django ORM Models<br/>(managed=False)"]
        PG["PostgreSQL"]
    end

    subgraph "External Services"
        Redis["Redis"]
        KafkaBroker["Kafka"]
        TemporalSrv["Temporal Server"]
        LLMProviders["OpenAI / Anthropic / Google"]
    end

    URLs --> Views
    Views --> Serializers
    Views --> Envelope
    Views --> ConnSvc
    Views --> PipeSvc
    Views --> PersonaSvc
    Views --> ApiKeySvc
    Views --> AgentSvc
    Views --> SubSvc
    Views --> SysSvc
    ConnSvc --> Models
    PipeSvc --> WfMgr
    PipeSvc --> LLMClient
    AgentSvc --> LLMClient
    AgentSvc --> PersonaSvc
    AgentSvc --> ApiKeySvc
    ApiKeySvc --> Models
    PersonaSvc --> Models
    SubSvc --> Models
    WfMgr --> Registry
    RtMgr --> Registry
    AuthMgr --> Registry
    Registry --> Keycloak
    Registry --> Temporal
    Registry --> Engines
    CeleryW --> Redis
    TempW --> TemporalSrv
    KafkaC --> KafkaBroker
    Models --> PG
    LLMClient --> LLMProviders
```

### Request Flow

```mermaid
sequenceDiagram
    participant Client
    participant Middleware as Auth Middleware
    participant View as DRF View
    participant Serializer
    participant Service
    participant Model as Django ORM
    participant Envelope as EnvelopeRenderer

    Client->>Middleware: HTTP Request
    Middleware->>Middleware: Validate Bearer Token (or AllowAny)
    Middleware->>View: request.user_context attached
    View->>Serializer: Validate request body
    Serializer-->>View: Validated data
    View->>Service: Business logic
    Service->>Model: DB operations
    Model-->>Service: QuerySet / instance
    Service-->>View: Result
    View->>Envelope: Response data
    Envelope-->>Client: {success, data, message, metadata}
```

## Components and Interfaces

### New Django Apps

| App | Purpose | Key Components |
|-----|---------|----------------|
| `connectors` | Connector registry, metadata, OAuth, testing | `ConnectorRegistry`, `ConnectorService`, views, serializers |
| `pipeline` | DAG validation, preview, generation, trigger | `PipelineService`, `DAGValidator`, views, serializers |
| `system` | Platform metadata endpoint | `SystemMetadataView` |
| `subscriptions` | CDC subscription management | `Subscription` model, `SubscriptionService`, views |
| `personas` | Persona CRUD with in-memory cache | `Persona` model, `PersonaCache`, views, serializers |
| `api_keys` | API key CRUD with Fernet encryption | `ApiKey` model, `FernetEncryption`, views, serializers |
| `workflows` | Temporal workflow control API | `WorkflowControlView`, views |
| `kafka_consumer` | Kafka CDC consumer daemon | `KafkaConsumerService`, `CDCHandlerRegistry` |
| `temporal_worker` | Temporal worker process | `ETLWorkflow`, `ETLActivities`, worker runner |
| `engines` | Runtime engine provider implementations | `PandasEngineProvider`, `DuckDBEngineProvider`, `PolarsEngineProvider`, `SparkEngineProvider` |
| `infrastructure` | Stub provisioning API (deferred) | `InstanceProvision` model, stub views returning 501 |

### ConnectorService

```python
class ConnectorRegistry:
    """In-memory registry of supported connector types with metadata."""
    _connectors: dict[str, ConnectorDefinition]  # keyed by connector_type

    def list_all(self) -> list[ConnectorDefinition]: ...
    def get(self, connector_type: str) -> ConnectorDefinition | None: ...

class ConnectorService:
    """Service layer for connector operations."""
    def test_connection(self, params: dict) -> TestResult: ...
    def get_schemas(self, connector_id: UUID) -> list[str]: ...
    def get_tables(self, connector_id: UUID, schema: str | None) -> list[str]: ...
    def get_columns(self, connector_id: UUID, table: str) -> list[ColumnInfo]: ...
    def get_oauth_authorize_url(self, connector_type: str, workspace_id: UUID, redirect_uri: str) -> str: ...
    def handle_oauth_callback(self, connector_type: str, code: str) -> WorkspaceConnector: ...
    def refresh_oauth_tokens(self, connector_id: UUID) -> None: ...
```

### PipelineService

```python
class DAGValidator:
    """Validates pipeline DAG definitions for cycles and integrity."""
    def validate(self, dag: dict) -> ValidationResult: ...
    def detect_cycles(self, nodes: list, edges: list) -> list[list[str]]: ...
    def topological_sort(self, nodes: list, edges: list) -> list[str]: ...

class PipelineService:
    """Service layer for pipeline operations."""
    def validate_dag(self, definition: dict) -> ValidationResult: ...
    def preview_dag(self, definition: dict) -> DAGPreview: ...
    def generate_dag(self, description: str, workspace_id: UUID) -> dict: ...
    def trigger_pipeline(self, pipeline_id: UUID, params: dict) -> str: ...  # returns workflow_run_id
```

### PersonaCache

```python
# Module-level cache — populated on first read, invalidated on writes
_persona_cache: dict[UUID, Persona] = {}
_cache_loaded: bool = False

class PersonaCache:
    """In-memory persona cache with invalidation on write."""
    @staticmethod
    def get_all() -> list[Persona]: ...
    @staticmethod
    def get(persona_id: UUID) -> Persona | None: ...
    @staticmethod
    def invalidate() -> None: ...
    @staticmethod
    def _load_if_needed() -> None: ...
```

### FernetEncryption

```python
class FernetEncryption:
    """Fernet-based symmetric encryption for API key storage."""
    @staticmethod
    def encrypt(plaintext: str) -> str: ...
    @staticmethod
    def decrypt(ciphertext: str) -> str: ...
    @staticmethod
    def _get_fernet() -> Fernet: ...  # derives key from ENCRYPTION_KEY env var
```

### LLMClient

```python
class LLMClient:
    """Dispatches LLM requests to configured providers with streaming support."""
    async def stream_completion(
        self, provider: str, workspace_id: UUID,
        messages: list[dict], model: str, temperature: float, max_tokens: int
    ) -> AsyncGenerator[str, None]: ...

    def _resolve_api_key(self, provider: str, workspace_id: UUID) -> str: ...
    def _get_provider_url(self, provider: str) -> str: ...
```

### SSE Streaming Pattern

Both agent execution (Req 11) and field mapping (Req 6) use the same SSE pattern:

```python
def sse_stream_view(request):
    def event_generator():
        try:
            for chunk in process():
                yield f"data: {json.dumps(chunk)}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'content': str(e)})}\n\n"

    response = StreamingHttpResponse(
        event_generator(),
        content_type="text/event-stream"
    )
    response["Cache-Control"] = "no-cache"
    response["X-Accel-Buffering"] = "no"
    return response
```

### ETL Workflow (Temporal)

```python
@workflow.defn
class ETLWorkflow:
    """Executes pipeline DAG with Kahn's algorithm and Saga compensation."""

    @workflow.run
    async def run(self, dag: dict) -> dict:
        execution_order = topological_sort_kahn(dag)
        completed_snapshots = []
        for node_id in execution_order:
            try:
                snapshot = await workflow.execute_activity(
                    execute_step, args=[node_id, dag],
                    start_to_close_timeout=timedelta(minutes=30)
                )
                completed_snapshots.append((node_id, snapshot))
            except Exception:
                # Saga compensation: reverse order rollback
                for comp_node_id, comp_snapshot in reversed(completed_snapshots):
                    await workflow.execute_activity(
                        compensate_step, args=[comp_node_id, comp_snapshot],
                        start_to_close_timeout=timedelta(minutes=10)
                    )
                raise
        return {"status": "completed", "steps": len(execution_order)}
```

### Kafka Consumer

```python
class CDCHandlerRegistry:
    """Registry of CDC event handlers keyed by source type."""
    _handlers: dict[str, Callable]  # generic, salesforce, quickbooks

    def register(self, source_type: str, handler: Callable) -> None: ...
    def dispatch(self, event: CDCEvent) -> None: ...

class KafkaConsumerService:
    """Daemon that consumes CDC events from Kafka topics."""
    def start(self) -> None: ...  # blocking consumer loop
    def _process_message(self, message) -> None: ...
    def _commit_offset(self, message) -> None: ...  # only after successful handling
```

### Engine Providers

All four engine providers implement the existing `RuntimeEngineProvider` interface:

```python
class PandasEngineProvider(RuntimeEngineProvider):
    """Pandas-based data processing engine."""
    def execute_query(self, query, params=None): ...  # pd.read_sql
    def transform_data(self, input_data, config): ...  # DataFrame operations
    def read_data(self, source_config): ...  # pd.read_csv, read_json, etc.
    def write_data(self, data, dest_config): ...  # to_csv, to_sql, etc.

class DuckDBEngineProvider(RuntimeEngineProvider):
    """DuckDB-based in-process SQL analytics engine."""
    def execute_query(self, query, params=None): ...  # duckdb.sql()
    def transform_data(self, input_data, config): ...  # SQL-based transforms
    def read_data(self, source_config): ...
    def write_data(self, data, dest_config): ...

class PolarsEngineProvider(RuntimeEngineProvider):
    """Polars-based high-performance columnar engine."""
    def execute_query(self, query, params=None): ...  # pl.SQLContext
    def transform_data(self, input_data, config): ...  # LazyFrame operations
    def read_data(self, source_config): ...  # pl.read_csv, scan_parquet, etc.
    def write_data(self, data, dest_config): ...

class SparkEngineProvider(RuntimeEngineProvider):
    """PySpark engine with Polars integration via Arrow interchange."""
    def execute_query(self, query, params=None): ...  # spark.sql()
    def transform_data(self, input_data, config): ...
    def read_data(self, source_config): ...
    def write_data(self, data, dest_config): ...

    def polars_to_spark(self, pl_df: pl.DataFrame) -> SparkDataFrame:
        """Convert Polars DataFrame to Spark via Arrow."""
        arrow_table = pl_df.to_arrow()
        return self._spark.createDataFrame(arrow_table.to_pandas())
        # Or with spark >= 3.4: self._spark.createDataFrame(arrow_table)

    def spark_to_polars(self, spark_df: SparkDataFrame) -> pl.DataFrame:
        """Convert Spark DataFrame to Polars via Arrow."""
        arrow_batches = spark_df.toArrow()  # requires spark.sql.execution.arrow.pyspark.enabled=true
        return pl.from_arrow(arrow_batches)
```

### URL Routing Structure

All URLs are registered under `/api/v1/` with static paths ordered before dynamic paths:

```python
# config/urls.py — api_v1_patterns
api_v1_patterns = [
    # Connectors — static paths first
    path("connectors/registry", ...),
    path("connectors/registry/<str:connector_type>", ...),
    path("connectors/test", ...),
    path("connectors/oauth/<str:connector_type>/authorize", ...),
    path("connectors/oauth/<str:connector_type>/callback", ...),
    path("connectors/oauth/<str:connector_type>/refresh", ...),
    path("connectors/<uuid:connector_id>/metadata/schemas", ...),
    path("connectors/<uuid:connector_id>/metadata/tables", ...),
    path("connectors/<uuid:connector_id>/metadata/columns/<str:table_name>", ...),

    # Workspaces — connector CRUD + field mapping
    path("workspaces/<uuid:workspace_id>/connectors", ...),
    path("workspaces/<uuid:workspace_id>/connectors/<uuid:connector_id>", ...),
    path("workspaces/<uuid:workspace_id>/connectors/<uuid:connector_id>/field-mapping", ...),
    path("workspaces/<uuid:workspace_id>/connectors/<uuid:connector_id>/mapping-run", ...),

    # Pipeline
    path("pipeline/validate", ...),
    path("pipeline/preview-dag", ...),
    path("pipeline/generate-dag", ...),
    path("pipeline/trigger", ...),

    # System
    path("system/metadata", ...),

    # Subscriptions
    path("subscriptions/<uuid:connector_id>/activate", ...),
    path("subscriptions/<uuid:connector_id>/pause", ...),
    path("subscriptions/<uuid:connector_id>/status", ...),

    # Personas
    path("personas", ...),
    path("personas/<uuid:persona_id>", ...),

    # Agents
    path("agents/run", ...),

    # API Keys
    path("api-keys", ...),
    path("api-keys/<uuid:key_id>", ...),

    # Workflows
    path("workflows/<str:workflow_id>/pause", ...),
    path("workflows/<str:workflow_id>/resume", ...),
    path("workflows/<str:workflow_id>/cancel", ...),
    path("workflows/<str:workflow_id>/terminate", ...),
    path("workflows/<str:workflow_id>/retry", ...),
    path("workflows/<str:workflow_id>/status", ...),

    # Infrastructure (stubs — 501)
    path("infrastructure/", include("infrastructure.urls")),
]
```


## Data Models

### Entity Relationship Diagram

```mermaid
erDiagram
    Workspace ||--o{ WorkspaceMember : "has members"
    Workspace ||--o{ WorkspaceConnector : "has connectors"
    Workspace ||--o{ Subscription : "has subscriptions"
    Workspace ||--o{ ApiKey : "has api keys"
    Workspace ||--o{ Persona : "has personas"
    Workspace ||--o{ InstanceProvision : "has provisions"

    WorkspaceConnector ||--o| Subscription : "has subscription"

    Workspace {
        uuid id PK
        string name
        string slug UK
        uuid owner_id
        json settings
        bool is_active
        datetime created_at
        datetime updated_at
    }

    WorkspaceMember {
        uuid id PK
        uuid workspace_id FK
        uuid user_id
        string role
        datetime created_at
        datetime updated_at
    }

    WorkspaceConnector {
        uuid id PK
        uuid workspace_id FK
        string connector_id
        string data_source_id
        string name
        string display_name
        string api_type
        string auth_type
        json tenant_support
        json credentials
        json account_info
        string region
        datetime created_at
        datetime updated_at
    }

    ApiKey {
        uuid id PK
        uuid user_id
        uuid workspace_id
        string provider
        string model
        string label
        text api_key_encrypted
        bool is_active
        datetime last_used_at
        datetime created_at
        datetime updated_at
    }

    Persona {
        uuid id PK
        string slug
        string name
        text description
        text system_prompt
        string model
        float temperature
        int max_tokens
        json tags
        uuid created_by
        uuid workspace_id
        bool is_system
        bool is_active
        datetime created_at
        datetime updated_at
    }

    Subscription {
        uuid id PK
        uuid workspace_connector_id FK
        string status
        datetime last_event_at
        json config
        datetime created_at
        datetime updated_at
    }

    InstanceProvision {
        uuid id PK
        uuid workspace_id FK
        uuid user_id
        string cloud_provider
        string region
        string instance_size
        string cluster_name
        string temporal_namespace
        string status
        json terraform_state
        string droplet_id
        string droplet_ip
        string temporal_host
        text error_message
        decimal cost_per_hour
        datetime created_at
        datetime updated_at
        datetime destroyed_at
    }
```

### Model Details

#### ApiKey (`api_keys/models.py`)
- **Table**: `user_api_keys` (existing Supabase table)
- **Managed**: `False`
- **Provider choices**: openai, gemini, ollama, localai
- **Encryption**: `api_key_encrypted` field stores Fernet-encrypted ciphertext
- **Unique constraint**: `(user_id, workspace_id, provider, label)`
- **Soft delete**: `is_active` flag (DELETE sets to `False`)

#### Persona (`personas/models.py`)
- **Table**: `agent_personas` (existing Supabase table)
- **Managed**: `False`
- **Unique constraint**: `(slug, workspace_id)`
- **System protection**: `is_system=True` personas cannot be deleted (HTTP 403)
- **Cache**: Module-level `_persona_cache` dict, invalidated on create/update/delete
- **Validation**: `temperature` in [0.0, 2.0], `max_tokens` >= 1

#### WorkspaceConnector (`workspaces/models.py`)
- **Table**: `workspace_connectors` (existing Supabase table)
- **Managed**: `False`
- **JSON fields**: `tenant_support`, `credentials`, `account_info` store flexible connector config
- **Relationship**: Linked to `Workspace` via `workspace_id` UUID (no Django FK due to `managed=False`)

#### Subscription (`subscriptions/models.py`)
- **Table**: `subscriptions` (existing Supabase table)
- **Managed**: `False`
- **Status choices**: active, paused, inactive
- **Relationship**: `workspace_connector_id` UUID links to `WorkspaceConnector`

#### InstanceProvision (`infrastructure/models.py`)
- **Table**: `instance_provisions` (NEW table — not in Supabase)
- **Managed**: `True` (Django manages DDL)
- **Status choices**: pending, provisioning, running, failed, destroyed
- **Cloud choices**: digitalocean, aws (future), gcp (future)
- **Note**: Only model + serializer + stub views. No Terraform execution.

### Serializer Strategy

Each model has corresponding DRF serializers:

| Model | Serializers | Notes |
|-------|------------|-------|
| `ApiKey` | `ApiKeyCreateSerializer`, `ApiKeyResponseSerializer` | Create accepts plaintext key; Response masks key (last 4 chars) |
| `Persona` | `PersonaSerializer` | Full CRUD; validates temperature/max_tokens ranges |
| `WorkspaceConnector` | `WorkspaceConnectorSerializer` | Full CRUD with nested JSON fields |
| `Subscription` | `SubscriptionSerializer`, `SubscriptionStatusSerializer` | Status includes last_event_at, event_count, consumer_lag |
| `InstanceProvision` | `InstanceProvisionSerializer`, `InstanceProvisionStatusSerializer` | Stub only — used for OpenAPI schema generation |

### Configuration Extensions

`settings.py` `PROVIDER_CONFIG` additions:

```python
PROVIDER_CONFIG = {
    # ... existing auth, storage, config, workflow, observability, compute, runtime_engine ...
    "kafka": {
        "bootstrap_servers": os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "kafka:9092"),
        "consumer_group": os.environ.get("KAFKA_CONSUMER_GROUP", "dataagentx-cdc"),
    },
    "llm": {
        "openai": {
            "base_url": os.environ.get("LLM_OPENAI_BASE_URL", "https://api.openai.com/v1"),
        },
        "anthropic": {
            "base_url": os.environ.get("LLM_ANTHROPIC_BASE_URL", "https://api.anthropic.com"),
        },
        "google": {
            "base_url": os.environ.get("LLM_GOOGLE_BASE_URL", "https://generativelanguage.googleapis.com"),
        },
    },
}

# Celery
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://redis:6379/0")
CELERY_RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", "redis://redis:6379/0")
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_BEAT_SCHEDULE = {}

# Encryption
ENCRYPTION_KEY = os.environ.get("ENCRYPTION_KEY", "")
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Fernet Encryption Round-Trip

*For any* valid API key string (non-empty), encrypting it with `FernetEncryption.encrypt()` and then decrypting the result with `FernetEncryption.decrypt()` SHALL produce the original API key string.

**Validates: Requirements 12.7**

### Property 2: API Key Masking

*For any* API key string of length ≥ 4, the masked representation SHALL show only the last 4 characters prefixed with asterisks, and *for any* API key string of length < 4, the masked representation SHALL show only asterisks. The masked value SHALL never reveal the full key.

**Validates: Requirements 12.2, 12.3**

### Property 3: DAG Cycle Detection

*For any* directed graph definition, the DAG validator SHALL return valid=true if and only if the graph contains no cycles. *For any* graph containing a cycle, the validator SHALL identify at least one node involved in the cycle.

**Validates: Requirements 7.1, 7.5**

### Property 4: Topological Sort Respects Edge Dependencies

*For any* valid (acyclic) DAG with nodes and edges, the topological sort produced by Kahn's algorithm SHALL place every source node before its target node for all edges. That is, for every edge (u, v), the index of u in the sorted output SHALL be less than the index of v.

**Validates: Requirements 7.2, 14.2**

### Property 5: Saga Compensation Reverse Order

*For any* sequence of N successfully completed ETL steps followed by a failure at step N+1, the Saga compensation SHALL execute compensation activities for the N completed steps in reverse order of their completion. The first compensation activity SHALL correspond to the last completed step, and the last compensation activity SHALL correspond to the first completed step.

**Validates: Requirements 14.4**

### Property 6: Persona Cache Consistency

*For any* sequence of persona write operations (create, update, delete), reading from the Persona cache after each write SHALL return data consistent with the current database state. Specifically: after a create, the new persona SHALL appear in cache reads; after an update, the cache SHALL reflect the updated fields; after a delete, the persona SHALL not appear in cache reads.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.7**

### Property 7: Workspace Connector CRUD Round-Trip

*For any* valid workspace connector configuration, creating a connector via POST and then reading it back via GET SHALL produce a resource whose fields match the original configuration (excluding server-generated fields like id, created_at, updated_at).

**Validates: Requirements 5.1, 5.3**

### Property 8: Field Mapping CRUD Round-Trip

*For any* valid field mapping configuration, creating a mapping via POST and then reading it back via GET SHALL produce a resource whose mapping fields match the original configuration.

**Validates: Requirements 6.1, 6.2**

### Property 9: CDC Handler Dispatch Correctness

*For any* CDC event with a source type field matching a registered handler (generic, salesforce, quickbooks), the Kafka consumer SHALL dispatch the event to the handler registered for that source type and no other handler.

**Validates: Requirements 15.2**

### Property 10: Kafka Offset Commit After Success Only

*For any* sequence of CDC events where some handlers succeed and some raise exceptions, the Kafka consumer SHALL commit offsets only for events whose handlers completed successfully. Events with failed handlers SHALL not have their offsets committed.

**Validates: Requirements 15.5**

### Property 11: Spark-Polars Arrow Interchange Round-Trip

*For any* valid Polars DataFrame, converting it to a Spark DataFrame via Arrow interchange (`polars_to_spark`) and then converting back to Polars (`spark_to_polars`) SHALL produce a DataFrame with equivalent data (same column names, data types, and values).

**Validates: Requirements 17.4**

### Property 12: Pagination Metadata Correctness

*For any* list of N items with a requested page_size P, the pagination metadata SHALL report `total_count = N`, `total_pages = ceil(N / P)`, and the current page's items SHALL have length `min(P, N - (page - 1) * P)` for valid page numbers.

**Validates: Requirements 21.3**

### Property 13: Serializer Round-Trip

*For any* valid model instance of ApiKey, Persona, WorkspaceConnector, Subscription, or InstanceProvision, serializing the instance with its DRF serializer and then validating the serialized data with the same serializer SHALL produce validated data equivalent to the original instance's field values (excluding read-only and auto-generated fields).

**Validates: Requirements 21.4**

### Property 14: Validation Errors Produce Envelope-Wrapped 400

*For any* DRF serializer and any request payload that violates at least one field validation rule, the API response SHALL have HTTP status 400, `success=false`, and `data` containing field-level error details identifying the invalid fields.

**Validates: Requirements 23.1**

## Error Handling

### Global Exception Handler

A custom DRF exception handler wraps all errors in the `ResponseEnvelope` format:

```python
# core/api/exceptions.py
from rest_framework.views import exception_handler
from core.api.response import ResponseEnvelope

def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is not None:
        envelope, _ = ResponseEnvelope.error(
            message=str(exc.detail) if hasattr(exc, 'detail') else str(exc),
            data=response.data if hasattr(response, 'data') else None,
            status_code=response.status_code,
        )
        response.data = envelope
    return response
```

Registered in `settings.py`:
```python
REST_FRAMEWORK = {
    ...
    "EXCEPTION_HANDLER": "core.api.exceptions.custom_exception_handler",
}
```

### Error Response Patterns

| Scenario | HTTP Status | Response Shape |
|----------|-------------|----------------|
| Serializer validation failure | 400 | `{success: false, data: {field: [errors]}, message: "Validation error"}` |
| Resource not found | 404 | `{success: false, data: null, message: "Persona abc123 not found"}` |
| System persona delete | 403 | `{success: false, data: null, message: "System personas cannot be deleted"}` |
| Encryption not configured | 500 | `{success: false, data: null, message: "Encryption is not configured"}` |
| Unhandled exception | 500 | `{success: false, data: null, message: "Internal server error"}` |
| Infrastructure stub | 501 | `{success: false, data: null, message: "Feature planned for future release"}` |
| OAuth failure | 400 | `{success: false, data: {error_code, description}, message: "OAuth error"}` |
| Connector test failure | 400 | `{success: false, data: {reason}, message: "Connection failed"}` |
| Workflow not found | 404 | `{success: false, data: null, message: "Workflow xyz not found"}` |
| Kafka/Temporal unreachable | 503 | `{success: false, data: null, message: "Service unavailable"}` |

### SSE Error Handling

SSE streams emit error events inline rather than HTTP error responses:

```json
{"type": "error", "content": "LLM provider returned 401: Invalid API key", "metadata": {"provider": "openai"}}
```

After emitting the error event, the stream closes. Client disconnection is detected via generator cleanup (`GeneratorExit` or checking `request.META.get('wsgi.input')` readability).

## Testing Strategy

### Dual Testing Approach

This feature uses both unit tests and property-based tests for comprehensive coverage.

**Property-Based Testing Library**: [Hypothesis](https://hypothesis.readthedocs.io/) for Python

**Configuration**:
- Minimum 100 iterations per property test (`@settings(max_examples=100)`)
- Each property test references its design document property via tag comment
- Tag format: `# Feature: django-migration, Property {N}: {title}`

### Property-Based Tests

| Property | Test Target | Generator Strategy |
|----------|------------|-------------------|
| P1: Fernet round-trip | `FernetEncryption` | `st.text(min_size=1)` for API key strings |
| P2: Key masking | `mask_api_key()` | `st.text(min_size=1, max_size=200)` |
| P3: DAG cycle detection | `DAGValidator.validate()` | Custom strategy generating random directed graphs (with/without cycles) |
| P4: Topological sort | `topological_sort_kahn()` | Custom strategy generating random acyclic directed graphs |
| P5: Saga compensation | `ETLWorkflow` compensation logic | Random step sequences with configurable failure point |
| P6: Persona cache | `PersonaCache` | Random sequences of create/update/delete operations |
| P7: Connector round-trip | `WorkspaceConnectorSerializer` | Random valid connector configs |
| P8: Field mapping round-trip | Field mapping serializer | Random valid field mapping configs |
| P9: CDC dispatch | `CDCHandlerRegistry.dispatch()` | Random CDC events with random source types |
| P10: Offset commit | `KafkaConsumerService` | Random event sequences with success/failure outcomes |
| P11: Spark-Polars interchange | `SparkEngineProvider` | Random Polars DataFrames with various dtypes |
| P12: Pagination metadata | Pagination utility | `st.integers(min_value=0, max_value=10000)` for counts, `st.integers(min_value=1, max_value=100)` for page_size |
| P13: Serializer round-trip | All DRF serializers | Custom strategies per model generating valid instances |
| P14: Validation errors | All DRF serializers | Custom strategies generating invalid payloads |

### Unit Tests (Example-Based)

| Area | Tests |
|------|-------|
| Model definitions | Verify field types, Meta options, constraints for all models |
| Connector registry | GET /registry returns expected shape; GET /registry/{type} returns details |
| OAuth flow | Mock OAuth authorize URL generation; mock callback token exchange |
| System metadata | GET /system/metadata returns version, features, connectors |
| SSE streaming | Verify event format (type, content, metadata); verify done event; verify error event |
| Workflow control | Mock Temporal signals for pause/resume/cancel/terminate/retry |
| Infrastructure stubs | All stub endpoints return 501 |
| Engine registration | Each engine provider registered and resolvable via ProviderRegistry |
| Celery config | celery.py creates app, autodiscovers tasks, uses Redis broker |
| OpenAPI schema | Schema includes all endpoints, envelope wrapper, error responses |

### Integration Tests

| Area | Tests |
|------|-------|
| Connector test/metadata | Mock external data sources, verify connection test and metadata retrieval |
| LLM client | Mock httpx calls to OpenAI/Anthropic/Google, verify streaming |
| Subscription management | Mock Kafka consumer, verify activate/pause/status flows |
| Pipeline trigger | Mock WorkflowManager, verify workflow submission |
| Temporal worker | Mock Temporal connection, verify workflow/activity registration |
| Kafka consumer | Mock confluent-kafka, verify message consumption and offset commits |

### Test Organization

```
backend/
├── connectors/tests/
│   ├── test_registry.py
│   ├── test_connector_service.py
│   ├── test_oauth.py
│   └── test_serializers.py
├── pipeline/tests/
│   ├── test_dag_validator.py          # Properties 3, 4
│   └── test_pipeline_service.py
├── personas/tests/
│   ├── test_cache.py                  # Property 6
│   ├── test_views.py
│   └── test_serializers.py
├── api_keys/tests/
│   ├── test_encryption.py             # Properties 1, 2
│   ├── test_views.py
│   └── test_serializers.py
├── workflows/tests/
│   └── test_views.py
├── temporal_worker/tests/
│   ├── test_etl_workflow.py           # Properties 4, 5
│   └── test_kahn.py
├── kafka_consumer/tests/
│   ├── test_handler_registry.py       # Property 9
│   └── test_consumer.py              # Property 10
├── engines/tests/
│   ├── test_pandas_engine.py
│   ├── test_duckdb_engine.py
│   ├── test_polars_engine.py
│   └── test_spark_engine.py           # Property 11
├── subscriptions/tests/
│   └── test_views.py
├── infrastructure/tests/
│   └── test_stubs.py
├── system/tests/
│   └── test_metadata.py
├── workspaces/tests/
│   ├── test_connector_views.py        # Property 7
│   └── test_field_mapping.py          # Property 8
└── core/tests/
    ├── test_pagination.py             # Property 12
    ├── test_serializer_roundtrip.py   # Property 13
    └── test_validation_errors.py      # Property 14
```
