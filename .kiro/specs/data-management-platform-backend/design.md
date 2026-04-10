# Design Document: Data Management Platform Backend (DataAgentX)

## Overview

The Data Management Platform Backend is the server-side system powering DataAgentX — a comprehensive data management platform that unifies data ingestion, transformation, modeling, pipeline orchestration, AI agent management, reporting, governance, and operations monitoring into a single cohesive backend. The platform enables users to connect diverse data sources, build and schedule ETL pipelines, define data models with lineage tracking, deploy AI agents and models, generate reports, enforce data quality rules, and monitor operational health.

The backend follows a service-oriented architecture with Django as the API Gateway handling orchestration, validation, and job submission. All infrastructure dependencies are abstracted behind a Manager/Provider pattern, making every component fully configurable and swappable via configuration. Each infrastructure concern (storage, config/state, database, workflow orchestration, authentication, observability, compute) is accessed through a Manager class that delegates to a pluggable Provider implementation selected at runtime.

The system ships with default provider implementations but supports swapping any of them without code changes:
- **StorageManager** → MinIOStorageProvider, AWSStorageProvider (S3), AzureStorageProvider (Blob), GCSStorageProvider, LocalStorageProvider
- **ConfigManager** → EtcdConfigProvider, ConsulConfigProvider, RedisConfigProvider, AWSParameterStoreProvider, AzureAppConfigProvider
- **DatabaseManager** → PostgreSQL, MySQL, SQLite (dev) via Django ORM backend configuration
- **WorkflowManager** → TemporalWorkflowProvider, CeleryWorkflowProvider
- **AuthManager** → KeycloakAuthProvider, Auth0Provider, CognitoProvider, FirebaseAuthProvider
- **ObservabilityManager** → MetricsProvider (Prometheus/Datadog/CloudWatch), LogProvider (Loki/CloudWatch/ELK), TraceProvider (Tempo/Jaeger/X-Ray)
- **ComputeManager** → DODropletProvider, AWSECSProvider, KubernetesProvider, LocalDockerProvider

The system is designed for multi-tenancy with workspace isolation, supporting the full lifecycle: job submission → validation → auth → metadata persistence → workflow orchestration → compute execution → storage I/O → observability collection → completion → cleanup → status reporting.

## Architecture

### High-Level System Architecture

```mermaid
graph TD
    Client[Client / Frontend] -->|REST| APIGW[Django API Gateway]

    APIGW -->|AuthManager| AM[Auth Provider]
    APIGW -->|DatabaseManager| DB[(Database Provider)]
    APIGW -->|WorkflowManager| WF[Workflow Provider]
    APIGW -->|ConfigManager| CFG[Config Provider]

    WF -->|ComputeManager| JR[Compute Provider]

    JR -->|StorageManager| ST[(Storage Provider)]
    JR -->|ConfigManager| CFG
    JR -->|DatabaseManager| DB

    JR -->|ObservabilityManager| OBS[Observability Providers]
    APIGW -->|ObservabilityManager| OBS

    WF -->|On Complete| CE[Cleanup Engine]
    CE -->|StorageManager| ST
    CE -->|ComputeManager| JR
    CE -->|DatabaseManager| DB

    OBS --> DASH[Dashboard / Alerting]

    subgraph Provider Registry
        PR[ProviderRegistry]
        PR -->|resolves| AM
        PR -->|resolves| DB
        PR -->|resolves| WF
        PR -->|resolves| CFG
        PR -->|resolves| ST
        PR -->|resolves| OBS
        PR -->|resolves| JR
    end
```

### Manager/Provider Architecture

```mermaid
graph TD
    subgraph Manager Layer
        SM[StorageManager]
        CM[ConfigManager]
        WM[WorkflowManager]
        AUM[AuthManager]
        OM[ObservabilityManager]
        COM[ComputeManager]
    end

    subgraph Provider Registry
        PR[ProviderRegistry]
    end

    subgraph Storage Providers
        MINIO[MinIOStorageProvider]
        S3[AWSStorageProvider]
        AZURE_BLOB[AzureStorageProvider]
        GCS[GCSStorageProvider]
        LOCAL_FS[LocalStorageProvider]
    end

    subgraph Config Providers
        ETCD[EtcdConfigProvider]
        CONSUL[ConsulConfigProvider]
        REDIS_CFG[RedisConfigProvider]
        AWS_PS[AWSParameterStoreProvider]
        AZURE_AC[AzureAppConfigProvider]
    end

    subgraph Workflow Providers
        TEMPORAL[TemporalWorkflowProvider]
        CELERY[CeleryWorkflowProvider]
    end

    subgraph Auth Providers
        KC[KeycloakAuthProvider]
        AUTH0[Auth0Provider]
        COGNITO[CognitoProvider]
        FIREBASE[FirebaseAuthProvider]
    end

    subgraph Observability Providers
        PROM[PrometheusMetricsProvider]
        DD[DatadogMetricsProvider]
        CW_M[CloudWatchMetricsProvider]
        LOKI[LokiLogProvider]
        CW_L[CloudWatchLogProvider]
        ELK[ELKLogProvider]
        TEMPO_T[TempoTraceProvider]
        JAEGER[JaegerTraceProvider]
        XRAY[XRayTraceProvider]
    end

    subgraph Compute Providers
        DO[DODropletProvider]
        ECS[AWSECSProvider]
        K8S[KubernetesProvider]
        DOCKER[LocalDockerProvider]
    end

    PR --> SM
    PR --> CM
    PR --> WM
    PR --> AUM
    PR --> OM
    PR --> COM

    SM --> MINIO
    SM --> S3
    SM --> AZURE_BLOB
    SM --> GCS
    SM --> LOCAL_FS

    CM --> ETCD
    CM --> CONSUL
    CM --> REDIS_CFG
    CM --> AWS_PS
    CM --> AZURE_AC

    WM --> TEMPORAL
    WM --> CELERY

    AUM --> KC
    AUM --> AUTH0
    AUM --> COGNITO
    AUM --> FIREBASE

    OM --> PROM
    OM --> DD
    OM --> CW_M
    OM --> LOKI
    OM --> CW_L
    OM --> ELK
    OM --> TEMPO_T
    OM --> JAEGER
    OM --> XRAY

    COM --> DO
    COM --> ECS
    COM --> K8S
    COM --> DOCKER
```


### Domain Module Architecture

```mermaid
graph TD
    subgraph API Layer
        AUTH[Auth Module]
        DATA[Data Module]
        MODELS[Models Module]
        PIPES[Pipelines Module]
        AGENTS[Agents Module]
        AIMOD[AI Models Module]
        REPORTS[Reports Module]
        RULES[Rules Module]
        OPS[Operations Module]
        ADMIN[Admin Module]
    end

    subgraph Core Services
        JOBSVC[Job Service]
        WORKSVC[Workflow Service]
        STORSVC[Storage Service]
        CONFSVC[Config Service]
        AUTHSVC[Auth Service]
        AUDITSVC[Audit Service]
    end

    subgraph Manager Layer
        SM[StorageManager]
        CM[ConfigManager]
        WM[WorkflowManager]
        AUM[AuthManager]
        OM[ObservabilityManager]
        COM[ComputeManager]
    end

    DATA --> JOBSVC
    PIPES --> WORKSVC
    MODELS --> JOBSVC
    AGENTS --> JOBSVC
    AIMOD --> JOBSVC
    REPORTS --> JOBSVC

    JOBSVC --> WM
    WORKSVC --> WM
    STORSVC --> SM
    CONFSVC --> CM
    AUTHSVC --> AUM
    AUDITSVC --> SM
```

## Sequence Diagrams

### Job Submission Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant D as Django API Gateway
    participant AM as AuthManager
    participant DB as DatabaseManager
    participant WM as WorkflowManager
    participant COM as ComputeManager
    participant SM as StorageManager
    participant CE as Cleanup Engine
    participant OM as ObservabilityManager

    C->>D: POST /api/v1/jobs/ (job config)
    D->>AM: validate_token + check_permission
    AM-->>D: Auth OK + permissions
    D->>D: Validate job config
    D->>DB: INSERT job record (status=PENDING)
    DB-->>D: job_id
    D->>WM: start_workflow(job_id, config)
    WM-->>D: workflow_run_id
    D->>DB: UPDATE job (workflow_run_id, status=QUEUED)
    D-->>C: 202 Accepted {job_id, status: QUEUED}

    WM->>COM: dispatch_activity: execute_job
    COM->>DB: UPDATE job (status=RUNNING)
    COM->>SM: read source data
    COM->>COM: Transform data
    COM->>SM: write processed data
    COM->>DB: UPDATE job (status=COMPLETED, metrics)
    COM-->>WM: Activity complete

    WM->>CE: dispatch_activity: cleanup
    CE->>SM: delete temp files
    CE->>COM: release_resources
    CE->>DB: UPDATE job (cleanup_status=DONE)
    CE-->>WM: Cleanup complete

    D->>OM: emit metrics/logs/traces
    COM->>OM: emit metrics/logs/traces
```

### Data Source Connection Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant D as Django API Gateway
    participant AM as AuthManager
    participant DB as DatabaseManager
    participant CFG as ConfigManager
    participant WM as WorkflowManager

    C->>D: POST /api/v1/data/sources/ (connection config)
    D->>AM: validate_token
    AM-->>D: Auth OK
    D->>D: Validate connection config
    D->>DB: INSERT data_source record
    D->>CFG: store_secret(encrypted credentials)
    D->>WM: start connection_test workflow
    WM-->>D: test_run_id
    D-->>C: 201 Created {source_id, test_status: TESTING}

    WM->>WM: Execute connection test activity
    WM->>DB: UPDATE data_source (connection_status)
    WM-->>C: Webhook: connection test result
```

### Pipeline Execution Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant D as Django API Gateway
    participant DB as DatabaseManager
    participant WM as WorkflowManager
    participant COM as ComputeManager
    participant SM as StorageManager

    C->>D: POST /api/v1/pipelines/{id}/run
    D->>DB: Load pipeline definition + steps
    D->>D: Resolve step dependencies (DAG)
    D->>DB: INSERT pipeline_run record
    D->>WM: start pipeline_workflow (steps DAG)
    D-->>C: 202 Accepted {run_id}

    loop For each step in topological order
        WM->>COM: dispatch step activity
        COM->>SM: read input data
        COM->>COM: Execute transformation
        COM->>SM: write output data
        COM->>DB: UPDATE step_run (status, metrics)
        COM-->>WM: Step complete
    end

    WM->>DB: UPDATE pipeline_run (status=COMPLETED)
```

## Components and Interfaces

### Component 1: Provider Registry & Base Provider

**Purpose**: Central registry for resolving provider implementations at runtime. All providers implement a common base interface. Providers are registered by type and selected via configuration.

**Interface**:
```python
# core/providers/base.py
from abc import ABC, abstractmethod
from typing import Any, TypeVar, Type

T = TypeVar("T", bound="BaseProvider")

class BaseProvider(ABC):
    """Abstract base for all infrastructure providers."""

    @abstractmethod
    def initialize(self, config: dict[str, Any]) -> None:
        """Initialize the provider with configuration."""
        ...

    @abstractmethod
    def health_check(self) -> bool:
        """Check if the provider is healthy and reachable."""
        ...

    @abstractmethod
    def shutdown(self) -> None:
        """Gracefully shut down the provider."""
        ...


