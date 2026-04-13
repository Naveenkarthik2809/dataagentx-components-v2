# Design Document: Backend POC (DataAgentX)

## Overview

This design covers the Backend POC of DataAgentX — a scoped proof-of-concept that establishes the Django project foundation with the Manager/Provider architecture fully scaffolded. The POC delivers:

- **Fully implemented**: ProviderRegistry, BaseProvider, KeycloakAuthProvider, Auth middleware, health check endpoints, CORS configuration, API versioning, standardized ResponseEnvelope, OpenAPI docs, Workspace/WorkspaceMember models
- **Interface-only (abstract contracts)**: StorageManager/Provider, ConfigManager/Provider, WorkflowManager/Provider, ObservabilityManager/Providers, ComputeManager/Provider, RuntimeEngineManager/Provider

The entire stack runs via a single root-level `docker-compose.yml` with active services (Django, PostgreSQL, Keycloak, Next.js frontend) and commented-out services (MinIO, etcd, Temporal, Prometheus, Loki, Tempo, Grafana+Alloy) ready for future activation.

This design is a subset of the full platform design at `backend/.kiro/specs/data-management-platform-backend/design.md`. All code patterns, interface signatures, and architectural decisions align with that document.

## Architecture

### High-Level System Architecture (POC)

```mermaid
graph TD
    Client[Next.js Frontend :3000] -->|REST /api/v1/| APIGW[Django API Gateway :8000]

    APIGW -->|AuthManager| KC[KeycloakAuthProvider]
    KC -->|JWKS / Token| KCS[Keycloak Server :8080]
    APIGW -->|Django ORM| PG[(PostgreSQL :5432)]

    subgraph Active in POC
        APIGW
        KC
        KCS
        PG
        Client
    end

    subgraph Interface Only - Commented Out in Compose
        SM[StorageManager → StorageProvider]
        CM[ConfigManager → ConfigProvider]
        WM[WorkflowManager → WorkflowProvider]
        OM[ObservabilityManager → Metrics/Log/Trace Providers]
        COM[ComputeManager → ComputeProvider]
        REM[RuntimeEngineManager → RuntimeEngineProvider]
    end

    APIGW -.->|interface defined| SM
    APIGW -.->|interface defined| CM
    APIGW -.->|interface defined| WM
    APIGW -.->|interface defined| OM
    APIGW -.->|interface defined| COM
    APIGW -.->|interface defined| REM

    subgraph Provider Registry
        PR[ProviderRegistry Singleton]
        PR -->|resolves| KC
        PR -.->|will resolve| SM
        PR -.->|will resolve| CM
        PR -.->|will resolve| WM
        PR -.->|will resolve| OM
        PR -.->|will resolve| COM
        PR -.->|will resolve| REM
    end
```

### Manager/Provider Architecture

All infrastructure concerns are abstracted behind a Manager/Provider pattern. Each Manager is a facade that delegates to a pluggable Provider resolved at runtime by the ProviderRegistry. In this POC, only `AuthManager → KeycloakAuthProvider` is fully implemented. All other Manager/Provider pairs are defined as abstract interfaces.

```mermaid
graph TD
    subgraph Fully Implemented
        AUM[AuthManager] --> KCP[KeycloakAuthProvider]
        PReg[ProviderRegistry] --> AUM
    end

    subgraph Interface Only
        SM[StorageManager] -.-> SP[StorageProvider ABC]
        CM[ConfigManager] -.-> CP[ConfigProvider ABC]
        WM[WorkflowManager] -.-> WP[WorkflowProvider ABC]
        OM[ObservabilityManager] -.-> MP[MetricsProvider ABC]
        OM -.-> LP[LogProvider ABC]
        OM -.-> TP[TraceProvider ABC]
        COM[ComputeManager] -.-> COP[ComputeProvider ABC]
        REM[RuntimeEngineManager] -.-> REP[RuntimeEngineProvider ABC]
    end
```

### Docker Compose Service Architecture

```mermaid
graph LR
    subgraph Active Services
        DJ[django :8000]
        FE[frontend :3000]
        PG[postgres :5432]
        KC[keycloak :8080]
    end

    subgraph Commented Out
        MINIO[minio :9000/:9001]
        ETCD[etcd :2379]
        TEMP[temporal :7233]
        TEMPUI[temporal-ui :8088]
        PROM[prometheus :9090]
        LOKI[loki :3100]
        TEMPO[tempo :3200]
        GRAF[grafana :3001]
        ALLOY[alloy :12345]
    end

    FE -->|API calls| DJ
    DJ -->|ORM| PG
    DJ -->|JWKS/tokens| KC
    KC -->|user store| PG
```

## Components and Interfaces

### Component 1: ProviderRegistry & BaseProvider (Fully Implemented)

**Purpose**: Central singleton registry for resolving provider implementations at runtime. All providers extend BaseProvider.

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


class ProviderNotFoundError(Exception):
    """Raised when a requested provider is not registered."""

    def __init__(self, provider_type: str, provider_name: str, available: list[str]):
        self.provider_type = provider_type
        self.provider_name = provider_name
        self.available = available
        super().__init__(
            f"Provider '{provider_name}' not found for type '{provider_type}'. "
            f"Available: {available}"
        )


class ProviderInitializationError(Exception):
    """Raised when a provider fails to initialize."""

    def __init__(self, provider_type: str, provider_name: str, cause: Exception):
        self.provider_type = provider_type
        self.provider_name = provider_name
        self.cause = cause
        super().__init__(
            f"Failed to initialize provider '{provider_name}' "
            f"for type '{provider_type}': {cause}"
        )


