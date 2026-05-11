# Design Document: Pipeline Execution Engine

## Overview

The Pipeline Execution Engine extends DataAgentX's existing pipeline infrastructure to support full end-to-end execution. It introduces a runtime abstraction layer that dispatches merged component code to external execution environments (Snowflake first, Databricks and DataAgentX later), with supporting capabilities for validation, preview, metrics, streaming, control, schema discovery, DDL operations, session management, credential security, history, concurrency control, and error classification.

The design follows the existing codebase patterns:
- **Models**: Inherit from `Base, BaseModel` (UUID v7 PK, workspace-scoped, audit columns, soft delete)
- **Services**: Abstract base class + Factory + Registry decorator pattern
- **Routers**: `Depends(get_workspace_context)` and `Depends(get_db)` for multi-tenant isolation
- **Schemas**: Pydantic with `SchemaBase` (has `from_attributes=True`)

### Key Design Decisions

1. **Runtime Provider Pattern**: Mirrors the existing `PipelineServiceBase` → `DefaultPipelineService` pattern with `RuntimeProviderBase` → `SnowflakeRuntimeProvider`, using a registry decorator and factory function.
2. **Session Pooling**: Workspace-scoped in-memory pool with health checks, avoiding external pool managers for simplicity.
3. **Code Merging**: Topological sort on the pipeline draft's `connections` array to determine execution order, producing a single merged query string.
4. **SSE Streaming**: Uses `sse-starlette` with FastAPI's `EventSourceResponse` for live log streaming.
5. **Credential Encryption**: Uses Fernet symmetric encryption with the existing `ENCRYPTION_KEY` setting.
6. **Concurrency Control**: Database-level check on `transfer_runs` table for active runs, with zombie detection via stale threshold.

## Architecture

```mermaid
graph TB
    subgraph "API Layer"
        R1[Pipeline Router<br>/api/v1/pipelines]
        R2[System Runtimes Router<br>/api/v1/system-runtimes]
    end

    subgraph "Service Layer"
        EO[ExecutionOrchestrator]
        CM[CodeMergerService]
        SP[SessionPoolManager]
        CC[ConcurrencyController]
        CE[CredentialEncryptor]
        EC[ErrorClassifier]
    end

    subgraph "Runtime Abstraction"
        RB[RuntimeProviderBase]
        SF[SnowflakeRuntimeProvider]
        DB[DatabricksRuntimeProvider]
        DA[DataAgentXRuntimeProvider]
        RF[RuntimeFactory + Registry]
    end

    subgraph "Data Layer"
        PC[pipeline_components]
        SR[system_runtimes]
        TR[transfer_runs]
    end

    R1 --> EO
    R1 --> CM
    R2 --> CE
    EO --> CM
    EO --> RF
    EO --> SP
    EO --> CC
    EO --> EC
    RF --> SF
    RF --> DB
    RF --> DA
    SF --> SP
    EO --> TR
    CM --> PC
    R2 --> SR
```

### Execution Flow

```mermaid
sequenceDiagram
    participant Client
    participant Router
    participant ConcurrencyCtrl
    participant Orchestrator
    participant CodeMerger
    participant SessionPool
    participant RuntimeProvider
    participant Database

    Client->>Router: POST /pipelines/{id}/execute
    Router->>ConcurrencyCtrl: check_can_execute(pipeline_id)
    ConcurrencyCtrl->>Database: Query active runs
    ConcurrencyCtrl-->>Router: OK / 409 Conflict

    Router->>Orchestrator: execute(pipeline_id, options)
    Orchestrator->>Database: Create TransferRun (status=running)
    Orchestrator->>CodeMerger: merge(pipeline_id)
    CodeMerger->>Database: Fetch pipeline_components
    CodeMerger->>CodeMerger: Topological sort
    CodeMerger-->>Orchestrator: merged_query

    Orchestrator->>SessionPool: get_session(workspace_id, runtime_config)
    SessionPool-->>Orchestrator: session

    Orchestrator->>RuntimeProvider: execute_query(merged_query)
    RuntimeProvider-->>Orchestrator: result (query_ids)

    Orchestrator->>RuntimeProvider: get_execution_metrics(query_ids)
    RuntimeProvider-->>Orchestrator: metrics

    Orchestrator->>Database: Update TransferRun (status=success, metrics)
    Orchestrator-->>Router: TransferRun response
    Router-->>Client: 200 OK
```