class ProviderRegistry:
    """
    Singleton registry that maps provider types to implementations.
    Providers are registered at startup and resolved by managers at runtime.
    """
    _providers: dict[str, dict[str, Type[BaseProvider]]] = {}
    _instances: dict[str, BaseProvider] = {}

    @classmethod
    def register(cls, provider_type: str, name: str, provider_class: Type[BaseProvider]) -> None:
        """Register a provider class under a type and name.
        
        Example: register("storage", "minio", MinIOStorageProvider)
        """
        ...

    @classmethod
    def resolve(cls, provider_type: str, config: dict[str, Any]) -> BaseProvider:
        """Resolve and instantiate the configured provider for a given type.
        
        Reads 'provider' key from config to determine which implementation to use.
        Caches instances for reuse.
        """
        ...

    @classmethod
    def get_available(cls, provider_type: str) -> list[str]:
        """List all registered provider names for a type."""
        ...

    @classmethod
    def reset(cls) -> None:
        """Reset registry (for testing)."""
        ...
```

**Responsibilities**:
- Maintain a mapping of provider_type → {name → class}
- Instantiate and cache provider instances
- Validate that requested providers are registered
- Support dynamic provider loading via entry points or explicit registration


### Component 2: StorageManager & StorageProvider

**Purpose**: Manages object storage operations for raw data, processed data, intermediate ETL outputs, and artifacts. Delegates to a pluggable StorageProvider.

**Interface**:
```python
# core/storage/provider.py
from abc import abstractmethod
from io import IOBase
from dataclasses import dataclass
from core.providers.base import BaseProvider

@dataclass
class StorageObject:
    bucket: str
    key: str
    size: int
    content_type: str
    metadata: dict[str, str]

class StorageProvider(BaseProvider):
    """Abstract interface for object storage backends."""

    @abstractmethod
    def upload(self, bucket: str, key: str, data: IOBase,
               content_type: str = "application/octet-stream",
               metadata: dict | None = None) -> StorageObject:
        ...

    @abstractmethod
    def download(self, bucket: str, key: str) -> IOBase:
        ...

    @abstractmethod
    def delete(self, bucket: str, key: str) -> None:
        ...

    @abstractmethod
    def list_objects(self, bucket: str, prefix: str) -> list[StorageObject]:
        ...

    @abstractmethod
    def generate_presigned_url(self, bucket: str, key: str,
                                expires_seconds: int = 3600) -> str:
        ...

    @abstractmethod
    def delete_prefix(self, bucket: str, prefix: str) -> int:
        """Delete all objects under prefix. Returns count deleted."""
        ...

    @abstractmethod
    def ensure_bucket(self, bucket: str) -> None:
        """Create bucket if it does not exist."""
        ...