class ProviderRegistry:
    """
    Singleton registry that maps provider types to implementations.
    Providers are registered at startup and resolved by managers at runtime.
    Instances are cached by (type, name) for reuse.
    """
    _providers: dict[str, dict[str, Type[BaseProvider]]] = {}
    _instances: dict[str, BaseProvider] = {}

    @classmethod
    def register(cls, provider_type: str, name: str, provider_class: Type[BaseProvider]) -> None:
        """Register a provider class under a type and name."""
        if provider_type not in cls._providers:
            cls._providers[provider_type] = {}
        cls._providers[provider_type][name] = provider_class

    @classmethod
    def resolve(cls, provider_type: str, config: dict[str, Any]) -> BaseProvider:
        """
        Resolve and return the configured provider for a given type.

        Reads 'provider' key from config to determine which implementation.
        Caches instances by (type, name) — same type+name always returns same instance.

        Preconditions:
          - config contains a 'provider' key with a string value
          - The named provider is registered for the given type

        Postconditions:
          - Returns an initialized BaseProvider instance
          - Instance is cached: subsequent calls with same type+name return same object
          - Raises ProviderNotFoundError if provider name not registered
          - Raises ProviderInitializationError if initialize() fails
        """
        provider_name = config.get("provider", "")
        cache_key = f"{provider_type}:{provider_name}"

        if cache_key in cls._instances:
            return cls._instances[cache_key]

        type_providers = cls._providers.get(provider_type, {})
        if provider_name not in type_providers:
            raise ProviderNotFoundError(
                provider_type, provider_name, list(type_providers.keys())
            )

        provider_class = type_providers[provider_name]
        instance = provider_class()

        try:
            provider_config = config.get(provider_name, {})
            instance.initialize(provider_config)
        except Exception as e:
            raise ProviderInitializationError(provider_type, provider_name, e)

        cls._instances[cache_key] = instance
        return instance

    @classmethod
    def get_available(cls, provider_type: str) -> list[str]:
        """List all registered provider names for a type."""
        return list(cls._providers.get(provider_type, {}).keys())

    @classmethod
    def reset(cls) -> None:
        """Reset registry — clears all cached instances and registrations. For testing."""
        cls._providers.clear()
        cls._instances.clear()
```


### Component 2: AuthManager & AuthProvider (Fully Implemented)

**Purpose**: Manages authentication, token validation, and RBAC authorization. The KeycloakAuthProvider is the only fully implemented provider in this POC.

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

#### KeycloakAuthProvider (Fully Implemented)

```python
# core/auth/providers/keycloak.py
import jwt
import requests
import threading
from datetime import datetime, timedelta
from core.auth.provider import AuthProvider, UserContext


class KeycloakAuthProvider(AuthProvider):
    """
    Concrete AuthProvider that validates JWT tokens via Keycloak's JWKS endpoint.
    Implements JWKS key caching with automatic refresh on unknown key ID.
    """

    def __init__(self):
        self._server_url: str = ""
        self._realm: str = ""
        self._client_id: str = ""
        self._client_secret: str = ""
        self._jwks_cache: dict = {}
        self._jwks_cache_expiry: datetime | None = None
        self._jwks_lock = threading.Lock()
        self._jwks_cache_ttl = timedelta(hours=1)

    def initialize(self, config: dict) -> None:
        """
        Initialize with Keycloak connection config.
        Config keys: server_url, realm, client_id, client_secret
        """
        self._server_url = config["server_url"]
        self._realm = config["realm"]
        self._client_id = config["client_id"]
        self._client_secret = config.get("client_secret", "")

    def health_check(self) -> bool:
        """Verify connectivity to Keycloak server."""
        try:
            url = f"{self._server_url}/realms/{self._realm}"
            resp = requests.get(url, timeout=5)
            return resp.status_code == 200
        except Exception:
            return False

    def shutdown(self) -> None:
        """Clear cached JWKS keys."""
        self._jwks_cache.clear()
        self._jwks_cache_expiry = None

    def validate_token(self, token: str) -> UserContext:
        """
        Validate JWT token against Keycloak's JWKS endpoint.

        Preconditions:
          - token is a non-empty string (JWT format)
          - Keycloak server is reachable

        Postconditions:
          - Returns UserContext with user_id, workspace_id, roles, permissions
          - Raises jwt.ExpiredSignatureError if token is expired
          - Raises jwt.InvalidTokenError if token signature is invalid
          - Refreshes JWKS cache if key ID not found (one retry)
        """
        # Decode header to get key ID
        unverified_header = jwt.get_unverified_header(token)
        kid = unverified_header.get("kid")

        # Get signing key from JWKS cache
        signing_key = self._get_signing_key(kid)
        if signing_key is None:
            # Key not in cache — refresh and retry once
            self._refresh_jwks_cache()
            signing_key = self._get_signing_key(kid)
            if signing_key is None:
                raise jwt.InvalidTokenError(f"Unknown key ID: {kid}")

        # Decode and validate token
        payload = jwt.decode(
            token,
            signing_key,
            algorithms=["RS256"],
            audience=self._client_id,
            issuer=f"{self._server_url}/realms/{self._realm}",
        )

        # Extract user context from Keycloak token claims
        realm_access = payload.get("realm_access", {})
        resource_access = payload.get("resource_access", {})
        client_roles = resource_access.get(self._client_id, {}).get("roles", [])

        return UserContext(
            user_id=payload["sub"],
            workspace_id=payload.get("workspace_id", ""),
            roles=realm_access.get("roles", []),
            permissions=client_roles,
        )

    def check_permission(self, user_ctx: UserContext, resource: str, action: str) -> bool:
        """Check RBAC permission based on roles/permissions in UserContext."""
        permission_string = f"{resource}:{action}"
        # Admin role has all permissions
        if "admin" in user_ctx.roles:
            return True
        return permission_string in user_ctx.permissions

    def get_workspace_roles(self, user_id: str, workspace_id: str) -> list[str]:
        """Query WorkspaceMember model for user's roles in workspace."""
        from workspaces.models import WorkspaceMember
        members = WorkspaceMember.objects.filter(
            user_id=user_id, workspace_id=workspace_id
        )
        return [m.role for m in members]

    def refresh_token(self, refresh_token: str) -> str:
        """Exchange refresh token for new access token via Keycloak token endpoint."""
        url = f"{self._server_url}/realms/{self._realm}/protocol/openid-connect/token"
        resp = requests.post(url, data={
            "grant_type": "refresh_token",
            "refresh_token": refresh_token,
            "client_id": self._client_id,
            "client_secret": self._client_secret,
        }, timeout=10)
        resp.raise_for_status()
        return resp.json()["access_token"]

    def revoke_token(self, token: str) -> None:
        """Revoke token via Keycloak's revocation endpoint."""
        url = f"{self._server_url}/realms/{self._realm}/protocol/openid-connect/revoke"
        requests.post(url, data={
            "token": token,
            "client_id": self._client_id,
            "client_secret": self._client_secret,
        }, timeout=10)

    def _get_signing_key(self, kid: str) -> bytes | None:
        """Get signing key from JWKS cache by key ID."""
        self._ensure_jwks_cache()
        return self._jwks_cache.get(kid)

    def _ensure_jwks_cache(self) -> None:
        """Populate JWKS cache if empty or expired."""
        now = datetime.utcnow()
        if self._jwks_cache and self._jwks_cache_expiry and now < self._jwks_cache_expiry:
            return
        self._refresh_jwks_cache()

    def _refresh_jwks_cache(self) -> None:
        """Fetch JWKS from Keycloak and rebuild cache."""
        with self._jwks_lock:
            url = (
                f"{self._server_url}/realms/{self._realm}"
                f"/protocol/openid-connect/certs"
            )
            resp = requests.get(url, timeout=10)
            resp.raise_for_status()
            jwks = resp.json()

            self._jwks_cache.clear()
            for key_data in jwks.get("keys", []):
                kid = key_data["kid"]
                public_key = jwt.algorithms.RSAAlgorithm.from_jwk(key_data)
                self._jwks_cache[kid] = public_key

            self._jwks_cache_expiry = datetime.utcnow() + self._jwks_cache_ttl