## Components and Interfaces

### 1. RuntimeProviderBase (Abstract Class)

```python
# backend/app/services/runtimes/base.py
from abc import ABC, abstractmethod
from typing import Any, AsyncGenerator

class RuntimeProviderBase(ABC):
    """Abstract base for runtime provider implementations."""

    @abstractmethod
    def validate_query(self, query: str) -> dict:
        """Validate a query without executing it."""
        ...

    @abstractmethod
    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        """Execute a query against the runtime. Returns query_ids mapping."""
        ...

    @abstractmethod
    def get_status(self) -> dict:
        """Get the current status of the runtime provider."""
        ...

    @abstractmethod
    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        """Retrieve a limited result set for a specific node's query."""
        ...

    @abstractmethod
    def get_execution_metrics(self, query_id: str) -> dict:
        """Retrieve execution metrics for a completed query."""
        ...

    @abstractmethod
    def get_query_status(self, query_id: str) -> dict:
        """Get the current state of a specific query."""
        ...

    @abstractmethod
    def cancel_query(self, query_id: str) -> bool:
        """Cancel a running query. Returns True if cancellation submitted."""
        ...

    @abstractmethod
    def validate_connection(self) -> bool:
        """Test whether the runtime is reachable with current credentials."""
        ...

    @abstractmethod
    def discover_schema(
        self, level: str, database: str | None = None,
        schema: str | None = None, table: str | None = None
    ) -> dict:
        """Introspect runtime metadata catalog at the specified level."""
        ...

    @abstractmethod
    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        """Execute a DDL operation (create/alter/drop) on a schema object."""
        ...

    @abstractmethod
    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        """Yield log entries as queries transition between states."""
        ...

    @abstractmethod
    def retry_query(self, query_id: str, node_id: str) -> dict:
        """Re-execute a failed query and return new query_id."""
        ...

    @abstractmethod
    def create_session(self, config: dict) -> Any:
        """Establish a connection session with the runtime."""
        ...

    @abstractmethod
    def close_session(self) -> None:
        """Gracefully terminate the active session."""
        ...

    @abstractmethod
    def classify_error(self, error: Exception) -> str:
        """Classify an error as 'transient', 'permanent', or 'timeout'."""
        ...
```

### 2. Runtime Factory + Registry

```python
# backend/app/services/runtimes/factory.py
from typing import Dict, Type
from .base import RuntimeProviderBase

RUNTIME_PROVIDER_REGISTRY: Dict[str, Type[RuntimeProviderBase]] = {}

def register_runtime_provider(runtime_type: str):
    """Decorator for auto-registration of runtime providers."""
    def wrapper(cls: Type[RuntimeProviderBase]):
        RUNTIME_PROVIDER_REGISTRY[runtime_type] = cls
        return cls
    return wrapper

def get_runtime_provider(runtime_type: str, config: dict) -> RuntimeProviderBase:
    """Factory function — instantiate a runtime provider from registry."""
    cls = RUNTIME_PROVIDER_REGISTRY.get(runtime_type)
    if not cls:
        known = ", ".join(RUNTIME_PROVIDER_REGISTRY.keys()) or "None registered"
        raise ValueError(
            f"Runtime type '{runtime_type}' not supported. Supported: {known}"
        )
    return cls(config=config)
```

### 3. SnowflakeRuntimeProvider

```python
# backend/app/services/runtimes/providers/snowflake.py
@register_runtime_provider("snowflake")
class SnowflakeRuntimeProvider(RuntimeProviderBase):
    """Snowflake implementation using Python SDK + Snowpark."""

    def __init__(self, config: dict):
        self.config = config
        self._session = None

    def create_session(self, config: dict) -> Any:
        """Create Snowpark session from config."""
        from snowflake.snowpark import Session as SnowparkSession
        builder = SnowparkSession.builder.configs({
            "account": config["account"],
            "user": config["user"],
            "password": config.get("password"),  # or key-pair/oauth
            "warehouse": config.get("warehouse"),
            "database": config.get("database"),
            "schema": config.get("schema"),
            "role": config.get("role"),
        })
        self._session = builder.create()
        return self._session

    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        """Execute SQL via Snowpark, return query_ids per statement."""
        ...

    def classify_error(self, error: Exception) -> str:
        """Map Snowflake error codes to transient/permanent/timeout."""
        ...
    # ... all other methods implemented
```