# core/storage/manager.py
class StorageManager:
    """Facade that delegates to the active StorageProvider."""

    def __init__(self, provider: StorageProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "StorageManager":
        """Factory: resolve provider from config and return manager."""
        provider = ProviderRegistry.resolve("storage", config)
        return cls(provider)

    def upload(self, bucket: str, key: str, data: IOBase, **kwargs) -> StorageObject:
        return self._provider.upload(bucket, key, data, **kwargs)

    def download(self, bucket: str, key: str) -> IOBase:
        return self._provider.download(bucket, key)

    def delete(self, bucket: str, key: str) -> None:
        self._provider.delete(bucket, key)

    def list_objects(self, bucket: str, prefix: str) -> list[StorageObject]:
        return self._provider.list_objects(bucket, prefix)

    def generate_presigned_url(self, bucket: str, key: str,
                                expires_seconds: int = 3600) -> str:
        return self._provider.generate_presigned_url(bucket, key, expires_seconds)

    def delete_prefix(self, bucket: str, prefix: str) -> int:
        return self._provider.delete_prefix(bucket, prefix)

    def ensure_bucket(self, bucket: str) -> None:
        self._provider.ensure_bucket(bucket)

    def health_check(self) -> bool:
        return self._provider.health_check()
```

**Provider Implementations**:
- `MinIOStorageProvider` — Self-hosted S3-compatible storage (default)
- `AWSStorageProvider` — Amazon S3
- `AzureStorageProvider` — Azure Blob Storage
- `GCSStorageProvider` — Google Cloud Storage
- `LocalStorageProvider` — Local filesystem (development/testing)

**Responsibilities**:
- Delegate all storage operations to the active provider
- Bucket lifecycle management
- Presigned URL generation for direct client uploads
- Temp file cleanup support for Cleanup Engine

### Component 3: ConfigManager & ConfigProvider

**Purpose**: Manages distributed configuration, feature flags, secrets, and distributed locks. Delegates to a pluggable ConfigProvider.

**Interface**:
```python
# core/config/provider.py
from abc import abstractmethod
from contextlib import contextmanager
from typing import Any, Callable, Generator
from core.providers.base import BaseProvider

class ConfigProvider(BaseProvider):
    """Abstract interface for config/state store backends."""

    @abstractmethod
    def get(self, key: str) -> Any:
        ...

    @abstractmethod
    def set(self, key: str, value: Any, ttl: int | None = None) -> None:
        ...

    @abstractmethod
    def delete(self, key: str) -> None:
        ...

    @abstractmethod
    def watch(self, key_prefix: str, callback: Callable) -> None:
        """Watch for config changes under prefix."""
        ...

    @abstractmethod
    @contextmanager
    def distributed_lock(self, lock_name: str, ttl: int = 30) -> Generator[bool, None, None]:
        """Acquire distributed lock."""
        ...

    @abstractmethod
    def store_secret(self, key: str, encrypted_value: str) -> None:
        """Store encrypted credential/secret."""
        ...

    @abstractmethod
    def get_secret(self, key: str) -> str:
        """Retrieve and decrypt stored secret."""
        ...


# core/config/manager.py
class ConfigManager:
    """Facade that delegates to the active ConfigProvider."""

    def __init__(self, provider: ConfigProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "ConfigManager":
        provider = ProviderRegistry.resolve("config", config)
        return cls(provider)

    def get(self, key: str) -> Any:
        return self._provider.get(key)

    def set(self, key: str, value: Any, ttl: int | None = None) -> None:
        self._provider.set(key, value, ttl)

    def delete(self, key: str) -> None:
        self._provider.delete(key)

    def watch(self, key_prefix: str, callback: Callable) -> None:
        self._provider.watch(key_prefix, callback)

    @contextmanager
    def distributed_lock(self, lock_name: str, ttl: int = 30) -> Generator[bool, None, None]:
        with self._provider.distributed_lock(lock_name, ttl) as acquired:
            yield acquired

    def store_secret(self, key: str, encrypted_value: str) -> None:
        self._provider.store_secret(key, encrypted_value)

    def get_secret(self, key: str) -> str:
        return self._provider.get_secret(key)

    def health_check(self) -> bool:
        return self._provider.health_check()
```

**Provider Implementations**:
- `EtcdConfigProvider` — etcd v3 (default)
- `ConsulConfigProvider` — HashiCorp Consul
- `RedisConfigProvider` — Redis
- `AWSParameterStoreProvider` — AWS Systems Manager Parameter Store
- `AzureAppConfigProvider` — Azure App Configuration

**Responsibilities**:
- Configuration CRUD
- Distributed locking for concurrent job coordination
- Encrypted credential storage for data source connections
- Config change watching and propagation

### Component 4: WorkflowManager & WorkflowProvider

**Purpose**: Manages workflow orchestration including workflow definitions, activity dispatch, and lifecycle management. Delegates to a pluggable WorkflowProvider.

**Interface**:
```python
# core/workflows/provider.py
from abc import abstractmethod
from dataclasses import dataclass
from typing import Any
from core.providers.base import BaseProvider

@dataclass
class WorkflowConfig:
    workflow_type: str
    workflow_id: str
    task_queue: str
    args: dict[str, Any]
    retry_policy: "RetryPolicy | None" = None
    timeout_seconds: int = 3600

@dataclass
class RetryPolicy:
    max_attempts: int = 3
    initial_interval_seconds: int = 1
    backoff_coefficient: float = 2.0
    max_interval_seconds: int = 300

@dataclass
class WorkflowRun:
    workflow_id: str
    run_id: str
    status: str

class WorkflowProvider(BaseProvider):
    """Abstract interface for workflow orchestration backends."""

    @abstractmethod
    async def start_workflow(self, config: WorkflowConfig) -> WorkflowRun:
        ...

    @abstractmethod
    async def cancel_workflow(self, workflow_id: str) -> None:
        ...

    @abstractmethod
    async def get_workflow_status(self, workflow_id: str) -> WorkflowRun:
        ...

    @abstractmethod
    async def signal_workflow(self, workflow_id: str, signal: str, data: Any) -> None:
        ...

    @abstractmethod
    async def schedule_workflow(self, config: WorkflowConfig, cron: str) -> WorkflowRun:
        """Schedule a recurring workflow via cron expression."""
        ...


# core/workflows/manager.py
class WorkflowManager:
    """Facade that delegates to the active WorkflowProvider."""

    def __init__(self, provider: WorkflowProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "WorkflowManager":
        provider = ProviderRegistry.resolve("workflow", config)
        return cls(provider)

    async def start_workflow(self, config: WorkflowConfig) -> WorkflowRun:
        return await self._provider.start_workflow(config)

    async def cancel_workflow(self, workflow_id: str) -> None:
        await self._provider.cancel_workflow(workflow_id)

    async def get_workflow_status(self, workflow_id: str) -> WorkflowRun:
        return await self._provider.get_workflow_status(workflow_id)

    async def signal_workflow(self, workflow_id: str, signal: str, data: Any) -> None:
        await self._provider.signal_workflow(workflow_id, signal, data)

    async def schedule_workflow(self, config: WorkflowConfig, cron: str) -> WorkflowRun:
        return await self._provider.schedule_workflow(config, cron)

    def health_check(self) -> bool:
        return self._provider.health_check()
```

**Provider Implementations**:
- `TemporalWorkflowProvider` — Temporal.io (default)
- `CeleryWorkflowProvider` — Celery with Redis/RabbitMQ broker

**Responsibilities**:
- Workflow start/cancel/signal operations
- Task queue routing based on job type
- Retry policy configuration
- Scheduled/recurring workflow support


### Component 5: AuthManager & AuthProvider

**Purpose**: Manages authentication, token validation, and RBAC authorization. Delegates to a pluggable AuthProvider.

**Interface**:
```python
# core/auth/provider.py
from abc import abstractmethod
from dataclasses import dataclass
from core.providers.base import BaseProvider

@dataclass
class UserContext:
    user_id: str
    workspace_id: str
    roles: list[str]
    permissions: list[str]

class AuthProvider(BaseProvider):
    """Abstract interface for authentication/authorization backends."""

    @abstractmethod
    def validate_token(self, token: str) -> UserContext:
        """Validate token and extract user context."""
        ...

    @abstractmethod
    def check_permission(self, user_ctx: UserContext, resource: str, action: str) -> bool:
        """Check if user has permission for resource+action."""
        ...

    @abstractmethod
    def get_workspace_roles(self, user_id: str, workspace_id: str) -> list[str]:
        """Fetch roles for user within a specific workspace."""
        ...

    @abstractmethod
    def refresh_token(self, refresh_token: str) -> str:
        """Refresh an expired access token."""
        ...

    @abstractmethod
    def revoke_token(self, token: str) -> None:
        """Revoke a token (logout)."""
        ...


# core/auth/manager.py
class AuthManager:
    """Facade that delegates to the active AuthProvider."""

    def __init__(self, provider: AuthProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "AuthManager":
        provider = ProviderRegistry.resolve("auth", config)
        return cls(provider)

    def validate_token(self, token: str) -> UserContext:
        return self._provider.validate_token(token)

    def check_permission(self, user_ctx: UserContext, resource: str, action: str) -> bool:
        return self._provider.check_permission(user_ctx, resource, action)

    def get_workspace_roles(self, user_id: str, workspace_id: str) -> list[str]:
        return self._provider.get_workspace_roles(user_id, workspace_id)

    def refresh_token(self, refresh_token: str) -> str:
        return self._provider.refresh_token(refresh_token)

    def revoke_token(self, token: str) -> None:
        self._provider.revoke_token(token)

    def health_check(self) -> bool:
        return self._provider.health_check()
```

**Provider Implementations**:
- `KeycloakAuthProvider` — Keycloak (default)
- `Auth0Provider` — Auth0
- `CognitoProvider` — AWS Cognito
- `FirebaseAuthProvider` — Firebase Authentication

**Responsibilities**:
- JWT token validation
- RBAC permission checking (resource + action)
- Workspace-scoped role resolution
- Token refresh and revocation

### Component 6: ObservabilityManager & Observability Providers

**Purpose**: Manages metrics, logging, and tracing. Each concern has its own provider interface, allowing independent selection of backends for metrics, logs, and traces.

**Interface**:
```python
# core/observability/providers.py
from abc import abstractmethod
from typing import Any
from core.providers.base import BaseProvider

class MetricsProvider(BaseProvider):
    """Abstract interface for metrics backends."""

    @abstractmethod
    def increment_counter(self, name: str, value: float = 1,
                          labels: dict[str, str] | None = None) -> None:
        ...

    @abstractmethod
    def set_gauge(self, name: str, value: float,
                  labels: dict[str, str] | None = None) -> None:
        ...

    @abstractmethod
    def observe_histogram(self, name: str, value: float,
                          labels: dict[str, str] | None = None) -> None:
        ...

    @abstractmethod
    def register_metric(self, name: str, metric_type: str,
                        description: str) -> None:
        ...


class LogProvider(BaseProvider):
    """Abstract interface for structured logging backends."""

    @abstractmethod
    def log(self, level: str, message: str, context: dict[str, Any] | None = None) -> None:
        ...

    @abstractmethod
    def log_structured(self, level: str, event: str,
                       data: dict[str, Any]) -> None:
        ...


class TraceProvider(BaseProvider):
    """Abstract interface for distributed tracing backends."""

    @abstractmethod
    def start_span(self, name: str, parent_span: Any | None = None,
                   attributes: dict[str, str] | None = None) -> Any:
        ...

    @abstractmethod
    def end_span(self, span: Any, status: str = "ok") -> None:
        ...

    @abstractmethod
    def inject_context(self, headers: dict) -> dict:
        """Inject trace context into outgoing request headers."""
        ...

    @abstractmethod
    def extract_context(self, headers: dict) -> Any:
        """Extract trace context from incoming request headers."""
        ...


# core/observability/manager.py
class ObservabilityManager:
    """Composite manager that holds metrics, log, and trace providers."""

    def __init__(self, metrics: MetricsProvider, logs: LogProvider, traces: TraceProvider):
        self.metrics = metrics
        self.logs = logs
        self.traces = traces

    @classmethod
    def from_config(cls, config: dict) -> "ObservabilityManager":
        metrics = ProviderRegistry.resolve("metrics", config.get("metrics", {}))
        logs = ProviderRegistry.resolve("logs", config.get("logs", {}))
        traces = ProviderRegistry.resolve("traces", config.get("traces", {}))
        return cls(metrics, logs, traces)

    def health_check(self) -> dict[str, bool]:
        return {
            "metrics": self.metrics.health_check(),
            "logs": self.logs.health_check(),
            "traces": self.traces.health_check(),
        }
```

**Provider Implementations**:
- Metrics: `PrometheusMetricsProvider` (default), `DatadogMetricsProvider`, `CloudWatchMetricsProvider`
- Logs: `LokiLogProvider` (default), `CloudWatchLogProvider`, `ELKLogProvider`
- Traces: `TempoTraceProvider` (default), `JaegerTraceProvider`, `XRayTraceProvider`

**Responsibilities**:
- Metrics collection and export
- Structured logging with context propagation
- Distributed tracing with context injection/extraction
- Independent backend selection per concern

### Component 7: ComputeManager & ComputeProvider

**Purpose**: Manages compute resource provisioning, job dispatch, and resource lifecycle for ETL execution. Delegates to a pluggable ComputeProvider.

**Interface**:
```python
# core/compute/provider.py
from abc import abstractmethod
from dataclasses import dataclass
from uuid import UUID
from core.providers.base import BaseProvider

@dataclass
class ComputeResource:
    resource_id: str
    provider_type: str
    status: str  # provisioning, running, stopped, terminated
    metadata: dict[str, str]

class ComputeProvider(BaseProvider):
    """Abstract interface for compute backends."""

    @abstractmethod
    def provision(self, job_id: UUID, resource_spec: dict) -> ComputeResource:
        """Provision compute resources for a job."""
        ...

    @abstractmethod
    def execute(self, resource: ComputeResource, task: dict) -> dict:
        """Execute a task on provisioned compute."""
        ...

    @abstractmethod
    def get_status(self, resource_id: str) -> ComputeResource:
        """Get current status of a compute resource."""
        ...

    @abstractmethod
    def release(self, resource_id: str) -> None:
        """Release/terminate compute resources."""
        ...

    @abstractmethod
    def list_resources(self, job_id: UUID | None = None) -> list[ComputeResource]:
        """List active compute resources, optionally filtered by job."""
        ...


# core/compute/manager.py
class ComputeManager:
    """Facade that delegates to the active ComputeProvider."""

    def __init__(self, provider: ComputeProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "ComputeManager":
        provider = ProviderRegistry.resolve("compute", config)
        return cls(provider)

    def provision(self, job_id: UUID, resource_spec: dict) -> ComputeResource:
        return self._provider.provision(job_id, resource_spec)

    def execute(self, resource: ComputeResource, task: dict) -> dict:
        return self._provider.execute(resource, task)

    def get_status(self, resource_id: str) -> ComputeResource:
        return self._provider.get_status(resource_id)

    def release(self, resource_id: str) -> None:
        self._provider.release(resource_id)

    def release_resources(self, job_id: UUID) -> list[str]:
        """Release all compute resources for a job. Returns list of released resource IDs."""
        resources = self._provider.list_resources(job_id)
        released = []
        for r in resources:
            self._provider.release(r.resource_id)
            released.append(r.resource_id)
        return released

    def health_check(self) -> bool:
        return self._provider.health_check()
```

**Provider Implementations**:
- `DODropletProvider` — DigitalOcean Droplets (default)
- `AWSECSProvider` — AWS ECS/Fargate
- `KubernetesProvider` — Kubernetes Jobs/Pods
- `LocalDockerProvider` — Local Docker containers (development/testing)

**Responsibilities**:
- Compute resource provisioning and lifecycle
- Job execution dispatch
- Resource release and cleanup
- Resource status monitoring


### Component 8: Django API Gateway

**Purpose**: Central entry point for all client requests. Handles routing, request validation, authentication delegation via AuthManager, job submission, and response formatting.

**Interface**:
```python
# core/api/gateway.py
from abc import ABC, abstractmethod
from typing import Any
from dataclasses import dataclass

@dataclass
class APIResponse:
    status_code: int
    data: dict[str, Any]
    errors: list[str] | None = None

class BaseAPIView(ABC):
    @abstractmethod
    def validate_request(self, request: "Request") -> tuple[bool, list[str]]:
        """Validate incoming request payload."""
        ...

    @abstractmethod
    def authorize(self, request: "Request", permission: str) -> bool:
        """Check RBAC permission via AuthManager."""
        ...

    @abstractmethod
    def handle(self, request: "Request") -> APIResponse:
        """Process the request and return response."""
        ...
```

**Responsibilities**:
- Route requests to appropriate domain modules
- Validate request payloads using serializers
- Delegate auth to AuthManager (which delegates to the configured AuthProvider)
- Submit jobs via WorkflowManager
- Return standardized API responses
- Emit observability signals via ObservabilityManager

### Component 9: Job Service

**Purpose**: Central service for creating, tracking, and managing jobs across all domain modules. Uses WorkflowManager for orchestration and DatabaseManager (Django ORM) for persistence.

**Interface**:
```python
# core/jobs/service.py
from dataclasses import dataclass
from enum import Enum
from datetime import datetime
from uuid import UUID

class JobStatus(Enum):
    PENDING = "pending"
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"

class JobType(Enum):
    ETL_SYNC = "etl_sync"
    PIPELINE_RUN = "pipeline_run"
    MODEL_TRAINING = "model_training"
    REPORT_GENERATION = "report_generation"
    DATA_EXPORT = "data_export"
    AGENT_EXECUTION = "agent_execution"
    QUALITY_CHECK = "quality_check"

@dataclass
class JobConfig:
    job_type: JobType
    workspace_id: str
    created_by: str
    parameters: dict
    schedule: str | None = None  # cron expression
    priority: int = 5
    timeout_seconds: int = 3600

@dataclass
class JobResult:
    id: UUID
    config: JobConfig
    status: JobStatus
    workflow_run_id: str | None
    created_at: datetime
    started_at: datetime | None
    completed_at: datetime | None
    error_message: str | None
    metrics: dict | None

class JobService:
    """Depends on WorkflowManager, AuthManager, ObservabilityManager."""

    def __init__(self, workflow_manager: "WorkflowManager",
                 observability: "ObservabilityManager"):
        self._workflow = workflow_manager
        self._obs = observability

    def submit_job(self, config: JobConfig) -> JobResult:
        """Create job record and submit to WorkflowManager for execution."""
        ...

    def get_job(self, job_id: UUID, workspace_id: str) -> JobResult:
        """Retrieve job by ID with workspace isolation."""
        ...

    def cancel_job(self, job_id: UUID, workspace_id: str) -> JobResult:
        """Cancel a running or queued job via WorkflowManager."""
        ...

    def list_jobs(
        self, workspace_id: str, job_type: JobType | None = None,
        status: JobStatus | None = None, page: int = 1, page_size: int = 50
    ) -> tuple[list[JobResult], int]:
        """List jobs with filtering and pagination."""
        ...

    def retry_job(self, job_id: UUID, workspace_id: str) -> JobResult:
        """Retry a failed job with same configuration."""
        ...
```

**Responsibilities**:
- Job creation and metadata persistence via Django ORM
- Workflow submission via WorkflowManager
- Job status tracking and updates
- Job cancellation and retry logic
- Workspace-scoped job isolation

### Component 10: Cleanup Engine

**Purpose**: Post-job resource reclamation service that uses StorageManager and ComputeManager to clean up after jobs.

**Interface**:
```python
# core/cleanup/service.py
from dataclasses import dataclass
from uuid import UUID

@dataclass
class CleanupResult:
    job_id: UUID
    files_deleted: int
    bytes_freed: int
    resources_released: list[str]
    success: bool
    error: str | None = None

class CleanupEngine:
    """Depends on StorageManager and ComputeManager."""

    def __init__(self, storage: "StorageManager", compute: "ComputeManager"):
        self._storage = storage
        self._compute = compute

    def cleanup_job(self, job_id: UUID, workspace_id: str) -> CleanupResult:
        """Full cleanup for a completed/failed job."""
        ...

    def cleanup_temp_storage(self, job_id: UUID, workspace_id: str) -> int:
        """Delete temporary files via StorageManager. Returns bytes freed."""
        ...

    def release_compute_resources(self, job_id: UUID) -> list[str]:
        """Release compute resources via ComputeManager."""
        ...

    def schedule_cleanup(self, job_id: UUID, delay_seconds: int = 300) -> None:
        """Schedule delayed cleanup (e.g., keep data for debugging)."""
        ...
```

**Responsibilities**:
- Temp file deletion via StorageManager after job completion
- Compute resource release via ComputeManager
- Final status updates in database
- Scheduled/delayed cleanup for debugging support

### Component 11: Audit Service

**Purpose**: Records all significant actions for compliance, debugging, and governance.

**Interface**:
```python
# core/audit/service.py
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

@dataclass
class AuditEntry:
    id: UUID
    workspace_id: str
    user_id: str
    action: str
    resource_type: str
    resource_id: str
    details: dict
    ip_address: str
    timestamp: datetime

class AuditService:
    def log_action(self, workspace_id: str, user_id: str, action: str,
                   resource_type: str, resource_id: str, details: dict,
                   ip_address: str) -> AuditEntry:
        """Record an audit event."""
        ...

    def query_audit_log(self, workspace_id: str, filters: dict,
                        page: int = 1, page_size: int = 50) -> tuple[list[AuditEntry], int]:
        """Query audit log with filters."""
        ...
```

**Responsibilities**:
- Immutable audit log recording
- Query and filtering for compliance reporting
- Integration with all domain modules via middleware/signals

## Provider Configuration

All providers are selected via a unified configuration structure. This can be loaded from environment variables, a YAML/JSON config file, or the ConfigManager itself (bootstrap config loaded from env).

```python
# settings/providers.py — Example configuration structure

PROVIDER_CONFIG = {
    "storage": {
        "provider": "minio",  # or "aws_s3", "azure_blob", "gcs", "local"
        "minio": {
            "endpoint": "minio.internal:9000",
            "access_key": "${MINIO_ACCESS_KEY}",
            "secret_key": "${MINIO_SECRET_KEY}",
            "secure": False,
        },
        "aws_s3": {
            "region": "us-east-1",
            "access_key_id": "${AWS_ACCESS_KEY_ID}",
            "secret_access_key": "${AWS_SECRET_ACCESS_KEY}",
        },
        # ... other provider configs
    },
    "config": {
        "provider": "etcd",  # or "consul", "redis", "aws_parameter_store", "azure_app_config"
        "etcd": {
            "host": "etcd.internal",
            "port": 2379,
        },
        # ...
    },
    "workflow": {
        "provider": "temporal",  # or "celery"
        "temporal": {
            "host": "temporal.internal",
            "port": 7233,
            "namespace": "dataagentx",
        },
        "celery": {
            "broker_url": "redis://redis.internal:6379/0",
            "result_backend": "redis://redis.internal:6379/1",
        },
    },
    "auth": {
        "provider": "keycloak",  # or "auth0", "cognito", "firebase"
        "keycloak": {
            "server_url": "https://auth.internal",
            "realm": "dataagentx",
            "client_id": "${KC_CLIENT_ID}",
            "client_secret": "${KC_CLIENT_SECRET}",
        },
        "auth0": {
            "domain": "${AUTH0_DOMAIN}",
            "client_id": "${AUTH0_CLIENT_ID}",
            "audience": "${AUTH0_AUDIENCE}",
        },
        # ...
    },
    "observability": {
        "metrics": {
            "provider": "prometheus",  # or "datadog", "cloudwatch"
            "prometheus": {"pushgateway_url": "http://prometheus.internal:9091"},
        },
        "logs": {
            "provider": "loki",  # or "cloudwatch", "elk"
            "loki": {"url": "http://loki.internal:3100"},
        },
        "traces": {
            "provider": "tempo",  # or "jaeger", "xray"
            "tempo": {"endpoint": "http://tempo.internal:4317"},
        },
    },
    "compute": {
        "provider": "do_droplet",  # or "aws_ecs", "kubernetes", "local_docker"
        "do_droplet": {
            "api_token": "${DO_API_TOKEN}",
            "region": "nyc1",
            "size": "s-2vcpu-4gb",
        },
        "kubernetes": {
            "kubeconfig_path": "/etc/kube/config",
            "namespace": "dataagentx-jobs",
        },
        # ...
    },
}
```

### Provider Registration at Startup

```python
# core/providers/registry_setup.py

def register_all_providers():
    """Called during Django app startup (AppConfig.ready)."""
    from core.providers.base import ProviderRegistry

    # Storage providers
    from core.storage.providers.minio import MinIOStorageProvider
    from core.storage.providers.aws_s3 import AWSStorageProvider
    from core.storage.providers.azure_blob import AzureStorageProvider
    from core.storage.providers.gcs import GCSStorageProvider
    from core.storage.providers.local import LocalStorageProvider

    ProviderRegistry.register("storage", "minio", MinIOStorageProvider)
    ProviderRegistry.register("storage", "aws_s3", AWSStorageProvider)
    ProviderRegistry.register("storage", "azure_blob", AzureStorageProvider)
    ProviderRegistry.register("storage", "gcs", GCSStorageProvider)
    ProviderRegistry.register("storage", "local", LocalStorageProvider)

    # Config providers
    from core.config.providers.etcd import EtcdConfigProvider
    from core.config.providers.consul import ConsulConfigProvider
    from core.config.providers.redis import RedisConfigProvider
    from core.config.providers.aws_ps import AWSParameterStoreProvider
    from core.config.providers.azure_ac import AzureAppConfigProvider

    ProviderRegistry.register("config", "etcd", EtcdConfigProvider)
    ProviderRegistry.register("config", "consul", ConsulConfigProvider)
    ProviderRegistry.register("config", "redis", RedisConfigProvider)
    ProviderRegistry.register("config", "aws_parameter_store", AWSParameterStoreProvider)
    ProviderRegistry.register("config", "azure_app_config", AzureAppConfigProvider)

    # Workflow providers
    from core.workflows.providers.temporal import TemporalWorkflowProvider
    from core.workflows.providers.celery import CeleryWorkflowProvider

    ProviderRegistry.register("workflow", "temporal", TemporalWorkflowProvider)
    ProviderRegistry.register("workflow", "celery", CeleryWorkflowProvider)

    # Auth providers
    from core.auth.providers.keycloak import KeycloakAuthProvider
    from core.auth.providers.auth0 import Auth0Provider
    from core.auth.providers.cognito import CognitoProvider
    from core.auth.providers.firebase import FirebaseAuthProvider

    ProviderRegistry.register("auth", "keycloak", KeycloakAuthProvider)
    ProviderRegistry.register("auth", "auth0", Auth0Provider)
    ProviderRegistry.register("auth", "cognito", CognitoProvider)
    ProviderRegistry.register("auth", "firebase", FirebaseAuthProvider)

    # Metrics providers
    from core.observability.providers.prometheus import PrometheusMetricsProvider
    from core.observability.providers.datadog import DatadogMetricsProvider
    from core.observability.providers.cloudwatch_metrics import CloudWatchMetricsProvider

    ProviderRegistry.register("metrics", "prometheus", PrometheusMetricsProvider)
    ProviderRegistry.register("metrics", "datadog", DatadogMetricsProvider)
    ProviderRegistry.register("metrics", "cloudwatch", CloudWatchMetricsProvider)

    # Log providers
    from core.observability.providers.loki import LokiLogProvider
    from core.observability.providers.cloudwatch_logs import CloudWatchLogProvider
    from core.observability.providers.elk import ELKLogProvider

    ProviderRegistry.register("logs", "loki", LokiLogProvider)
    ProviderRegistry.register("logs", "cloudwatch", CloudWatchLogProvider)
    ProviderRegistry.register("logs", "elk", ELKLogProvider)

    # Trace providers
    from core.observability.providers.tempo import TempoTraceProvider
    from core.observability.providers.jaeger import JaegerTraceProvider
    from core.observability.providers.xray import XRayTraceProvider

    ProviderRegistry.register("traces", "tempo", TempoTraceProvider)
    ProviderRegistry.register("traces", "jaeger", JaegerTraceProvider)
    ProviderRegistry.register("traces", "xray", XRayTraceProvider)

    # Compute providers
    from core.compute.providers.do_droplet import DODropletProvider
    from core.compute.providers.aws_ecs import AWSECSProvider
    from core.compute.providers.kubernetes import KubernetesProvider
    from core.compute.providers.local_docker import LocalDockerProvider

    ProviderRegistry.register("compute", "do_droplet", DODropletProvider)
    ProviderRegistry.register("compute", "aws_ecs", AWSECSProvider)
    ProviderRegistry.register("compute", "kubernetes", KubernetesProvider)
    ProviderRegistry.register("compute", "local_docker", LocalDockerProvider)
```


## Data Models

### Core Models

```python
# core/models.py
from django.db import models
import uuid

class BaseModel(models.Model):
    """Abstract base for all models with common fields."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace_id = models.UUIDField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.UUIDField()

    class Meta:
        abstract = True

class Job(BaseModel):
    """Central job tracking model."""
    job_type = models.CharField(max_length=50, db_index=True)
    status = models.CharField(max_length=20, db_index=True, default="pending")
    workflow_run_id = models.CharField(max_length=255, null=True, blank=True)
    parameters = models.JSONField(default=dict)
    priority = models.IntegerField(default=5)
    timeout_seconds = models.IntegerField(default=3600)
    schedule = models.CharField(max_length=100, null=True, blank=True)  # cron
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(null=True, blank=True)
    metrics = models.JSONField(null=True, blank=True)
    cleanup_status = models.CharField(max_length=20, default="pending")

    class Meta:
        db_table = "jobs"
        indexes = [
            models.Index(fields=["workspace_id", "status"]),
            models.Index(fields=["workspace_id", "job_type", "status"]),
            models.Index(fields=["created_at"]),
        ]

class DataSource(BaseModel):
    """External data source connection."""
    name = models.CharField(max_length=255)
    source_type = models.CharField(max_length=50)  # postgres, mysql, s3, api, etc.
    connection_status = models.CharField(max_length=20, default="untested")
    config = models.JSONField(default=dict)  # non-sensitive config
    credentials_ref = models.CharField(max_length=255)  # provider-agnostic secret reference
    last_tested_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "data_sources"
        unique_together = ["workspace_id", "name"]

class DataDestination(BaseModel):
    """Data export/write destination."""
    name = models.CharField(max_length=255)
    destination_type = models.CharField(max_length=50)
    config = models.JSONField(default=dict)
    credentials_ref = models.CharField(max_length=255)  # provider-agnostic secret reference
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "data_destinations"
        unique_together = ["workspace_id", "name"]

class Connector(BaseModel):
    """Reusable connector definition linking source to destination."""
    name = models.CharField(max_length=255)
    source = models.ForeignKey(DataSource, on_delete=models.CASCADE, related_name="connectors")
    destination = models.ForeignKey(DataDestination, on_delete=models.CASCADE, related_name="connectors")
    sync_mode = models.CharField(max_length=20)  # full, incremental, cdc
    mapping_config = models.JSONField(default=dict)
    schedule = models.CharField(max_length=100, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "connectors"

class Pipeline(BaseModel):
    """Pipeline definition with DAG of steps."""
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    definition = models.JSONField(default=dict)  # DAG structure
    version = models.IntegerField(default=1)
    is_active = models.BooleanField(default=True)
    schedule = models.CharField(max_length=100, null=True, blank=True)

    class Meta:
        db_table = "pipelines"
        unique_together = ["workspace_id", "name"]

class PipelineStep(BaseModel):
    """Individual step within a pipeline."""
    pipeline = models.ForeignKey(Pipeline, on_delete=models.CASCADE, related_name="steps")
    name = models.CharField(max_length=255)
    step_type = models.CharField(max_length=50)  # transform, filter, aggregate, join, custom
    config = models.JSONField(default=dict)
    dependencies = models.JSONField(default=list)  # list of step IDs this depends on
    order = models.IntegerField(default=0)

    class Meta:
        db_table = "pipeline_steps"

class PipelineRun(BaseModel):
    """Execution record for a pipeline."""
    pipeline = models.ForeignKey(Pipeline, on_delete=models.CASCADE, related_name="runs")
    job = models.OneToOneField(Job, on_delete=models.CASCADE, related_name="pipeline_run")
    status = models.CharField(max_length=20, default="pending")
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    step_results = models.JSONField(default=dict)

    class Meta:
        db_table = "pipeline_runs"
```

### Models Domain

```python
# models_domain/models.py
class DataObject(BaseModel):
    """Logical data object/entity definition."""
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    schema_definition = models.JSONField(default=dict)
    version = models.IntegerField(default=1)
    status = models.CharField(max_length=20, default="draft")  # draft, published, deprecated
    tags = models.JSONField(default=list)

    class Meta:
        db_table = "data_objects"
        unique_together = ["workspace_id", "name", "version"]

class DataRelationship(BaseModel):
    """Relationship between data objects."""
    source_object = models.ForeignKey(DataObject, on_delete=models.CASCADE, related_name="outgoing_relationships")
    target_object = models.ForeignKey(DataObject, on_delete=models.CASCADE, related_name="incoming_relationships")
    relationship_type = models.CharField(max_length=20)  # one_to_one, one_to_many, many_to_many
    mapping = models.JSONField(default=dict)

    class Meta:
        db_table = "data_relationships"

class DataContract(BaseModel):
    """Schema contract for data quality enforcement."""
    data_object = models.ForeignKey(DataObject, on_delete=models.CASCADE, related_name="contracts")
    name = models.CharField(max_length=255)
    contract_definition = models.JSONField(default=dict)  # schema expectations
    version = models.IntegerField(default=1)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "data_contracts"

class LineageRecord(BaseModel):
    """Data lineage tracking."""
    source_type = models.CharField(max_length=50)  # data_source, pipeline, data_object
    source_id = models.UUIDField()
    target_type = models.CharField(max_length=50)
    target_id = models.UUIDField()
    transformation = models.TextField(blank=True, default="")
    job_id = models.UUIDField(null=True, blank=True)

    class Meta:
        db_table = "lineage_records"
        indexes = [
            models.Index(fields=["source_type", "source_id"]),
            models.Index(fields=["target_type", "target_id"]),
        ]
```

### AI & Agents Domain

```python
# agents/models.py
class Agent(BaseModel):
    """AI agent definition."""
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    agent_type = models.CharField(max_length=50)  # rag, tool_use, conversational
    config = models.JSONField(default=dict)  # model, temperature, tools, etc.
    prompt_template = models.TextField(blank=True, default="")
    tools = models.JSONField(default=list)  # list of tool definitions
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "agents"

class AIModel(BaseModel):
    """AI model registry entry."""
    name = models.CharField(max_length=255)
    model_type = models.CharField(max_length=50)  # llm, embedding, classification, etc.
    provider = models.CharField(max_length=50)  # openai, anthropic, huggingface, custom
    version = models.CharField(max_length=50)
    config = models.JSONField(default=dict)
    endpoint = models.CharField(max_length=500, blank=True, default="")
    status = models.CharField(max_length=20, default="registered")  # registered, deployed, retired

    class Meta:
        db_table = "ai_models"
        unique_together = ["workspace_id", "name", "version"]

class ModelEvaluation(BaseModel):
    """AI model evaluation record."""
    model = models.ForeignKey(AIModel, on_delete=models.CASCADE, related_name="evaluations")
    dataset_ref = models.CharField(max_length=500)  # StorageManager reference for eval dataset
    metrics = models.JSONField(default=dict)  # accuracy, latency, cost, etc.
    status = models.CharField(max_length=20, default="pending")

    class Meta:
        db_table = "model_evaluations"
```

### Reports & Rules Domain

```python
# reports/models.py
class Report(BaseModel):
    """Report definition."""
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    report_type = models.CharField(max_length=50)  # dashboard, scheduled, ad_hoc
    definition = models.JSONField(default=dict)  # query, layout, visualizations
    schedule = models.CharField(max_length=100, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "reports"

class QualityRule(BaseModel):
    """Data quality rule definition."""
    name = models.CharField(max_length=255)
    rule_type = models.CharField(max_length=50)  # schema, freshness, volume, custom
    target_type = models.CharField(max_length=50)  # data_source, data_object, pipeline
    target_id = models.UUIDField()
    definition = models.JSONField(default=dict)  # rule logic
    severity = models.CharField(max_length=20, default="warning")  # info, warning, critical
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "quality_rules"

class QualityRuleResult(BaseModel):
    """Quality rule execution result."""
    rule = models.ForeignKey(QualityRule, on_delete=models.CASCADE, related_name="results")
    job_id = models.UUIDField(null=True, blank=True)
    passed = models.BooleanField()
    details = models.JSONField(default=dict)
    evaluated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "quality_rule_results"
```

### Admin Domain

```python
# admin_domain/models.py
class Workspace(models.Model):
    """Multi-tenant workspace."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    slug = models.SlugField(unique=True)
    owner_id = models.UUIDField()
    settings = models.JSONField(default=dict)
    billing_plan = models.CharField(max_length=50, default="free")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "workspaces"

class WorkspaceMember(models.Model):
    """Workspace membership."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="members")
    user_id = models.UUIDField()
    role = models.CharField(max_length=50)  # admin, editor, viewer
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "workspace_members"
        unique_together = ["workspace_id", "user_id"]

class AuditLog(BaseModel):
    """Immutable audit log."""
    user_id = models.UUIDField()
    action = models.CharField(max_length=100, db_index=True)
    resource_type = models.CharField(max_length=50, db_index=True)
    resource_id = models.UUIDField()
    details = models.JSONField(default=dict)
    ip_address = models.GenericIPAddressField()

    class Meta:
        db_table = "audit_logs"
        indexes = [
            models.Index(fields=["workspace_id", "action"]),
            models.Index(fields=["workspace_id", "resource_type"]),
            models.Index(fields=["created_at"]),
        ]
```

**Validation Rules**:
- All models require `workspace_id` for multi-tenant isolation (except Workspace itself)
- `Job.status` must be one of: pending, queued, running, completed, failed, cancelled
- `Job.priority` must be between 1-10
- `Pipeline.definition` must be a valid DAG (no cycles)
- `DataSource.name` must be unique within a workspace
- `Connector.sync_mode` must be one of: full, incremental, cdc
- `QualityRule.severity` must be one of: info, warning, critical
- `WorkspaceMember.role` must be one of: admin, editor, viewer
- `DataSource.credentials_ref` and `DataDestination.credentials_ref` are provider-agnostic secret references resolved by ConfigManager
- `ModelEvaluation.dataset_ref` is a provider-agnostic storage reference resolved by StorageManager


## Key Functions with Formal Specifications

### Function 1: submit_job()

```python
def submit_job(self, config: JobConfig) -> JobResult:
    """Create job record in database and submit workflow via WorkflowManager."""
    ...
```

**Preconditions:**
- `config` is non-null and well-formed
- `config.workspace_id` references an existing, active workspace
- `config.created_by` is a valid user with permission to create jobs in the workspace
- `config.job_type` is a valid JobType enum value
- `config.timeout_seconds` > 0
- `config.priority` is between 1 and 10
- WorkflowManager is initialized with a healthy provider

**Postconditions:**
- A new Job record exists in the database with status=PENDING
- A workflow has been started via WorkflowManager and `job.workflow_run_id` is set
- Job status is updated to QUEUED after successful workflow submission
- If workflow submission fails, job status is set to FAILED with error_message
- An audit log entry is created for the job submission
- ObservabilityManager records metrics for job submission
- Returns the created JobResult object

**Loop Invariants:** N/A

### Function 2: execute_pipeline_dag()

```python
async def execute_pipeline_dag(self, pipeline_id: UUID, run_id: UUID) -> PipelineRun:
    """Execute pipeline steps in topological order respecting dependencies."""
    ...
```

**Preconditions:**
- `pipeline_id` references an existing, active pipeline
- Pipeline definition contains a valid DAG (no cycles)
- All referenced data sources and destinations are accessible via their respective managers
- A PipelineRun record exists with the given `run_id`
- StorageManager and ComputeManager are initialized with healthy providers

**Postconditions:**
- All steps executed in valid topological order
- No step executes before all its dependencies have completed successfully
- Each step's result is recorded in `PipelineRun.step_results`
- If any step fails: subsequent dependent steps are skipped, independent branches continue
- Final PipelineRun status reflects overall outcome (completed/partial_failure/failed)
- Lineage records created for each step's input→output transformation

**Loop Invariants:**
- At each iteration, all previously executed steps have status in {completed, failed, skipped}
- The set of executable steps only contains steps whose dependencies are all completed
- No step is executed more than once

### Function 3: validate_and_test_connection()

```python
async def validate_and_test_connection(self, source_id: UUID, workspace_id: str) -> dict:
    """Validate data source configuration and test connectivity."""
    ...
```

**Preconditions:**
- `source_id` references an existing DataSource in the given workspace
- Encrypted credentials exist in ConfigManager for the source's `credentials_ref`
- Network access to the data source endpoint is available

**Postconditions:**
- DataSource.connection_status updated to "connected" or "failed"
- DataSource.last_tested_at updated to current timestamp
- If successful: returns schema metadata (tables, columns, types)
- If failed: returns error details with actionable message
- Credentials are never logged or included in error responses
- ConfigManager is used to retrieve secrets (provider-agnostic)

**Loop Invariants:** N/A

### Function 4: cleanup_job()

```python
def cleanup_job(self, job_id: UUID, workspace_id: str) -> CleanupResult:
    """Full cleanup for a completed/failed job using StorageManager and ComputeManager."""
    ...
```

**Preconditions:**
- `job_id` references an existing job in terminal state (completed, failed, cancelled)
- `workspace_id` matches the job's workspace
- Job's `cleanup_status` is not already "done"
- StorageManager and ComputeManager are initialized with healthy providers

**Postconditions:**
- All temporary files under `temp/{workspace_id}/{job_id}/` are deleted via StorageManager
- Any reserved compute resources are released via ComputeManager
- Job's `cleanup_status` is updated to "done"
- CleanupResult accurately reflects bytes freed and files deleted
- If cleanup partially fails, `cleanup_status` is set to "partial" with error details

**Loop Invariants:** N/A

### Function 5: resolve_pipeline_dag()

```python
def resolve_pipeline_dag(self, pipeline: Pipeline) -> list[list[PipelineStep]]:
    """Resolve pipeline steps into execution layers using topological sort."""
    ...
```

**Preconditions:**
- `pipeline.definition` is a valid JSON DAG structure
- All step IDs referenced in dependencies exist in the pipeline
- The dependency graph contains no cycles

**Postconditions:**
- Returns a list of layers, where each layer contains steps that can execute in parallel
- For any step S in layer L[i], all dependencies of S appear in layers L[0]..L[i-1]
- Every step in the pipeline appears in exactly one layer
- The total number of steps across all layers equals the pipeline's step count

**Loop Invariants:**
- After processing layer i, all steps with in-degree 0 (given already-processed steps) are in layer i
- The remaining unprocessed steps form a valid DAG
- No step appears in more than one layer

### Function 6: ProviderRegistry.resolve()

```python
@classmethod
def resolve(cls, provider_type: str, config: dict[str, Any]) -> BaseProvider:
    """Resolve and instantiate the configured provider for a given type."""
    ...
```

**Preconditions:**
- `provider_type` is a registered type (e.g., "storage", "config", "workflow", "auth", "compute", "metrics", "logs", "traces")
- `config` contains a `"provider"` key with a valid registered provider name
- The provider class for the given name has been registered via `register()`

**Postconditions:**
- Returns a fully initialized BaseProvider instance
- The instance's `initialize()` method has been called with the provider-specific config
- The instance is cached for subsequent calls with the same provider_type
- If the provider name is not registered, raises `ProviderNotFoundError`
- If initialization fails, raises `ProviderInitializationError`

**Loop Invariants:** N/A

## Algorithmic Pseudocode

### Pipeline DAG Resolution Algorithm

```python
def resolve_pipeline_dag(pipeline: Pipeline) -> list[list[PipelineStep]]:
    """
    Kahn's algorithm for topological sort, producing parallel execution layers.

    ALGORITHM resolve_pipeline_dag(pipeline)
    INPUT: pipeline with steps and dependency edges
    OUTPUT: list of layers, each layer = list of steps executable in parallel
    """
    # Build adjacency and in-degree maps
    steps = {step.id: step for step in pipeline.steps.all()}
    in_degree: dict[UUID, int] = {sid: 0 for sid in steps}
    dependents: dict[UUID, list[UUID]] = {sid: [] for sid in steps}

    for step in steps.values():
        for dep_id in step.dependencies:
            dependents[dep_id].append(step.id)
            in_degree[step.id] += 1

    # ASSERT: sum(in_degree.values()) == total number of dependency edges

    # Initialize with root nodes (in-degree 0)
    current_layer = [sid for sid, deg in in_degree.items() if deg == 0]
    layers: list[list[PipelineStep]] = []
    processed_count = 0

    while current_layer:
        # INVARIANT: all steps in current_layer have all dependencies satisfied
        layer_steps = [steps[sid] for sid in current_layer]
        layers.append(layer_steps)
        processed_count += len(current_layer)

        next_layer = []
        for sid in current_layer:
            for dependent_id in dependents[sid]:
                in_degree[dependent_id] -= 1
                if in_degree[dependent_id] == 0:
                    next_layer.append(dependent_id)

        current_layer = next_layer

    # ASSERT: processed_count == len(steps), otherwise cycle detected
    if processed_count != len(steps):
        raise ValueError("Pipeline contains a cycle in step dependencies")

    return layers
```

### Job Submission Algorithm

```python
def submit_job(config: JobConfig, workflow_manager: WorkflowManager,
               observability: ObservabilityManager) -> JobResult:
    """
    ALGORITHM submit_job(config)
    INPUT: config of type JobConfig (validated)
    OUTPUT: job of type JobResult with workflow started
    """
    # ASSERT: config is validated and user is authorized

    # Step 1: Create job record via Django ORM (database-agnostic)
    job = Job.objects.create(
        workspace_id=config.workspace_id,
        created_by=config.created_by,
        job_type=config.job_type.value,
        parameters=config.parameters,
        priority=config.priority,
        timeout_seconds=config.timeout_seconds,
        schedule=config.schedule,
        status=JobStatus.PENDING.value,
    )
    # ASSERT: job.id is set and job exists in DB with status=PENDING

    observability.metrics.increment_counter(
        "jobs_submitted_total", labels={"job_type": config.job_type.value}
    )

    # Step 2: Submit to workflow engine via WorkflowManager
    try:
        workflow_config = WorkflowConfig(
            workflow_type=f"job_{config.job_type.value}",
            workflow_id=f"job-{job.id}",
            task_queue=_resolve_task_queue(config.job_type),
            args={"job_id": str(job.id), **config.parameters},
            retry_policy=RetryPolicy(max_attempts=3),
            timeout_seconds=config.timeout_seconds,
        )
        workflow_run = await workflow_manager.start_workflow(workflow_config)

        job.workflow_run_id = workflow_run.run_id
        job.status = JobStatus.QUEUED.value
        job.save(update_fields=["workflow_run_id", "status", "updated_at"])

    except Exception as e:
        job.status = JobStatus.FAILED.value
        job.error_message = str(e)
        job.save(update_fields=["status", "error_message", "updated_at"])
        observability.metrics.increment_counter(
            "jobs_failed_total", labels={"job_type": config.job_type.value, "phase": "submission"}
        )
        raise

    # Step 3: Audit log
    audit_service.log_action(
        workspace_id=config.workspace_id,
        user_id=config.created_by,
        action="job.submitted",
        resource_type="job",
        resource_id=str(job.id),
        details={"job_type": config.job_type.value},
        ip_address=get_client_ip(),
    )

    # ASSERT: job.status == QUEUED and workflow_run_id is set
    return job


def _resolve_task_queue(job_type: JobType) -> str:
    """Map job type to workflow task queue."""
    queue_map = {
        JobType.ETL_SYNC: "etl-workers",
        JobType.PIPELINE_RUN: "pipeline-workers",
        JobType.MODEL_TRAINING: "ml-workers",
        JobType.REPORT_GENERATION: "report-workers",
        JobType.DATA_EXPORT: "export-workers",
        JobType.AGENT_EXECUTION: "agent-workers",
        JobType.QUALITY_CHECK: "quality-workers",
    }
    return queue_map.get(job_type, "default-workers")
```

### Cleanup Algorithm

```python
def cleanup_job(job_id: UUID, workspace_id: str,
                storage: StorageManager, compute: ComputeManager) -> CleanupResult:
    """
    ALGORITHM cleanup_job(job_id, workspace_id)
    INPUT: job_id, workspace_id, StorageManager, ComputeManager
    OUTPUT: CleanupResult with cleanup metrics
    """
    job = Job.objects.get(id=job_id, workspace_id=workspace_id)

    # ASSERT: job.status in {COMPLETED, FAILED, CANCELLED}
    assert job.status in ("completed", "failed", "cancelled")
    assert job.cleanup_status != "done"

    files_deleted = 0
    bytes_freed = 0
    resources_released = []
    errors = []

    # Step 1: Clean temp storage via StorageManager (provider-agnostic)
    try:
        temp_prefix = f"temp/{workspace_id}/{job_id}/"
        objects = storage.list_objects("data", temp_prefix)
        for obj in objects:
            storage.delete("data", obj.key)
            files_deleted += 1
            bytes_freed += obj.size
    except Exception as e:
        errors.append(f"storage_cleanup: {e}")

    # Step 2: Release compute resources via ComputeManager (provider-agnostic)
    try:
        released = compute.release_resources(job_id)
        resources_released.extend(released)
    except Exception as e:
        errors.append(f"compute_release: {e}")

    # Step 3: Update job cleanup status
    cleanup_status = "done" if not errors else "partial"
    job.cleanup_status = cleanup_status
    job.save(update_fields=["cleanup_status", "updated_at"])

    return CleanupResult(
        job_id=job_id,
        files_deleted=files_deleted,
        bytes_freed=bytes_freed,
        resources_released=resources_released,
        success=not errors,
        error="; ".join(errors) if errors else None,
    )
```

### Provider Resolution Algorithm

```python
def resolve_provider(provider_type: str, config: dict) -> BaseProvider:
    """
    ALGORITHM resolve_provider(provider_type, config)
    INPUT: provider_type (str), config (dict with "provider" key)
    OUTPUT: initialized BaseProvider instance
    """
    # Step 1: Extract provider name from config
    provider_name = config.get("provider")
    if not provider_name:
        raise ProviderNotFoundError(f"No 'provider' key in config for {provider_type}")

    # Step 2: Check cache for existing instance
    cache_key = f"{provider_type}:{provider_name}"
    if cache_key in ProviderRegistry._instances:
        return ProviderRegistry._instances[cache_key]

    # Step 3: Look up registered provider class
    type_registry = ProviderRegistry._providers.get(provider_type, {})
    provider_class = type_registry.get(provider_name)
    if not provider_class:
        available = list(type_registry.keys())
        raise ProviderNotFoundError(
            f"Provider '{provider_name}' not registered for type '{provider_type}'. "
            f"Available: {available}"
        )

    # Step 4: Instantiate and initialize
    provider_config = config.get(provider_name, {})
    instance = provider_class()
    instance.initialize(provider_config)

    # Step 5: Cache and return
    ProviderRegistry._instances[cache_key] = instance
    return instance
```


## Example Usage

```python
# Example 1: Bootstrap managers from configuration
from core.providers.registry_setup import register_all_providers
from core.storage.manager import StorageManager
from core.config.manager import ConfigManager
from core.workflows.manager import WorkflowManager
from core.auth.manager import AuthManager
from core.observability.manager import ObservabilityManager
from core.compute.manager import ComputeManager
from settings.providers import PROVIDER_CONFIG

# Register all providers at startup
register_all_providers()

# Initialize managers from config (each resolves its configured provider)
storage = StorageManager.from_config(PROVIDER_CONFIG["storage"])
config_mgr = ConfigManager.from_config(PROVIDER_CONFIG["config"])
workflow = WorkflowManager.from_config(PROVIDER_CONFIG["workflow"])
auth = AuthManager.from_config(PROVIDER_CONFIG["auth"])
observability = ObservabilityManager.from_config(PROVIDER_CONFIG["observability"])
compute = ComputeManager.from_config(PROVIDER_CONFIG["compute"])


# Example 2: Submit an ETL sync job (provider-agnostic)
from core.jobs.service import JobService, JobConfig, JobType

job_service = JobService(workflow_manager=workflow, observability=observability)

job_config = JobConfig(
    job_type=JobType.ETL_SYNC,
    workspace_id="ws-123",
    created_by="user-456",
    parameters={
        "source_id": "src-789",
        "destination_id": "dst-012",
        "sync_mode": "incremental",
    },
    priority=7,
    timeout_seconds=7200,
)

job = job_service.submit_job(job_config)
# job.status == "queued", job.workflow_run_id is set
# Works identically whether WorkflowManager uses Temporal or Celery


# Example 3: Store and retrieve credentials (provider-agnostic)
config_mgr.store_secret("ws-123/sources/src-789/creds", encrypted_credentials)
creds = config_mgr.get_secret("ws-123/sources/src-789/creds")
# Works identically whether ConfigManager uses etcd, Consul, or Redis


# Example 4: Upload and download data (provider-agnostic)
from io import BytesIO

data = BytesIO(b"csv,data,here")
storage.upload("data", "ws-123/raw/file.csv", data, content_type="text/csv")
downloaded = storage.download("data", "ws-123/raw/file.csv")
# Works identically whether StorageManager uses MinIO, S3, Azure Blob, or GCS


# Example 5: Authenticate a request (provider-agnostic)
user_ctx = auth.validate_token(request.headers["Authorization"])
can_create = auth.check_permission(user_ctx, resource="jobs", action="create")
# Works identically whether AuthManager uses Keycloak, Auth0, Cognito, or Firebase


# Example 6: Emit observability signals (provider-agnostic)
observability.metrics.increment_counter("api_requests_total", labels={"endpoint": "/jobs"})
observability.logs.log_structured("info", "job.submitted", {"job_id": str(job.id)})
span = observability.traces.start_span("submit_job")
# ... do work ...
observability.traces.end_span(span)
# Metrics go to Prometheus/Datadog/CloudWatch, logs to Loki/ELK, traces to Tempo/Jaeger


# Example 7: Cleanup with provider-agnostic managers
from core.cleanup.service import CleanupEngine

cleanup = CleanupEngine(storage=storage, compute=compute)
result = cleanup.cleanup_job(job_id=job.id, workspace_id="ws-123")
print(f"Freed {result.bytes_freed} bytes, released {result.resources_released}")


# Example 8: Swap providers by changing config only
# To switch from MinIO to AWS S3, change one line in config:
#   "storage": { "provider": "aws_s3", ... }
# No code changes needed. All StorageManager calls work identically.


# Example 9: Health check all providers
health = {
    "storage": storage.health_check(),
    "config": config_mgr.health_check(),
    "workflow": workflow.health_check(),
    "auth": auth.health_check(),
    "observability": observability.health_check(),
    "compute": compute.health_check(),
}


# Example 10: Pipeline DAG resolution (unchanged, infrastructure-agnostic)
from core.workflows.pipeline import resolve_pipeline_dag

pipeline = Pipeline.objects.get(id="pipe-345")
layers = resolve_pipeline_dag(pipeline)
for i, layer in enumerate(layers):
    print(f"Layer {i}: {[s.name for s in layer]}")
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Workspace Isolation

*For any* request R and resource X, if R.workspace_id ≠ X.workspace_id, then R cannot access X. No API endpoint returns data from a workspace the requesting user does not belong to.

**Validates: Requirements 8.3, 8.5, 14.2, 14.6**

### Property 2: Job State Machine

*For any* job J and any sequence of status transition attempts, only transitions following the valid state machine are permitted: PENDING → QUEUED → RUNNING → COMPLETED or FAILED; PENDING → FAILED; QUEUED → CANCELLED; RUNNING → CANCELLED. All other transitions are rejected.

**Validates: Requirements 8.7, 18.1**

### Property 3: Pipeline Dependency Ordering via Temporal Workflows

*For any* valid pipeline P with steps and dependencies, when executed as a Temporal workflow, the system dispatches each step as a Temporal activity such that: (a) every step appears in exactly one execution layer, (b) for any step S in layer L[i], all dependencies of S have completed in earlier layers, (c) the total steps across all layers equals the pipeline's step count, and (d) if the dependency graph contains a cycle, a ValueError is raised before the Temporal workflow starts.

**Validates: Requirements 9.1, 9.2, 9.4**

### Property 4: Pipeline Step Ordering via Temporal Activities

*For any* pipeline run R executed as a Temporal workflow with steps S1 and S2, if S2 depends on S1, then S1's Temporal activity completes before S2's Temporal activity starts. No step activity executes before all its dependency activities have completed.

**Validates: Requirements 9.2**

### Property 5: Pipeline Failure Isolation in Temporal Workflows

*For any* pipeline Temporal workflow where a step activity F fails, all steps that transitively depend on F are marked SKIPPED, while all steps in independent branches continue execution. The PipelineRun status reflects the overall outcome (COMPLETED if all succeed, PARTIAL_FAILURE if some fail, FAILED if all fail).

**Validates: Requirements 9.11, 9.12**

### Property 6: Storage Round-Trip

*For any* valid data stream D, bucket B, and key K, uploading D via `StorageManager.upload(B, K, D)` and then downloading via `StorageManager.download(B, K)` returns data equivalent to D.

**Validates: Requirements 2.1, 2.2**

### Property 7: Storage Delete Completeness

*For any* set of objects uploaded under a prefix P in bucket B, calling `StorageManager.delete_prefix(B, P)` removes all objects under that prefix and returns the correct count. Subsequently, `StorageManager.list_objects(B, P)` returns an empty list.

**Validates: Requirements 2.3, 2.4, 2.6**

### Property 8: Config Round-Trip

*For any* key K and value V, calling `ConfigManager.set(K, V)` followed by `ConfigManager.get(K)` returns V. After `ConfigManager.delete(K)`, `ConfigManager.get(K)` returns no value.

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 9: Secret Round-Trip

*For any* key K and encrypted value E, calling `ConfigManager.store_secret(K, E)` followed by `ConfigManager.get_secret(K)` returns the decrypted equivalent of E.

**Validates: Requirements 3.6, 3.7**

### Property 10: Cleanup Completeness

*For any* job J in terminal state, after `cleanup_job(J)` completes with success=True: (a) no temporary files exist under `temp/{J.workspace_id}/{J.id}/` in the storage provider, (b) all compute resources for J are released, (c) J.cleanup_status is "done", and (d) the CleanupResult accurately reflects files deleted, bytes freed, and resources released.

**Validates: Requirements 16.1, 16.2, 16.3, 16.5**

### Property 11: Cleanup Idempotence

*For any* job J whose cleanup_status is already "done", calling `cleanup_job(J)` again has no effect and does not re-process the job.

**Validates: Requirement 16.7**

### Property 12: Cleanup Partial Failure

*For any* cleanup execution where storage cleanup succeeds but compute release fails (or vice versa), the CleanupEngine sets cleanup_status to "partial" with error details rather than "done".

**Validates: Requirement 16.4**

### Property 13: Audit Completeness

*For any* mutating action A performed by user U in workspace W, an AuditLog entry exists with matching (workspace_id=W, user_id=U, action=A, resource_type, resource_id).

**Validates: Requirements 8.9, 15.1**

### Property 14: Audit Immutability

*For any* AuditLog entry, no API operation can modify or delete the entry after creation.

**Validates: Requirement 15.2**

### Property 15: Credential Non-Exposure

*For any* data source S or data destination D, plaintext credentials never appear in API responses or log output. The database stores only a provider-agnostic secret reference, and credentials are stored encrypted via ConfigManager.

**Validates: Requirements 10.5, 19.1, 19.3, 19.4**

### Property 16: Auth Enforcement

*For any* API endpoint E (except health checks), E requires a valid token verified via AuthManager. For any invalid token, the API returns HTTP 401. For any protected action, the user must have the corresponding RBAC permission verified via `AuthManager.check_permission()`.

**Validates: Requirements 5.6, 5.7, 5.8**

### Property 17: Provider Resolution Determinism

*For any* provider_type T and config C, `ProviderRegistry.resolve(T, C)` always returns the same cached provider instance for the same (T, C.provider) pair within a process lifecycle.

**Validates: Requirements 1.2, 1.3**

### Property 18: Provider Not Found Error

*For any* provider name N that is not registered for provider type T, calling `ProviderRegistry.resolve(T, {provider: N})` raises a `ProviderNotFoundError` that includes the list of available providers for type T.

**Validates: Requirement 1.4**

### Property 19: Provider Health Isolation

*For any* provider P, if P.health_check() returns False, only operations depending on P are affected. Other managers with healthy providers continue to function normally.

**Validates: Requirement 20.2**

### Property 20: Job Type to Queue Mapping

*For any* job type in the set {ETL_SYNC, PIPELINE_RUN, MODEL_TRAINING, REPORT_GENERATION, DATA_EXPORT, AGENT_EXECUTION, QUALITY_CHECK}, the JobService maps it to the correct dedicated task queue (etl-workers, pipeline-workers, ml-workers, report-workers, export-workers, agent-workers, quality-workers respectively).

**Validates: Requirements 8.8, 12.5, 13.2, 13.5**

### Property 21: Job Submission Flow

*For any* valid JobConfig, `JobService.submit_job()` creates a Job record with status PENDING, submits a workflow via WorkflowManager, and updates the status to QUEUED. If workflow submission fails, the job status is set to FAILED with the error message.

**Validates: Requirements 8.1, 8.2**

### Property 22: Data Lineage Traceability

*For any* data transformation T executed in a pipeline step Temporal activity, a LineageRecord exists linking T.input to T.output with the transformation description, the runtime engine used, and the job_id.

**Validates: Requirements 9.13, 11.5**

### Property 23: Uniqueness Constraints

*For any* workspace W: (a) DataSource names are unique within W, (b) Pipeline names are unique within W, (c) AIModel name+version combinations are unique within W, (d) DataObject name+version combinations are unique within W, (e) WorkspaceMember (workspace_id, user_id) pairs are unique.

**Validates: Requirements 10.6, 11.2, 12.3, 14.4, 18.6, 18.7, 18.8, 18.9**

### Property 24: Enum Validation

*For any* model instance, the system rejects invalid enum values: Job.status must be in {pending, queued, running, completed, failed, cancelled}, Job.priority must be in [1, 10], Connector.sync_mode must be in {full, incremental, cdc}, QualityRule.severity must be in {info, warning, critical}, WorkspaceMember.role must be in {admin, editor, viewer}.

**Validates: Requirements 10.8, 14.5, 18.1, 18.2, 18.3, 18.4, 18.5**

### Property 25: API Response Codes

*For any* API request, the API_Gateway returns the correct HTTP status code: 201 for successful resource creation, 202 for accepted job submissions, 400 for validation failures with error details, 401 for invalid tokens, and 503 for unreachable providers.

**Validates: Requirements 17.2, 17.3, 17.4, 5.8, 5.9**

### Property 26: Pagination Bounds

*For any* list endpoint request with a page_size parameter, the API_Gateway enforces a default of 50 and a maximum of 200 results per page.

**Validates: Requirement 17.7**

### Property 27: Compute Resource Release

*For any* job J with N provisioned compute resources, calling `ComputeManager.release_resources(J.id)` releases all N resources and returns a list of N released resource IDs.

**Validates: Requirement 7.5**

### Property 28: Audit Query Workspace Scoping

*For any* audit log query with workspace W and filters F, the returned entries belong exclusively to workspace W and match the specified filters.

**Validates: Requirement 15.3**

### Property 29: RuntimeEngineManager Resolution

*For any* pipeline step with a specified runtime engine name, `RuntimeEngineManager.resolve_engine()` returns the correct RuntimeEngineProvider instance via the ProviderRegistry. When no engine is specified, the RuntimeEngineManager defaults to PolarsEngineProvider.

**Validates: Requirements 9.5, 9.6, 9.8**

### Property 30: Pipeline Step Activity Retry

*For any* pipeline step activity that fails with a configured RetryPolicy, the Temporal workflow retries the activity up to the configured max attempts with the specified backoff before marking the step as FAILED.

**Validates: Requirement 9.14**

### Property 31: Standardized API Response Envelope

*For any* API response from the API_Gateway, the response body contains a `success` boolean, a `data` field, and a `message` field. For successful requests, `success` is `true` and `data` contains the payload. For failed requests, `success` is `false` and `data` is `null`. For paginated list responses, a `metadata` field contains pagination details (page, page_size, total_count, total_pages).

**Validates: Requirements 17.8, 17.9, 17.10, 17.11**

## Error Handling

### Error Scenario 1: Workflow Provider Submission Failure

**Condition**: The configured workflow provider (Temporal, Celery, etc.) is unreachable or rejects workflow start
**Response**: Job status set to FAILED with error message. HTTP 503 returned to client with retry-after header. ObservabilityManager logs the failure.
**Recovery**: Client retries after backoff. Job can be retried via `retry_job()` endpoint. Provider health_check() reports unhealthy.

### Error Scenario 2: Data Source Connection Failure

**Condition**: Data source is unreachable during ETL execution
**Response**: ComputeManager-dispatched job catches connection error, updates step status to FAILED. WorkflowManager retry policy triggers automatic retry (up to 3 attempts with exponential backoff).
**Recovery**: After max retries exhausted, job marked FAILED. ObservabilityManager fires alert. User notified via webhook/polling.

### Error Scenario 3: Pipeline Step Failure (Partial)

**Condition**: One step in a pipeline DAG fails while others succeed
**Response**: Failed step marked as FAILED. Dependent steps marked as SKIPPED. Independent branches continue execution. PipelineRun status set to PARTIAL_FAILURE.
**Recovery**: User can inspect step_results to identify failure. Failed steps can be retried individually or the entire pipeline re-run.

### Error Scenario 4: Storage Provider Unavailable

**Condition**: The configured storage provider is unreachable during data read/write
**Response**: StorageManager operations fail with timeout. ComputeManager-dispatched job retries with backoff. If persistent, job fails.
**Recovery**: CleanupEngine handles any partial writes. ObservabilityManager fires alert for storage health. Operations team investigates. Provider can be swapped if needed.

### Error Scenario 5: Auth Provider Failure

**Condition**: The configured auth provider is unreachable or token validation fails
**Response**: API Gateway returns HTTP 401 (invalid token) or HTTP 503 (auth provider unreachable). No job processing occurs.
**Recovery**: Client refreshes token and retries. If auth provider is down, cached token validation may be used for short grace period (configurable per provider).

### Error Scenario 6: Cleanup Engine Partial Failure

**Condition**: StorageManager cleanup succeeds but ComputeManager resource release fails (or vice versa)
**Response**: CleanupResult.success = False, cleanup_status = "partial", errors logged via ObservabilityManager.
**Recovery**: Scheduled cleanup retry job picks up partial cleanups. ObservabilityManager fires alert for cleanup failures.

### Error Scenario 7: Provider Not Found

**Condition**: Configuration references a provider name that is not registered in ProviderRegistry
**Response**: `ProviderNotFoundError` raised at startup with list of available providers for that type. Application fails to start with clear error message.
**Recovery**: Fix configuration to reference a valid provider name. Check `ProviderRegistry.get_available(type)` for options.

### Error Scenario 8: Provider Initialization Failure

**Condition**: Provider is registered but fails to initialize (bad credentials, unreachable endpoint, etc.)
**Response**: `ProviderInitializationError` raised with provider-specific error details. Application fails to start or manager reports unhealthy.
**Recovery**: Fix provider configuration (credentials, endpoints). Check provider health_check(). Review ObservabilityManager logs for initialization errors.


## Testing Strategy

### Unit Testing Approach

- Test all service methods in isolation with mocked manager dependencies
- Test ProviderRegistry registration, resolution, caching, and error handling
- Test each Manager's delegation to its provider (verify all calls forwarded correctly)
- Test Django serializer validation for all API endpoints
- Test DAG resolution algorithm with various graph topologies (linear, diamond, wide, deep)
- Test job state machine transitions (valid and invalid)
- Test workspace isolation in all query methods
- Test provider configuration parsing and validation
- Coverage goal: 90%+ for core services and managers, 80%+ for API views

### Property-Based Testing Approach

**Property Test Library**: Hypothesis (Python)

- **DAG Resolution**: For any valid DAG, `resolve_pipeline_dag` produces layers covering all nodes with correct ordering
- **Job State Machine**: For any sequence of status transitions, only valid transitions succeed
- **Workspace Isolation**: For any generated workspace/user combination, cross-workspace access is denied
- **Serializer Validation**: For any generated input data, serializers correctly accept valid data and reject invalid data
- **Provider Contract**: For any provider implementing an interface, all interface methods are callable and return expected types
- **Provider Swap Equivalence**: For any two providers of the same type, given the same inputs, Manager methods produce equivalent observable results

### Integration Testing Approach

- Test full job submission flow: API → AuthManager → Database → WorkflowManager → ComputeManager → StorageManager → CleanupEngine
- Test each provider implementation against its real backend (containerized where possible)
- Test provider swapping: run the same integration test suite with different provider configurations
- Test data source connection testing with containerized databases (PostgreSQL, MySQL)
- Test pipeline execution with multi-step DAGs
- Use Docker Compose for local integration test environment with default providers
- Test health_check() for each provider implementation

### Provider-Specific Testing

- Each provider implementation has its own test suite validating the provider interface contract
- Mock providers available for all types (for unit testing services that depend on managers)
- Provider conformance test suite: a shared set of tests that every provider of a given type must pass

## Performance Considerations

- **Database Indexing**: Composite indexes on (workspace_id, status) and (workspace_id, job_type, status) for efficient job listing. Database backend selected via Django ORM configuration.
- **Connection Pooling**: Database connection pooling via pgbouncer (PostgreSQL) or equivalent. Provider clients reuse connections where supported.
- **Async Operations**: Job submission returns immediately (202 Accepted); execution is async via WorkflowManager
- **Pagination**: All list endpoints use cursor-based or offset pagination (default 50, max 200)
- **Caching**: ConfigManager values cached locally with TTL. AuthManager token validation results cached briefly. ProviderRegistry caches provider instances.
- **Bulk Operations**: StorageManager.delete_prefix for batch cleanup instead of individual deletes
- **Task Queue Routing**: Separate workflow task queues per job type to prevent resource contention
- **Provider Instance Caching**: ProviderRegistry caches initialized provider instances to avoid repeated initialization overhead

## Security Considerations

- **Authentication**: All endpoints require a valid token verified via AuthManager (except health checks)
- **Authorization**: RBAC enforced at API layer via AuthManager; workspace-scoped permissions
- **Credential Storage**: Data source credentials encrypted and stored via ConfigManager, never in the database or logs
- **Input Validation**: All inputs validated via Django serializers before processing
- **SQL Injection**: Prevented by Django ORM parameterized queries (regardless of database backend)
- **Rate Limiting**: API rate limiting per user/workspace via Django middleware
- **Audit Trail**: All mutating operations logged to immutable audit table
- **Network Security**: Internal services communicate over private network; StorageManager presigned URLs have short TTL
- **Secret Management**: ConfigManager secrets encrypted at rest; application-level encryption for credentials
- **Provider Credentials**: Provider-specific credentials (API tokens, access keys) loaded from environment variables, never hardcoded

## Dependencies

| Dependency | Purpose | Version Constraint |
|---|---|---|
| Django | API Gateway, ORM, serializers | 5.x |
| djangorestframework | REST API framework | 3.15+ |
| drf-spectacular | OpenAPI 3.0+ schema generation for DRF | 0.27+ |
| django-cors-headers | CORS middleware for cross-origin frontend access | 4.x |
| psycopg2-binary | PostgreSQL driver (when using PostgreSQL) | 2.9+ |
| mysqlclient | MySQL driver (when using MySQL) | 2.2+ |
| temporalio | Temporal Python SDK (when using Temporal provider) | 1.x |
| celery | Celery task queue (when using Celery provider) | 5.x |
| minio | MinIO Python client (when using MinIO provider) | 7.x |
| boto3 | AWS SDK (when using AWS providers: S3, ECS, Parameter Store, CloudWatch, X-Ray) | 1.x |
| azure-storage-blob | Azure Blob Storage SDK (when using Azure storage provider) | 12.x |
| azure-appconfiguration | Azure App Configuration SDK (when using Azure config provider) | 1.x |
| google-cloud-storage | GCS SDK (when using GCS provider) | 2.x |
| etcd3 | etcd Python client (when using etcd provider) | 0.12+ |
| python-consul2 | Consul client (when using Consul provider) | 0.1+ |
| redis | Redis client (when using Redis config provider) | 5.x |
| python-keycloak | Keycloak integration (when using Keycloak provider) | Latest |
| auth0-python | Auth0 SDK (when using Auth0 provider) | Latest |
| python-digitalocean | DO API client (when using DO Droplet provider) | Latest |
| kubernetes | K8s Python client (when using Kubernetes provider) | Latest |
| docker | Docker SDK (when using LocalDocker provider) | Latest |
| prometheus-client | Metrics export (when using Prometheus provider) | Latest |
| datadog | Datadog SDK (when using Datadog provider) | Latest |
| opentelemetry-api | OpenTelemetry base (for Jaeger/Tempo trace providers) | Latest |
| gunicorn | WSGI server | 22+ |
| pytest / hypothesis | Testing | Latest |
| docker-compose | Local dev environment | Latest |

Note: Only the dependencies for the configured providers need to be installed. The base system requires Django, djangorestframework, and gunicorn. All provider-specific dependencies are optional and loaded only when the corresponding provider is configured.

## Implementation Scope

The initial implementation will build the full Manager/Provider abstraction layer and implement only the default providers listed below. The architecture supports adding new providers in the future without code changes to the core system.

| Manager | Default Provider | Backend |
|---|---|---|
| StorageManager | `MinIOStorageProvider` | MinIO |
| ConfigManager | `EtcdConfigProvider` | etcd |
| DatabaseManager | Django ORM with PostgreSQL backend | PostgreSQL |
| WorkflowManager | `TemporalWorkflowProvider` | Temporal |
| AuthManager | `KeycloakAuthProvider` | Keycloak |
| ObservabilityManager (metrics) | `PrometheusMetricsProvider` | Prometheus |
| ObservabilityManager (logs) | `LokiLogProvider` | Loki |
| ObservabilityManager (traces) | `TempoTraceProvider` | Tempo |
| Visualization | Grafana + Alloy | Grafana + Alloy |
| ComputeManager | `LocalDockerProvider` | Local Docker |

Future providers (AWS S3, Azure Blob, Consul, Celery, Auth0, Cognito, Datadog, ELK, Jaeger, Kubernetes, AWS ECS, etc.) will be added as separate implementation phases.