```

### Component 3: Authentication Middleware (Fully Implemented)

**Purpose**: Django middleware that enforces token validation on all protected endpoints.

```python
# core/middleware/auth.py
import json
from django.http import JsonResponse
from core.auth.manager import AuthManager


class AuthenticationMiddleware:
    """
    Intercepts all requests and validates Bearer token via AuthManager.
    Attaches UserContext to request on success.
    """

    EXEMPT_PATHS = [
        "/health/live",
        "/health/ready",
        "/api/docs/",
        "/api/schema/",
    ]

    def __init__(self, get_response):
        self.get_response = get_response
        self._auth_manager: AuthManager | None = None

    def _get_auth_manager(self) -> AuthManager:
        """Lazy-load AuthManager from provider config."""
        if self._auth_manager is None:
            from django.conf import settings
            self._auth_manager = AuthManager.from_config(
                settings.PROVIDER_CONFIG["auth"]
            )
        return self._auth_manager

    def __call__(self, request):
        """
        Process incoming request.

        Preconditions:
          - request is a valid Django HttpRequest

        Postconditions:
          - If path is exempt: request proceeds without auth check
          - If valid Bearer token: request.user_context is set, request proceeds
          - If missing/invalid token: returns 401 JSON response
          - If auth service unreachable: returns 503 JSON response
        """
        # Check exempt paths
        if self._is_exempt(request.path):
            return self.get_response(request)

        # Extract Bearer token
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if not auth_header.startswith("Bearer "):
            return self._error_response(401, "Missing or invalid Authorization header")

        token = auth_header[7:]  # Strip "Bearer "

        try:
            auth_manager = self._get_auth_manager()
            user_context = auth_manager.validate_token(token)
            request.user_context = user_context
        except Exception as e:
            if self._is_service_unavailable(e):
                return self._error_response(503, "Authentication service unavailable")
            return self._error_response(401, f"Invalid token: {e}")

        return self.get_response(request)

    def _is_exempt(self, path: str) -> bool:
        """Check if path is exempt from authentication."""
        return any(path.startswith(exempt) for exempt in self.EXEMPT_PATHS)

    def _is_service_unavailable(self, error: Exception) -> bool:
        """Determine if error indicates auth service is unreachable."""
        import requests as req_lib
        return isinstance(error, (req_lib.ConnectionError, req_lib.Timeout))

    def _error_response(self, status_code: int, message: str) -> JsonResponse:
        """Return standardized error response."""
        return JsonResponse(
            {
                "success": False,
                "data": None,
                "message": message,
                "metadata": None,
            },
            status=status_code,
        )
```

### Component 4: ResponseEnvelope (Fully Implemented)

**Purpose**: Standardized API response wrapper so all views produce consistent output.

```python
# core/api/response.py
from rest_framework.renderers import JSONRenderer


class ResponseEnvelope:
    """Utility for building standardized API responses."""

    @staticmethod
    def success(data=None, message="Success", metadata=None, status_code=200):
        return {
            "success": True,
            "data": data,
            "message": message,
            "metadata": metadata,
        }, status_code

    @staticmethod
    def error(message="Error", data=None, metadata=None, status_code=400):
        return {
            "success": False,
            "data": data,
            "message": message,
            "metadata": metadata,
        }, status_code


class EnvelopeRenderer(JSONRenderer):
    """
    DRF renderer that wraps all responses in the standardized envelope.
    Applied globally via REST_FRAMEWORK settings so no per-view boilerplate.
    """

    def render(self, data, accepted_media_type=None, renderer_context=None):
        response = renderer_context.get("response") if renderer_context else None

        # If data is already enveloped, pass through
        if isinstance(data, dict) and "success" in data:
            return super().render(data, accepted_media_type, renderer_context)

        # Wrap in envelope
        status_code = response.status_code if response else 200
        envelope = {
            "success": 200 <= status_code < 400,
            "data": data,
            "message": "Success" if 200 <= status_code < 400 else "Error",
            "metadata": None,
        }
        return super().render(envelope, accepted_media_type, renderer_context)
```

### Component 5: Health Check Views (Fully Implemented)

**Purpose**: Liveness and readiness endpoints for Docker health checks and load balancers.

```python
# core/health/views.py
from django.http import JsonResponse
from django.conf import settings


def health_live(request):
    """
    GET /health/live
    Returns 200 if Django process is running. No dependency checks.
    No authentication required.
    """
    return JsonResponse({
        "success": True,
        "data": {"status": "alive"},
        "message": "Service is running",
        "metadata": None,
    })


def health_ready(request):
    """
    GET /health/ready
    Aggregates health_check() from all initialized managers.
    Returns 200 if all healthy, 503 if any unhealthy.
    No authentication required.
    """
    provider_health = {}
    all_healthy = True

    # Check each manager that has been initialized
    manager_configs = {
        "auth": settings.PROVIDER_CONFIG.get("auth"),
    }

    for manager_name, config in manager_configs.items():
        if config is None:
            continue
        try:
            if manager_name == "auth":
                from core.auth.manager import AuthManager
                manager = AuthManager.from_config(config)
                healthy = manager.health_check()
            else:
                healthy = True  # Interface-only managers default to healthy
            provider_health[manager_name] = healthy
            if not healthy:
                all_healthy = False
        except Exception:
            provider_health[manager_name] = False
            all_healthy = False

    status_code = 200 if all_healthy else 503
    return JsonResponse(
        {
            "success": all_healthy,
            "data": {"providers": provider_health},
            "message": "All providers healthy" if all_healthy else "Some providers unhealthy",
            "metadata": None,
        },
        status=status_code,
    )