### 4. CodeMergerService

```python
# backend/app/services/pipelines/code_merger.py
class CodeMergerService:
    """Assembles pipeline component codes in topological order."""

    def __init__(self, delimiter: str = "\n;\n"):
        self.delimiter = delimiter

    def merge(
        self, db: Session, pipeline_id: UUID, workspace_id: UUID
    ) -> str:
        """
        1. Fetch pipeline draft (nodes + connections)
        2. Build adjacency graph from connections
        3. Topological sort (detect cycles)
        4. Fetch component codes for each node
        5. Concatenate in order with delimiter
        """
        ...

    def _topological_sort(
        self, nodes: list[str], edges: list[tuple[str, str]]
    ) -> list[str]:
        """Kahn's algorithm. Raises ValidationError on cycle."""
        ...
```

### 5. SessionPoolManager

```python
# backend/app/services/runtimes/session_pool.py
class SessionPoolManager:
    """Workspace-scoped session pool with health checks."""

    def __init__(self):
        self._pools: dict[UUID, dict[str, Any]] = {}  # workspace_id -> {runtime_id: session}

    def get_session(
        self, workspace_id: UUID, runtime_id: UUID, provider: RuntimeProviderBase, config: dict
    ) -> Any:
        """Get or create a session for the workspace+runtime combination."""
        ...

    def release_session(self, workspace_id: UUID, runtime_id: UUID) -> None:
        """Mark session for reuse (no-op for pool, session stays open)."""
        ...

    def invalidate_session(self, workspace_id: UUID, runtime_id: UUID) -> None:
        """Close and remove a session (on unrecoverable error)."""
        ...

    def health_check(self, workspace_id: UUID, runtime_id: UUID) -> bool:
        """Validate session liveness. Recreate if dead."""
        ...
```

### 6. ExecutionOrchestrator

```python
# backend/app/services/pipelines/execution_orchestrator.py
class ExecutionOrchestrator:
    """Coordinates the full pipeline execution lifecycle."""

    def __init__(
        self,
        code_merger: CodeMergerService,
        session_pool: SessionPoolManager,
        concurrency_controller: ConcurrencyController,
    ):
        ...

    async def execute(
        self, db: Session, pipeline_id: UUID, workspace_id: UUID,
        actor_id: UUID, options: ExecutionOptions
    ) -> TransferRun:
        """
        Full execution flow:
        1. Concurrency check
        2. Create TransferRun record
        3. Resolve system runtime
        4. Code merge (or validate for dry_run)
        5. Get/create session
        6. Execute query (or skip for dry_run)
        7. Collect metrics
        8. Update TransferRun
        """
        ...

    async def cancel(self, db: Session, run_id: UUID, workspace_id: UUID) -> TransferRun:
        ...

    async def retry(self, db: Session, run_id: UUID, workspace_id: UUID, actor_id: UUID) -> TransferRun:
        ...
```

### 7. ConcurrencyController

```python
# backend/app/services/pipelines/concurrency.py
class ConcurrencyController:
    """Prevents resource conflicts from concurrent executions."""

    def __init__(self, max_concurrent_per_workspace: int = 5, stale_threshold_ms: int = 3_600_000):
        ...

    def check_can_execute(
        self, db: Session, pipeline_id: UUID, workspace_id: UUID, force: bool = False
    ) -> None:
        """
        Raises HTTPException(409) if pipeline already running.
        Raises HTTPException(429) if workspace limit reached.
        Detects and cleans up zombie runs.
        """
        ...
```

### 8. CredentialEncryptor