```

### Component 6: StorageManager & StorageProvider (Interface Only)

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
               metadata: dict | None = None) -> StorageObject: ...

    @abstractmethod
    def download(self, bucket: str, key: str) -> IOBase: ...

    @abstractmethod
    def delete(self, bucket: str, key: str) -> None: ...

    @abstractmethod
    def list_objects(self, bucket: str, prefix: str) -> list[StorageObject]: ...

    @abstractmethod
    def generate_presigned_url(self, bucket: str, key: str,
                                expires_seconds: int = 3600) -> str: ...

    @abstractmethod
    def delete_prefix(self, bucket: str, prefix: str) -> int: ...

    @abstractmethod
    def ensure_bucket(self, bucket: str) -> None: ...


# core/storage/manager.py
class StorageManager:
    """Facade that delegates to the active StorageProvider."""

    def __init__(self, provider: StorageProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "StorageManager":
        provider = ProviderRegistry.resolve("storage", config)
        return cls(provider)

    def upload(self, bucket, key, data, **kwargs) -> StorageObject:
        return self._provider.upload(bucket, key, data, **kwargs)

    def download(self, bucket, key) -> IOBase:
        return self._provider.download(bucket, key)

    def delete(self, bucket, key) -> None:
        self._provider.delete(bucket, key)

    def list_objects(self, bucket, prefix) -> list[StorageObject]:
        return self._provider.list_objects(bucket, prefix)

    def generate_presigned_url(self, bucket, key, expires_seconds=3600) -> str:
        return self._provider.generate_presigned_url(bucket, key, expires_seconds)

    def delete_prefix(self, bucket, prefix) -> int:
        return self._provider.delete_prefix(bucket, prefix)

    def ensure_bucket(self, bucket) -> None:
        self._provider.ensure_bucket(bucket)

    def health_check(self) -> bool:
        return self._provider.health_check()
```

### Component 7: ConfigManager & ConfigProvider (Interface Only)

```python
# core/config/provider.py
from abc import abstractmethod
from contextlib import contextmanager
from typing import Any, Callable, Generator
from core.providers.base import BaseProvider


class ConfigProvider(BaseProvider):
    """Abstract interface for config/state store backends."""

    @abstractmethod
    def get(self, key: str) -> Any: ...

    @abstractmethod
    def set(self, key: str, value: Any, ttl: int | None = None) -> None: ...

    @abstractmethod
    def delete(self, key: str) -> None: ...

    @abstractmethod
    def watch(self, key_prefix: str, callback: Callable) -> None: ...

    @abstractmethod
    @contextmanager
    def distributed_lock(self, lock_name: str, ttl: int = 30) -> Generator[bool, None, None]: ...

    @abstractmethod
    def store_secret(self, key: str, encrypted_value: str) -> None: ...

    @abstractmethod
    def get_secret(self, key: str) -> str: ...


# core/config/manager.py
class ConfigManager:
    """Facade that delegates to the active ConfigProvider."""

    def __init__(self, provider: ConfigProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "ConfigManager":
        provider = ProviderRegistry.resolve("config", config)
        return cls(provider)

    def get(self, key): return self._provider.get(key)
    def set(self, key, value, ttl=None): self._provider.set(key, value, ttl)
    def delete(self, key): self._provider.delete(key)
    def watch(self, key_prefix, callback): self._provider.watch(key_prefix, callback)

    @contextmanager
    def distributed_lock(self, lock_name, ttl=30):
        with self._provider.distributed_lock(lock_name, ttl) as acquired:
            yield acquired

    def store_secret(self, key, encrypted_value): self._provider.store_secret(key, encrypted_value)
    def get_secret(self, key): return self._provider.get_secret(key)
    def health_check(self) -> bool: return self._provider.health_check()
```

### Component 8: WorkflowManager & WorkflowProvider (Interface Only)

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
    async def start_workflow(self, config: WorkflowConfig) -> WorkflowRun: ...

    @abstractmethod
    async def cancel_workflow(self, workflow_id: str) -> None: ...

    @abstractmethod
    async def get_workflow_status(self, workflow_id: str) -> WorkflowRun: ...

    @abstractmethod
    async def signal_workflow(self, workflow_id: str, signal: str, data: Any) -> None: ...

    @abstractmethod
    async def schedule_workflow(self, config: WorkflowConfig, cron: str) -> WorkflowRun: ...


# core/workflows/manager.py
class WorkflowManager:
    """Facade that delegates to the active WorkflowProvider."""

    def __init__(self, provider: WorkflowProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "WorkflowManager":
        provider = ProviderRegistry.resolve("workflow", config)
        return cls(provider)

    async def start_workflow(self, config): return await self._provider.start_workflow(config)
    async def cancel_workflow(self, wf_id): await self._provider.cancel_workflow(wf_id)
    async def get_workflow_status(self, wf_id): return await self._provider.get_workflow_status(wf_id)
    async def signal_workflow(self, wf_id, signal, data): await self._provider.signal_workflow(wf_id, signal, data)
    async def schedule_workflow(self, config, cron): return await self._provider.schedule_workflow(config, cron)
    def health_check(self) -> bool: return self._provider.health_check()
```

### Component 9: ObservabilityManager & Providers (Interface Only)

```python
# core/observability/providers.py
from abc import abstractmethod
from typing import Any
from core.providers.base import BaseProvider


class MetricsProvider(BaseProvider):
    @abstractmethod
    def increment_counter(self, name: str, value: float = 1, labels: dict[str, str] | None = None) -> None: ...
    @abstractmethod
    def set_gauge(self, name: str, value: float, labels: dict[str, str] | None = None) -> None: ...
    @abstractmethod
    def observe_histogram(self, name: str, value: float, labels: dict[str, str] | None = None) -> None: ...


class LogProvider(BaseProvider):
    @abstractmethod
    def log_structured(self, level: str, event: str, data: dict[str, Any]) -> None: ...


class TraceProvider(BaseProvider):
    @abstractmethod
    def start_span(self, name: str, parent_span: Any | None = None, attributes: dict[str, str] | None = None) -> Any: ...
    @abstractmethod
    def end_span(self, span: Any, status: str = "ok") -> None: ...
    @abstractmethod
    def inject_context(self, headers: dict) -> dict: ...
    @abstractmethod
    def extract_context(self, headers: dict) -> Any: ...


# core/observability/manager.py
class ObservabilityManager:
    """Composite manager holding metrics, log, and trace providers."""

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

### Component 10: ComputeManager & ComputeProvider (Interface Only)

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
    @abstractmethod
    def provision(self, job_id: UUID, resource_spec: dict) -> ComputeResource: ...
    @abstractmethod
    def execute(self, resource: ComputeResource, task: dict) -> dict: ...
    @abstractmethod
    def get_status(self, resource_id: str) -> ComputeResource: ...
    @abstractmethod
    def release(self, resource_id: str) -> None: ...
    @abstractmethod
    def list_resources(self, job_id: UUID | None = None) -> list[ComputeResource]: ...


# core/compute/manager.py
class ComputeManager:
    """Facade that delegates to the active ComputeProvider."""

    def __init__(self, provider: ComputeProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "ComputeManager":
        provider = ProviderRegistry.resolve("compute", config)
        return cls(provider)

    def provision(self, job_id, resource_spec): return self._provider.provision(job_id, resource_spec)
    def execute(self, resource, task): return self._provider.execute(resource, task)
    def get_status(self, resource_id): return self._provider.get_status(resource_id)
    def release(self, resource_id): self._provider.release(resource_id)

    def release_resources(self, job_id: UUID) -> list[str]:
        resources = self._provider.list_resources(job_id)
        released = []
        for r in resources:
            self._provider.release(r.resource_id)
            released.append(r.resource_id)
        return released

    def health_check(self) -> bool: return self._provider.health_check()
```

### Component 11: RuntimeEngineManager & RuntimeEngineProvider (Interface Only)

```python
# core/runtime_engine/provider.py
from abc import abstractmethod
from typing import Any
from core.providers.base import BaseProvider


class RuntimeEngineProvider(BaseProvider):
    """Abstract interface for data processing engine backends (Polars, DuckDB, Pandas, Spark)."""

    @abstractmethod
    def execute_query(self, query: str, params: dict[str, Any] | None = None) -> Any: ...

    @abstractmethod
    def transform_data(self, input_data: Any, transformation_config: dict) -> Any: ...

    @abstractmethod
    def read_data(self, source_config: dict) -> Any: ...

    @abstractmethod
    def write_data(self, data: Any, destination_config: dict) -> None: ...


# core/runtime_engine/manager.py
class RuntimeEngineManager:
    """Facade that resolves and delegates to RuntimeEngineProvider instances."""

    def resolve_engine(self, engine_name: str | None = None) -> RuntimeEngineProvider:
        """Resolve engine by name. Defaults to 'polars' if not specified."""
        from django.conf import settings
        config = settings.PROVIDER_CONFIG.get("runtime_engine", {})
        if engine_name:
            config = {**config, "provider": engine_name}
        return ProviderRegistry.resolve("runtime_engine", config)

    def health_check(self) -> bool:
        try:
            engine = self.resolve_engine()
            return engine.health_check()
        except Exception:
            return False
```

### Component 12: Django Project Structure

```
backend/
├── Dockerfile
├── requirements.txt
├── manage.py
├── entrypoint.sh                    # migrate + gunicorn startup
├── config/
│   ├── __init__.py
│   ├── settings.py                  # Django settings with PROVIDER_CONFIG
│   ├── urls.py                      # Root URL conf with /api/v1/ prefix
│   └── wsgi.py
├── core/
│   ├── __init__.py
│   ├── apps.py                      # AppConfig.ready() calls register_all_providers()
│   ├── providers/
│   │   ├── __init__.py
│   │   ├── base.py                  # BaseProvider, ProviderRegistry, errors
│   │   └── registry_setup.py        # register_all_providers()
│   ├── auth/
│   │   ├── __init__.py
│   │   ├── provider.py              # AuthProvider ABC, UserContext
│   │   ├── manager.py               # AuthManager facade
│   │   └── providers/
│   │       └── keycloak.py          # KeycloakAuthProvider (implemented)
│   ├── storage/
│   │   ├── __init__.py
│   │   ├── provider.py              # StorageProvider ABC, StorageObject
│   │   └── manager.py               # StorageManager facade
│   ├── config_provider/
│   │   ├── __init__.py
│   │   ├── provider.py              # ConfigProvider ABC
│   │   └── manager.py               # ConfigManager facade
│   ├── workflows/
│   │   ├── __init__.py
│   │   ├── provider.py              # WorkflowProvider ABC, dataclasses
│   │   └── manager.py               # WorkflowManager facade
│   ├── observability/
│   │   ├── __init__.py
│   │   ├── providers.py             # MetricsProvider, LogProvider, TraceProvider ABCs
│   │   └── manager.py               # ObservabilityManager composite
│   ├── compute/
│   │   ├── __init__.py
│   │   ├── provider.py              # ComputeProvider ABC, ComputeResource
│   │   └── manager.py               # ComputeManager facade
│   ├── runtime_engine/
│   │   ├── __init__.py
│   │   ├── provider.py              # RuntimeEngineProvider ABC
│   │   └── manager.py               # RuntimeEngineManager facade
│   ├── middleware/
│   │   ├── __init__.py
│   │   └── auth.py                  # AuthenticationMiddleware
│   ├── api/
│   │   ├── __init__.py
│   │   └── response.py              # ResponseEnvelope, EnvelopeRenderer
│   └── health/
│       ├── __init__.py
│       ├── views.py                 # health_live, health_ready
│       └── urls.py
├── workspaces/
│   ├── __init__.py
│   ├── apps.py
│   ├── models.py                    # Workspace, WorkspaceMember
│   ├── serializers.py
│   ├── admin.py
│   ├── urls.py
│   └── migrations/
├── data/                            # Stub app
│   ├── __init__.py
│   ├── apps.py
│   ├── models.py
│   ├── views.py
│   ├── serializers.py
│   └── urls.py
├── pipelines/                       # Stub app
│   └── ... (same structure)
├── models_app/                      # Stub app
│   └── ...
├── agents/                          # Stub app
│   └── ...
├── ai_models/                       # Stub app
│   └── ...
├── reports/                         # Stub app
│   └── ...
├── rules/                           # Stub app
│   └── ...
└── operations/                      # Stub app
    └── ...
```

### Component 13: Django Settings with Provider Configuration

```python
# config/settings.py (key sections)
import os

# --- Provider Configuration ---
PROVIDER_CONFIG = {
    "auth": {
        "provider": os.environ.get("AUTH_PROVIDER", "keycloak"),
        "keycloak": {
            "server_url": os.environ.get("KEYCLOAK_SERVER_URL", "http://keycloak:8080"),
            "realm": os.environ.get("KEYCLOAK_REALM", "dataagentx"),
            "client_id": os.environ.get("KEYCLOAK_CLIENT_ID", "dataagentx-backend"),
            "client_secret": os.environ.get("KEYCLOAK_CLIENT_SECRET", ""),
        },
    },
    "storage": {
        "provider": os.environ.get("STORAGE_PROVIDER", "minio"),
        "minio": {
            "endpoint": os.environ.get("MINIO_ENDPOINT", "minio:9000"),
            "access_key": os.environ.get("MINIO_ACCESS_KEY", "minioadmin"),
            "secret_key": os.environ.get("MINIO_SECRET_KEY", "minioadmin"),
            "secure": False,
        },
    },
    "config": {
        "provider": os.environ.get("CONFIG_PROVIDER", "etcd"),
        "etcd": {
            "host": os.environ.get("ETCD_HOST", "etcd"),
            "port": int(os.environ.get("ETCD_PORT", "2379")),
        },
    },
    "workflow": {
        "provider": os.environ.get("WORKFLOW_PROVIDER", "temporal"),
        "temporal": {
            "host": os.environ.get("TEMPORAL_HOST", "temporal"),
            "port": int(os.environ.get("TEMPORAL_PORT", "7233")),
            "namespace": os.environ.get("TEMPORAL_NAMESPACE", "dataagentx"),
        },
    },
    "observability": {
        "metrics": {
            "provider": os.environ.get("METRICS_PROVIDER", "prometheus"),
            "prometheus": {
                "pushgateway_url": os.environ.get("PROMETHEUS_PUSHGATEWAY_URL", "http://prometheus:9091"),
            },
        },
        "logs": {
            "provider": os.environ.get("LOGS_PROVIDER", "loki"),
            "loki": {
                "url": os.environ.get("LOKI_URL", "http://loki:3100"),
            },
        },
        "traces": {
            "provider": os.environ.get("TRACES_PROVIDER", "tempo"),
            "tempo": {
                "endpoint": os.environ.get("TEMPO_ENDPOINT", "http://tempo:4317"),
            },
        },
    },
    "compute": {
        "provider": os.environ.get("COMPUTE_PROVIDER", "local_docker"),
        "local_docker": {
            "docker_host": os.environ.get("DOCKER_HOST", "unix:///var/run/docker.sock"),
        },
    },
    "runtime_engine": {
        "provider": os.environ.get("RUNTIME_ENGINE_PROVIDER", "polars"),
    },
}

# --- Database ---
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("DB_NAME", "dataagentx"),
        "USER": os.environ.get("DB_USER", "dataagentx"),
        "PASSWORD": os.environ.get("DB_PASSWORD", "dataagentx"),
        "HOST": os.environ.get("DB_HOST", "postgres"),
        "PORT": os.environ.get("DB_PORT", "5432"),
    }
}