```python
# backend/app/services/runtimes/credential_encryptor.py
from cryptography.fernet import Fernet

class CredentialEncryptor:
    """Encrypts/decrypts sensitive fields in runtime configs."""

    SENSITIVE_FIELDS = {"password", "private_key", "token", "secret", "passphrase"}

    def __init__(self, encryption_key: str):
        self._fernet = Fernet(encryption_key.encode())

    def encrypt_config(self, config: dict) -> dict:
        """Encrypt sensitive fields in-place."""
        ...

    def decrypt_config(self, config: dict) -> dict:
        """Decrypt sensitive fields for runtime use."""
        ...

    def mask_config(self, config: dict) -> dict:
        """Mask sensitive fields for API responses (show last 4 chars)."""
        ...
```

### 9. ErrorClassifier

```python
# backend/app/services/runtimes/error_classifier.py
class ErrorClassifier:
    """Maps runtime exceptions to error categories."""

    TRANSIENT_CODES = {"000625", "000606", "002043"}  # warehouse suspended, etc.
    PERMANENT_CODES = {"002003", "001003", "002014"}  # syntax, permission, not found
    TIMEOUT_CODES = {"000604"}  # query timeout

    def classify(self, error: Exception) -> str:
        """Returns 'transient', 'permanent', or 'timeout'. Defaults to 'transient'."""
        ...
```

## Data Models

### New Table: `pipeline_components`

```python
# backend/app/models/pipeline_components.py
class PipelineComponent(Base, BaseModel):
    """Stores executable code for each pipeline node."""

    __tablename__ = "pipeline_components"

    pipeline_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pipelines.id", ondelete="CASCADE"), nullable=False
    )
    node_id: Mapped[str] = mapped_column(Text, nullable=False)
    code: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(Text, nullable=False, default="sql")
    config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    node_timeout_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    __table_args__ = (
        UniqueConstraint("workspace_id", "pipeline_id", "node_id", name="uq_pipeline_components_node"),
        Index("idx_pipeline_components_pipeline", "pipeline_id",
              postgresql_where=text("deleted_at IS NULL")),
    )
```

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID v7 | PK |
| workspace_id | UUID | FK → workspaces, NOT NULL |
| pipeline_id | UUID | FK → pipelines, NOT NULL |
| node_id | TEXT | NOT NULL |
| code | TEXT | nullable |
| language | TEXT | NOT NULL, default 'sql' |
| config | JSONB | NOT NULL, default '{}' |
| node_timeout_ms | INTEGER | nullable |
| created_at | TIMESTAMPTZ | auto |
| updated_at | TIMESTAMPTZ | auto |
| created_by | UUID | FK → users |
| updated_by | UUID | FK → users |
| deleted_at | TIMESTAMPTZ | nullable (soft delete) |

**Unique constraint**: `(workspace_id, pipeline_id, node_id)` for non-deleted records.

### New Table: `system_runtimes`

```python
# backend/app/models/system_runtimes.py
class SystemRuntime(Base, BaseModel):
    """Registered runtime provider configuration."""

    __tablename__ = "system_runtimes"

    name: Mapped[str] = mapped_column(Text, nullable=False)
    runtime_type: Mapped[str] = mapped_column(Text, nullable=False)
    config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    status: Mapped[str] = mapped_column(Text, nullable=False, default="active")

    __table_args__ = (
        CheckConstraint(
            "runtime_type IN ('snowflake', 'databricks', 'dataagentx')",
            name="ck_system_runtimes_type"
        ),
        CheckConstraint(
            "status IN ('active', 'inactive', 'error')",
            name="ck_system_runtimes_status"
        ),
        UniqueConstraint("workspace_id", "name", name="uq_system_runtimes_name"),
        Index("idx_system_runtimes_workspace", "workspace_id",
              postgresql_where=text("deleted_at IS NULL")),
    )
```

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID v7 | PK |
| workspace_id | UUID | FK → workspaces, NOT NULL |
| name | TEXT | NOT NULL |
| runtime_type | TEXT | NOT NULL, CHECK IN ('snowflake', 'databricks', 'dataagentx') |
| config | JSONB | NOT NULL, encrypted sensitive fields |
| status | TEXT | NOT NULL, CHECK IN ('active', 'inactive', 'error') |
| created_at | TIMESTAMPTZ | auto |
| updated_at | TIMESTAMPTZ | auto |
| created_by | UUID | FK → users |
| updated_by | UUID | FK → users |
| deleted_at | TIMESTAMPTZ | nullable (soft delete) |