# --- DRF ---
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": [
        "core.api.response.EnvelopeRenderer",
    ],
    "DEFAULT_VERSIONING_CLASS": "rest_framework.versioning.URLPathVersioning",
    "DEFAULT_VERSION": "v1",
    "ALLOWED_VERSIONS": ["v1"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

# --- CORS ---
CORS_ALLOW_ALL_ORIGINS = os.environ.get("CORS_ALLOW_ALL_ORIGINS", "True").lower() == "true"
CORS_ALLOWED_ORIGINS = [
    o.strip() for o in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",") if o.strip()
]
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_METHODS = [
    m.strip() for m in os.environ.get(
        "CORS_ALLOW_METHODS", "GET,POST,PUT,PATCH,DELETE,OPTIONS"
    ).split(",")
]
CORS_ALLOW_HEADERS = [
    h.strip() for h in os.environ.get(
        "CORS_ALLOW_HEADERS",
        "accept,authorization,content-type,x-requested-with,x-workspace-id"
    ).split(",")
]
CORS_PREFLIGHT_MAX_AGE = int(os.environ.get("CORS_PREFLIGHT_MAX_AGE", "86400"))

# --- drf-spectacular ---
SPECTACULAR_SETTINGS = {
    "TITLE": "DataAgentX API",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

# --- Middleware ---
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "core.middleware.auth.AuthenticationMiddleware",
]

# --- Installed Apps ---
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "rest_framework",
    "corsheaders",
    "drf_spectacular",
    "core",
    "workspaces",
    "data",
    "pipelines",
    "models_app",
    "agents",
    "ai_models",
    "reports",
    "rules",
    "operations",
]
```

## Sequence Diagrams

### Authentication Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant MW as AuthenticationMiddleware
    participant AM as AuthManager
    participant KCP as KeycloakAuthProvider
    participant KC as Keycloak Server
    participant V as View

    C->>MW: GET /api/v1/workspaces/ (Authorization: Bearer <token>)
    MW->>MW: Check exempt paths → not exempt
    MW->>MW: Extract token from Authorization header
    MW->>AM: validate_token(token)
    AM->>KCP: validate_token(token)
    KCP->>KCP: Decode JWT header → get kid
    KCP->>KCP: Check JWKS cache for kid

    alt JWKS cache miss
        KCP->>KC: GET /realms/{realm}/protocol/openid-connect/certs
        KC-->>KCP: JWKS keys
        KCP->>KCP: Rebuild JWKS cache
    end

    KCP->>KCP: jwt.decode(token, signing_key, RS256)
    KCP->>KCP: Extract claims → build UserContext
    KCP-->>AM: UserContext(user_id, workspace_id, roles, permissions)
    AM-->>MW: UserContext
    MW->>MW: request.user_context = UserContext
    MW->>V: Forward request
    V-->>C: 200 ResponseEnvelope
```

### Health Check Flow

```mermaid
sequenceDiagram
    participant C as Client/Docker
    participant HC as health_ready view
    participant AM as AuthManager
    participant KCP as KeycloakAuthProvider
    participant KC as Keycloak Server

    C->>HC: GET /health/ready (no auth required)
    HC->>AM: health_check()
    AM->>KCP: health_check()
    KCP->>KC: GET /realms/{realm}
    KC-->>KCP: 200 OK
    KCP-->>AM: True
    AM-->>HC: True

    alt All healthy
        HC-->>C: 200 {"success": true, "data": {"providers": {"auth": true}}}
    else Some unhealthy
        HC-->>C: 503 {"success": false, "data": {"providers": {"auth": false}}}
    end
```

## Data Models

### Workspace & WorkspaceMember

```python
# workspaces/models.py
import uuid
from django.db import models
from django.core.validators import RegexValidator


class Workspace(models.Model):
    """Multi-tenant workspace isolation boundary."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    slug = models.SlugField(unique=True)
    owner_id = models.UUIDField()
    settings = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workspaces"

    def __str__(self):
        return self.name


ROLE_CHOICES = [
    ("admin", "Admin"),
    ("editor", "Editor"),
    ("viewer", "Viewer"),
]


class WorkspaceMember(models.Model):
    """Membership linking a user to a workspace with a role."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(
        Workspace, on_delete=models.CASCADE, related_name="members"
    )
    user_id = models.UUIDField()
    role = models.CharField(max_length=20, choices=ROLE_CHOICES)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workspace_members"
        unique_together = ["workspace", "user_id"]

    def __str__(self):
        return f"{self.user_id} → {self.workspace.name} ({self.role})"
```

## Key Functions with Formal Specifications

### Function 1: ProviderRegistry.resolve()

```python
@classmethod
def resolve(cls, provider_type: str, config: dict[str, Any]) -> BaseProvider:
```

**Preconditions:**
- `config` is a non-null dict containing a `"provider"` key with a string value
- `provider_type` is a non-empty string

**Postconditions:**
- If the provider name is registered for the given type: returns an initialized `BaseProvider` instance
- The returned instance has had `initialize()` called with the provider-specific config
- Subsequent calls with the same `(provider_type, provider_name)` return the exact same cached instance (identity equality)
- If the provider name is not registered: raises `ProviderNotFoundError` with the list of available providers
- If `initialize()` throws: raises `ProviderInitializationError` wrapping the original exception

### Function 2: KeycloakAuthProvider.validate_token()

```python
def validate_token(self, token: str) -> UserContext:
```

**Preconditions:**
- `token` is a non-empty string in JWT format
- Keycloak server is reachable (otherwise raises ConnectionError)
- JWKS endpoint returns valid RSA public keys

**Postconditions:**
- If token is valid and not expired: returns `UserContext` with `user_id`, `workspace_id`, `roles`, `permissions` extracted from JWT claims
- If token is expired: raises `jwt.ExpiredSignatureError`
- If token signature is invalid or key ID unknown (after one JWKS refresh retry): raises `jwt.InvalidTokenError`
- JWKS cache is refreshed at most once per validation attempt for unknown key IDs

### Function 3: AuthenticationMiddleware.__call__()

```python
def __call__(self, request) -> HttpResponse:
```

**Preconditions:**
- `request` is a valid Django `HttpRequest`

**Postconditions:**
- If `request.path` starts with any exempt path: request proceeds without auth, no `user_context` attached
- If `Authorization: Bearer <token>` header present and token is valid: `request.user_context` is set to the `UserContext`, request proceeds to view
- If `Authorization` header is missing or doesn't start with `"Bearer "`: returns HTTP 401 with `{"success": false, "data": null, "message": "..."}`
- If token validation raises `ConnectionError` or `Timeout`: returns HTTP 503 with `{"success": false, "data": null, "message": "Authentication service unavailable"}`
- If token validation raises any other exception: returns HTTP 401 with error details

## Docker Compose Configuration

The root-level `docker-compose.yml` starts the active POC services and includes commented-out definitions for future services.

### Active Services

| Service | Image | Port | Health Check |
|---------|-------|------|-------------|
| django | Custom Dockerfile | 8000 | `curl /health/live` |
| frontend | Node.js | 3000 | `curl /` |
| postgres | postgres:16 | 5432 | `pg_isready` |
| keycloak | quay.io/keycloak/keycloak:24 | 8080 | `/health/ready` |

### Commented-Out Services (Ready for Activation)

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| minio | minio/minio | 9000/9001 | Object storage |
| etcd | bitnami/etcd | 2379 | Config/state store |
| temporal | temporalio/auto-setup | 7233 | Workflow orchestration |
| temporal-ui | temporalio/ui | 8088 | Temporal dashboard |
| prometheus | prom/prometheus | 9090 | Metrics |
| loki | grafana/loki | 3100 | Logs |
| tempo | grafana/tempo | 3200 | Traces |
| grafana | grafana/grafana | 3001 | Dashboards |
| alloy | grafana/alloy | 12345 | Telemetry collector |

### Startup Order

```
postgres (healthy) → keycloak (healthy) → django (healthy) → frontend
```

### Shared Network

All services communicate on a shared `dataagentx-network` bridge network using service names as hostnames.

### Volumes

- `postgres_data` — PostgreSQL data persistence
- `keycloak_data` — Keycloak data persistence
- Commented-out: `minio_data`, `etcd_data`, `prometheus_data`, `loki_data`, `tempo_data`, `grafana_data`

### Backend Dockerfile

```dockerfile
# backend/Dockerfile
FROM python:3.12-slim AS base

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD curl -f http://localhost:8000/health/live || exit 1

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
```