**Unique constraint**: `(workspace_id, name)` for non-deleted records.

### Existing Table Modifications: `transfer_runs`

No schema changes needed. The existing `metrics` JSONB and `tasks` JSONB columns accommodate:
- `metrics.query_ids`: `{node_id: query_id}` mapping
- `metrics.execution_metrics`: Per-node and aggregate metrics
- `tasks[]`: Log entries with `{name, status, started_at, completed_at, error}`

### Config JSONB Structure (system_runtimes.config)

```json
{
  "auth_method": "password | key_pair | oauth",
  "account": "org-account",
  "user": "service_user",
  "password": "<encrypted>",
  "private_key": "<encrypted>",
  "passphrase": "<encrypted>",
  "token": "<encrypted>",
  "warehouse": "COMPUTE_WH",
  "database": "ANALYTICS",
  "schema": "PUBLIC",
  "role": "SYSADMIN"
}
```

### API Endpoints Summary

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/pipelines/{id}/execute` | Execute pipeline (supports `dry_run`) |
| GET | `/api/v1/pipelines/{id}/components` | List pipeline components |
| GET | `/api/v1/pipelines/{id}/components/{node_id}` | Get single component |
| PATCH | `/api/v1/pipelines/{id}/components/{node_id}` | Upsert component code |
| GET | `/api/v1/pipelines/{id}/runs` | Execution history with filters |
| GET | `/api/v1/pipelines/{id}/runs/{run_id}/preview` | Final output preview |
| GET | `/api/v1/pipelines/{id}/runs/{run_id}/nodes/{node_id}/preview` | Node preview |
| GET | `/api/v1/pipelines/{id}/runs/{run_id}/metrics` | Execution metrics |
| GET | `/api/v1/pipelines/{id}/runs/{run_id}/logs/stream` | SSE live logs |
| GET | `/api/v1/pipelines/{id}/runs/{run_id}/logs` | Persisted logs |
| POST | `/api/v1/pipelines/{id}/runs/{run_id}/cancel` | Cancel execution |
| POST | `/api/v1/pipelines/{id}/runs/{run_id}/retry` | Retry failed nodes |
| GET | `/api/v1/system-runtimes` | List system runtimes |
| POST | `/api/v1/system-runtimes` | Create system runtime |
| PUT | `/api/v1/system-runtimes/{id}` | Update system runtime |
| DELETE | `/api/v1/system-runtimes/{id}` | Soft-delete system runtime |
| GET | `/api/v1/system-runtimes/{id}/schema` | Schema discovery |
| POST | `/api/v1/system-runtimes/{id}/ddl` | Execute DDL operation |
| POST | `/api/v1/system-runtimes/{id}/test-connection` | Test connection |



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Partial update preserves unpatched fields

*For any* existing pipeline component record and *for any* subset of updatable fields provided in a PATCH request, all fields NOT included in the request body SHALL remain unchanged after the update.

**Validates: Requirements 2.2**

### Property 2: Pipeline component uniqueness

*For any* workspace, pipeline, and node_id combination, attempting to create a second non-deleted component record with the same (workspace_id, pipeline_id, node_id) SHALL be rejected.

**Validates: Requirements 2.4**

### Property 3: Runtime factory correctness

*For any* string `runtime_type`, if it is in the set of registered runtime types then `get_runtime_provider(runtime_type, config)` SHALL return an instance of the corresponding provider class; if it is NOT in the registered set, the factory SHALL raise a `ValueError` whose message contains all supported runtime type names.

**Validates: Requirements 3.5, 3.6**

### Property 4: Error classification completeness

*For any* exception passed to `classify_error`, the return value SHALL always be one of exactly three strings: `transient`, `permanent`, or `timeout`. Furthermore, *for any* Snowflake error code in the known transient set the result SHALL be `transient`, *for any* code in the known permanent set the result SHALL be `permanent`, *for any* code in the timeout set the result SHALL be `timeout`, and *for any* unrecognized error code the result SHALL default to `transient`.

**Validates: Requirements 3.18, 17.8, 17.10**

### Property 5: System runtime constraint validation

*For any* string value not in `{snowflake, databricks, dataagentx}` used as `runtime_type`, or *for any* string value not in `{active, inactive, error}` used as `status`, the system SHALL reject the record creation or update.

**Validates: Requirements 4.3, 4.4**

### Property 6: System runtime name uniqueness

*For any* workspace and runtime name combination, attempting to create a second non-deleted system runtime record with the same (workspace_id, name) SHALL be rejected.

**Validates: Requirements 4.2**

### Property 7: Topological sort correctness

*For any* valid DAG (directed acyclic graph) of pipeline nodes and connections, the topological sort SHALL produce an ordering where for every connection (source → target), the source node appears before the target node in the output. *For any* graph containing at least one cycle, the topological sort SHALL raise a validation error identifying nodes involved in the cycle.

**Validates: Requirements 5.2, 5.3**

### Property 8: Code merger completeness and ordering

*For any* pipeline with N nodes that all have associated component code records, the merged query SHALL contain exactly N code segments concatenated with the configured delimiter in topological order. *For any* pipeline where at least one node referenced in the draft has no component code record, the merger SHALL raise a validation error identifying the node missing code.

**Validates: Requirements 5.4, 5.5**

### Property 9: String value truncation

*For any* string value in a preview result set, if the string length exceeds 1000 characters then the output SHALL be exactly the first 1000 characters followed by an ellipsis indicator (`…`). If the string length is 1000 characters or fewer, the output SHALL be the original string unchanged.

**Validates: Requirements 7.6**

### Property 10: Schema discovery parameter validation

*For any* schema discovery request where the `level` parameter requires additional parameters (e.g., `schemas` requires `database`, `tables` requires `database` and `schema`, `table_details` requires all three), if any required parameter is missing the system SHALL return a 400 response identifying the missing parameter.

**Validates: Requirements 11.7**

### Property 11: DDL definition validation

*For any* DDL request, if the `definition` dictionary is missing required fields for the given operation and target combination (e.g., `create table` missing `columns`, `alter table` missing `alterations`, `drop` missing the target object name), the system SHALL return a 400 response with validation errors before attempting execution.

**Validates: Requirements 12.8**

### Property 12: Credential encryption round-trip

*For any* system runtime config dictionary containing sensitive fields (password, private_key, token, secret, passphrase), encrypting the config and then decrypting it SHALL produce a dictionary with values identical to the original for all fields.

**Validates: Requirements 14.1**

### Property 13: Credential masking

*For any* system runtime config dictionary containing sensitive fields, masking SHALL replace each sensitive field value with `****` if the original value has 4 or fewer characters, or with the last 4 characters prefixed by asterisks if longer. Non-sensitive fields SHALL remain unchanged.

**Validates: Requirements 14.4**

### Property 14: Concurrency control per-pipeline

*For any* pipeline that has an existing TransferRun with `status=running` and `started_at` within the stale threshold, a new execution request without `force=true` SHALL be rejected with 409. The same request with `force=true` SHALL be allowed to proceed.

**Validates: Requirements 16.1, 16.2, 16.3**

### Property 15: Workspace execution limit enforcement

*For any* workspace where the number of TransferRun records with `status=running` equals or exceeds the configured maximum concurrent executions, a new execution request SHALL be rejected with 429 regardless of which pipeline is targeted.

**Validates: Requirements 16.4, 16.5**

### Property 16: Zombie run detection

*For any* TransferRun with `status=running` whose `started_at` timestamp is older than the configured stale threshold, the concurrency controller SHALL treat it as a zombie, update its status to `failed` with an appropriate error message, and allow new executions for that pipeline.

**Validates: Requirements 16.6, 16.7**

### Property 17: Error category determines retry behavior

*For any* runtime error classified as `transient`, the system SHALL retry the operation up to the configured `retry_count`. *For any* error classified as `permanent`, the system SHALL immediately mark the node as failed with zero retries. *For any* error classified as `timeout`, the system SHALL mark the node as `timed_out` with zero retries.

**Validates: Requirements 17.4, 17.5, 17.6**

## Error Handling

### Error Classification Strategy

| Category | Examples | Behavior |
|----------|----------|----------|
| `transient` | Network timeout, warehouse suspended (000625), resource contention (002043) | Auto-retry up to `retry_count` with exponential backoff |
| `permanent` | SQL syntax error (002003), permission denied (001003), object not found (002014) | Immediate failure, surface to user |
| `timeout` | Node timeout exceeded, pipeline timeout exceeded (000604) | Mark as `timed_out`, cancel query, surface to user |

### Error Response Format

All error responses follow the existing envelope middleware pattern:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "PIPELINE_EXECUTION_FAILED",
    "message": "Node 'transform_orders' failed: SQL compilation error",
    "details": {
      "node_id": "transform_orders",
      "query_id": "01b2c3d4-...",
      "error_category": "permanent",
      "snowflake_error_code": "002003"
    }
  }
}
```