```bash
# backend/entrypoint.sh
#!/bin/bash
set -e

echo "Running migrations..."
python manage.py migrate --noinput

echo "Starting gunicorn..."
exec gunicorn config.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers 4 \
    --timeout 120
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Provider resolution returns initialized instance

*For any* registered provider type and valid configuration, calling `ProviderRegistry.resolve()` shall return a `BaseProvider` instance whose `initialize()` method has been called with the provider-specific configuration from the config dict.

**Validates: Requirements 1.2**

### Property 2: Provider resolution caching (idempotence)

*For any* provider type and provider name, calling `ProviderRegistry.resolve()` multiple times with the same type and name shall return the exact same object instance (identity equality: `resolve(t, c) is resolve(t, c)`).

**Validates: Requirements 1.3**

### Property 3: Unknown provider raises ProviderNotFoundError

*For any* provider type and any provider name that is not registered for that type, calling `ProviderRegistry.resolve()` shall raise a `ProviderNotFoundError` whose `available` attribute contains exactly the set of registered provider names for that type.

**Validates: Requirements 1.4**

### Property 4: Failed initialization raises ProviderInitializationError

*For any* registered provider whose `initialize()` method raises an exception, calling `ProviderRegistry.resolve()` shall raise a `ProviderInitializationError` wrapping the original exception, and the provider shall not be cached.

**Validates: Requirements 1.5**

### Property 5: get_available reflects registered providers

*For any* sequence of `register()` calls for a given provider type, `get_available(type)` shall return a list containing exactly the names that were registered for that type, with no duplicates and no missing entries.

**Validates: Requirements 1.6**

### Property 6: reset clears all registry state

*For any* registry state with registered providers and cached instances, after calling `reset()`, `get_available(type)` shall return an empty list for all previously registered types, and `resolve()` shall raise `ProviderNotFoundError` for all previously resolvable providers.

**Validates: Requirements 1.7**

### Property 7: All provider interfaces extend BaseProvider

*For any* provider interface class (StorageProvider, ConfigProvider, WorkflowProvider, AuthProvider, MetricsProvider, LogProvider, TraceProvider, ComputeProvider, RuntimeEngineProvider), it shall be a subclass of `BaseProvider` and therefore require implementations of `initialize()`, `health_check()`, and `shutdown()`.

**Validates: Requirements 2.4**

### Property 8: Token validation extracts correct UserContext

*For any* valid JWT token signed with a known RSA key and containing `sub`, `workspace_id`, `realm_access.roles`, and `resource_access.{client_id}.roles` claims, `KeycloakAuthProvider.validate_token()` shall return a `UserContext` where `user_id` equals the `sub` claim, `workspace_id` equals the `workspace_id` claim, `roles` equals the `realm_access.roles` list, and `permissions` equals the `resource_access.{client_id}.roles` list.

**Validates: Requirements 4.1**

### Property 9: RBAC permission check correctness

*For any* `UserContext` and any `(resource, action)` pair, `check_permission()` shall return `True` if and only if `"admin"` is in `user_ctx.roles` OR `"{resource}:{action}"` is in `user_ctx.permissions`.

**Validates: Requirements 4.2**

### Property 10: Workspace roles from database

*For any* set of `WorkspaceMember` records in the database, `get_workspace_roles(user_id, workspace_id)` shall return exactly the list of `role` values from `WorkspaceMember` records matching that `(user_id, workspace_id)` pair.

**Validates: Requirements 4.3**

### Property 11: JWKS caching with refresh on unknown key ID

*For any* sequence of `validate_token()` calls, the JWKS endpoint shall be fetched at most once per cache TTL period when all tokens use known key IDs. When a token presents an unknown key ID, the cache shall be refreshed exactly once before raising `InvalidTokenError`.

**Validates: Requirements 4.6**

### Property 12: Middleware attaches UserContext on valid token

*For any* HTTP request to a non-exempt path with a valid `Authorization: Bearer <token>` header, the middleware shall set `request.user_context` to the `UserContext` returned by `AuthManager.validate_token()` and allow the request to proceed to the view.

**Validates: Requirements 5.1, 5.2**

### Property 13: Middleware exempts configured paths

*For any* HTTP request whose path starts with `/health/live`, `/health/ready`, `/api/docs/`, or `/api/schema/`, the middleware shall allow the request to proceed without checking the `Authorization` header and without setting `request.user_context`.

**Validates: Requirements 5.3, 7.5, 11.3**

### Property 14: Middleware rejects missing or invalid tokens with 401

*For any* HTTP request to a non-exempt path that either lacks an `Authorization` header or has an invalid/expired Bearer token, the middleware shall return HTTP 401 with a response body containing `{"success": false, "data": null, "message": "..."}`.

**Validates: Requirements 5.4**

### Property 15: WorkspaceMember unique constraint

*For any* `Workspace` and `user_id`, attempting to create two `WorkspaceMember` records with the same `(workspace_id, user_id)` pair shall raise a database `IntegrityError`.

**Validates: Requirements 6.3**

### Property 16: WorkspaceMember role validation

*For any* string value not in `{"admin", "editor", "viewer"}`, setting it as the `role` on a `WorkspaceMember` shall fail Django model validation.

**Validates: Requirements 6.4**

### Property 17: Health ready aggregation

*For any* combination of provider health states (each provider returning `True` or `False` from `health_check()`), the `/health/ready` endpoint shall return HTTP 200 if and only if all providers report healthy, and HTTP 503 with per-provider status details otherwise.

**Validates: Requirements 7.2, 7.3**

### Property 18: Response envelope format

*For any* API response from the Django backend, the response body shall be a JSON object containing keys `success` (boolean), `data` (payload or null), `message` (string), and `metadata` (object or null). `success` shall be `true` for HTTP status codes 200-399 and `false` for 400+.

**Validates: Requirements 10.1, 10.2, 10.3**

### Property 19: Unsupported API version returns 404

*For any* API version string not in the `ALLOWED_VERSIONS` list (currently `["v1"]`), requesting an endpoint with that version prefix shall return HTTP 404.

**Validates: Requirements 9.4**

## Error Handling

### Authentication Errors

| Error Condition | HTTP Status | Response |
|----------------|-------------|----------|
| Missing Authorization header | 401 | `{"success": false, "data": null, "message": "Missing or invalid Authorization header"}` |
| Invalid/expired JWT token | 401 | `{"success": false, "data": null, "message": "Invalid token: <details>"}` |
| Keycloak unreachable | 503 | `{"success": false, "data": null, "message": "Authentication service unavailable"}` |
| Unknown JWKS key ID (after refresh) | 401 | `{"success": false, "data": null, "message": "Invalid token: Unknown key ID: <kid>"}` |

### Provider Registry Errors

| Error Condition | Exception | Details |
|----------------|-----------|---------|
| Provider not registered | `ProviderNotFoundError` | Includes `provider_type`, `provider_name`, `available` list |
| Provider initialization fails | `ProviderInitializationError` | Includes `provider_type`, `provider_name`, wraps original `cause` |

### Health Check Errors

| Error Condition | HTTP Status | Response |
|----------------|-------------|----------|
| All providers healthy | 200 | `{"success": true, "data": {"providers": {...}}, "message": "All providers healthy"}` |
| Any provider unhealthy | 503 | `{"success": false, "data": {"providers": {...}}, "message": "Some providers unhealthy"}` |

### General API Errors

All errors follow the `ResponseEnvelope` format. DRF validation errors, permission errors, and unhandled exceptions are all wrapped in the envelope by the `EnvelopeRenderer`.