### HTTP Status Code Mapping

| Scenario | Status Code |
|----------|-------------|
| Pipeline already running | 409 Conflict |
| Workspace execution limit reached | 429 Too Many Requests |
| Missing required parameter | 400 Bad Request |
| Invalid DDL definition | 400 Bad Request |
| Node has no execution data | 404 Not Found |
| Query cannot be cancelled (already done) | 409 Conflict |
| Runtime connection failure | 502 Bad Gateway |
| Encryption key not configured | 500 Internal Server Error (startup failure) |

### Session Error Recovery

1. On `transient` error during execution: retry with same session
2. On session-level error (connection lost): invalidate session in pool, create new session, retry
3. On `permanent` error: fail immediately, session remains valid for other queries
4. On unrecoverable session error: close session, remove from pool, next execution creates fresh session

## Testing Strategy

### Unit Tests

Focus on pure logic components with example-based tests:
- Code merger: specific pipeline graphs with known topological orders
- Credential encryptor: specific encrypt/decrypt/mask scenarios
- Concurrency controller: specific state combinations
- Error classifier: specific Snowflake error codes
- DDL validator: specific valid/invalid definitions
- String truncation: boundary cases (999, 1000, 1001 chars)

### Property-Based Tests

Using `hypothesis` (Python PBT library) with minimum 100 iterations per property:

| Property | Test Target | Generator Strategy |
|----------|-------------|-------------------|
| P1: Partial update | Component PATCH logic | Random component state + random field subsets |
| P3: Factory correctness | `get_runtime_provider` | Random strings (valid + invalid types) |
| P4: Error classification | `classify_error` | Random exception types with random error codes |
| P7: Topological sort | `_topological_sort` | Random DAGs + random cyclic graphs |
| P8: Code merger | `CodeMergerService.merge` | Random pipeline graphs with random code strings |
| P9: String truncation | Truncation utility | Random strings of length 0-5000 |
| P12: Encryption round-trip | `CredentialEncryptor` | Random config dicts with random sensitive values |
| P13: Credential masking | `CredentialEncryptor.mask_config` | Random config dicts with varying value lengths |
| P14: Concurrency control | `ConcurrencyController` | Random pipeline states with/without active runs |
| P15: Workspace limit | `ConcurrencyController` | Random workspace states at various run counts |
| P16: Zombie detection | `ConcurrencyController` | Random TransferRuns with various timestamps |
| P17: Retry behavior | Orchestrator retry logic | Random error categories + retry_count values |

Each property test tagged with: `# Feature: pipeline-execution-engine, Property {N}: {title}`

### Integration Tests

- Snowflake runtime provider (requires Snowflake credentials):
  - Session creation/closure
  - Query execution and result retrieval
  - Schema discovery at all levels
  - DDL execution
  - Query cancellation
  - Metrics retrieval
- SSE streaming (with mocked runtime):
  - Event format validation
  - Stream completion on execution finish
  - Client disconnect handling
- Full orchestration flow (with mocked runtime):
  - Dry-run validation
  - Full execution end-to-end
  - Cancel mid-execution
  - Retry failed nodes

### Test Configuration

```python
# conftest.py additions
from hypothesis import settings as hypothesis_settings

hypothesis_settings.register_profile("ci", max_examples=200)
hypothesis_settings.register_profile("dev", max_examples=100)
hypothesis_settings.load_profile("dev")
```
