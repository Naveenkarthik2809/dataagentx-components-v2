# Backend Development Guide

This guide documents the FastAPI backend architecture, development patterns, and conventions used in the DataAgentX platform. It provides the knowledge needed to contribute backend features consistently and understand how the application is structured.

## Application Structure

The backend application lives in `backend/app/` and is organized into the following modules:

| Module | Purpose |
|--------|---------|
| `app/config` | Application configuration and settings. Contains the `Settings` class that reads environment variables with sensible defaults. |
| `app/core` | Core utilities, middleware, and shared logic. Includes exception handlers, authentication helpers, and common dependencies. |
| `app/models` | Database models and ORM definitions. Each domain has its own model file; all models inherit from a shared `Base`. |
| `app/routers` | API route handlers organized by domain. Each file defines an `APIRouter` for a specific resource (e.g., `workspaces.py`, `pipelines.py`). |
| `app/schemas` | Pydantic request/response schemas. Used for input validation and serialization in route handlers. |
| `app/services` | Business logic services. Encapsulates domain logic separate from route handling, keeping routers thin. |
| `app/temporal` | Temporal workflow and activity definitions. Contains workflows, activities, task queue constants, the worker entry point, and the Temporal client helper. |

### Directory Layout

```
backend/app/
├── __init__.py
├── main.py              # Application factory and ROUTER_REGISTRY
├── config/
│   └── settings.py      # Settings class with env var lookups
├── core/
│   └── exceptions.py    # Exception handlers
├── models/
│   └── base.py          # SQLAlchemy Base
├── routers/
│   └── __init__.py      # Router package (registered via ROUTER_REGISTRY)
├── schemas/
├── services/
└── temporal/
    ├── workflows/
    ├── activities/
    ├── task_queues.py
    ├── worker.py
    └── client.py
```

## Router Registration

The backend uses a **ROUTER_REGISTRY** pattern for dynamic router registration. Instead of hardcoding `app.include_router(...)` calls, all routers are declared in a central list and registered in a loop at startup.

### How It Works

In `backend/app/main.py`, the `ROUTER_REGISTRY` is a list of dictionaries. Each entry specifies:

- `router` — the `APIRouter` instance from the router module
- `prefix` — the URL prefix (typically `/api/v1/<resource>`)
- `tags` — OpenAPI tags for grouping in the docs UI

```python
from app.routers import workspaces, users, health

ROUTER_REGISTRY = [
    # Health (no auth, no prefix versioning)
    {"router": health.router, "prefix": "", "tags": ["Health"]},
    # Domain routers with versioned prefix
    {"router": workspaces.router, "prefix": "/api/v1/workspaces", "tags": ["Workspaces"]},
    {"router": users.router, "prefix": "/api/v1/users", "tags": ["Users"]},
    # ... additional routers
]
```

During app creation, the `create_app()` factory iterates over the registry and registers each router:

```python
for entry in ROUTER_REGISTRY:
    app.include_router(
        entry["router"],
        prefix=entry.get("prefix", ""),
        tags=entry.get("tags", []),
    )
```

### Adding a New Router

To add a new router to the application:

1. **Create the router module** in `app/routers/` (e.g., `app/routers/my_feature.py`):

   ```python
   from fastapi import APIRouter

   router = APIRouter()

   @router.get("/")
   async def list_items():
       return {"items": []}
   ```

2. **Import the router** in `backend/app/main.py`:

   ```python
   from app.routers import my_feature
   ```

3. **Add an entry to `ROUTER_REGISTRY`**:

   ```python
   {"router": my_feature.router, "prefix": "/api/v1/my-feature", "tags": ["My Feature"]},
   ```

The router will be automatically registered on the next application startup. All endpoints will be available under the specified prefix and grouped under the specified tag in the API docs.

### Conventions

- All domain routers use the `/api/v1/` prefix for versioning
- The health router is the exception — it uses no prefix (endpoints at `/health/live`, `/health/ready`)
- Tags should match the resource name in title case for consistent API docs grouping
- Use kebab-case for URL prefixes (e.g., `/api/v1/data-sources`, `/api/v1/pipeline-projects`)

## CORS Configuration

Cross-Origin Resource Sharing (CORS) is configured as middleware in the FastAPI application factory (`create_app()` in `main.py`). The configuration is driven by the `Settings` class in `app/config/settings.py`.

### Configuration Details

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if settings.cors_allow_all_origins else settings.cors_allowed_origins,
    allow_credentials=settings.cors_allow_credentials,
    allow_methods=settings.cors_allow_methods,
    allow_headers=settings.cors_allow_headers,
)
```

### Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `CORS_ALLOW_ALL_ORIGINS` | `true` | When `true`, allows requests from any origin (`*`). Set to `false` in production to restrict origins. |
| `CORS_ALLOWED_ORIGINS` | `""` | Comma-separated list of allowed origins (used when `CORS_ALLOW_ALL_ORIGINS` is `false`). |
| `cors_allow_credentials` | `True` | Allows cookies and authorization headers in cross-origin requests. |
| `cors_allow_methods` | `GET, POST, PUT, PATCH, DELETE, OPTIONS` | HTTP methods permitted in cross-origin requests. |
| `cors_allow_headers` | `accept, authorization, content-type, x-requested-with, x-workspace-id` | Headers permitted in cross-origin requests. |

### Environment Variable Override

To restrict CORS in production, set the following environment variables:

```bash
CORS_ALLOW_ALL_ORIGINS=false
CORS_ALLOWED_ORIGINS=https://dataagentx.ai,https://api.dataagentx.ai
```

## Keycloak JWT Integration

The backend authenticates requests using JSON Web Tokens (JWT) issued by Keycloak. Tokens are validated using the RS256 algorithm with public keys fetched from Keycloak's JWKS endpoint.

### Token Validation Flow

1. The client sends a request with an `Authorization: Bearer <token>` header (or a `?token=<token>` query parameter for SSE/EventSource connections that cannot set headers).
2. The backend extracts the `kid` (Key ID) from the unverified JWT header.
3. The corresponding public key is looked up from the cached JWKS key set.
4. If the key is not found in the cache, the cache is refreshed from Keycloak and the lookup is retried.
5. The token is decoded and verified using RS256 with audience and issuer validation.
6. A `UserContext` dataclass is populated from the token claims and injected into the route handler.

The implementation lives in `app/core/auth/keycloak.py` (`KeycloakAuthProvider` class).

### JWKS Key Caching

Public keys are fetched from Keycloak's JWKS endpoint and cached in memory to avoid a network call on every request:

```
GET {KEYCLOAK_SERVER_URL}/realms/{realm}/protocol/openid-connect/certs
```

Caching behavior:

| Aspect | Detail |
|--------|--------|
| Cache location | In-memory dictionary keyed by `kid` |
| TTL | 1 hour (`_jwks_cache_ttl = timedelta(hours=1)`) |
| Refresh trigger | Cache expired OR unknown `kid` encountered |
| Thread safety | Protected by `threading.Lock` to prevent concurrent refresh races |

When a token arrives with a `kid` not present in the cache (e.g., after Keycloak key rotation), the provider automatically refreshes the cache before rejecting the token. This ensures seamless key rotation without downtime.

### Role Extraction

Roles are extracted from two locations in the JWT payload:

**1. Realm roles** — from the `realm_access` claim:

```json
{
  "realm_access": {
    "roles": ["Superadmin", "default-roles-dataagentx"]
  }
}
```

These are stored in `UserContext.roles` and represent global roles within the `dataagentx` realm.

**2. Client roles** — from the `resource_access` claim:

```json
{
  "resource_access": {
    "dataagentx-backend": {
      "roles": ["manage-workspaces", "manage-pipelines"]
    },
    "dataagentx-frontend": {
      "roles": ["view-dashboards"]
    }
  }
}
```

Client roles are extracted from both the backend client ID and the frontend client ID (if configured), merged, and deduplicated. These are stored in `UserContext.permissions`.

### UserContext Dataclass

The authenticated user's identity is represented by the `UserContext` dataclass (defined in `app/core/auth/provider.py`):

```python
@dataclass
class UserContext:
    """Authenticated user context extracted from JWT."""
    user_id: str          # Keycloak subject (sub claim)
    workspace_id: str     # From JWT or X-Workspace-Id header
    roles: list[str]      # Realm-level roles (from realm_access)
    permissions: list[str] # Client-level roles (from resource_access)
    name: str             # User's display name (name claim)
    email: str            # User's email (email claim)
    db_user_id: Optional[uuid.UUID] = None  # Resolved from users table
```

### The `get_current_user` Dependency

The `get_current_user` function in `app/core/auth/dependencies.py` is a FastAPI dependency that validates the JWT and returns a `UserContext` instance. It raises appropriate HTTP exceptions when authentication fails:

| Scenario | HTTP Status | Detail |
|----------|-------------|--------|
| Missing token | 401 | Missing or invalid Authorization header |
| Expired token | 401 | Invalid token: Signature has expired |
| Invalid token | 401 | Invalid token: (reason) |
| Keycloak unreachable | 503 | Authentication service unavailable |

### Using `get_current_user` in Route Handlers

**Option 1: Protect an entire router** — apply the dependency at the router level so all endpoints require authentication:

```python
from fastapi import APIRouter, Depends
from app.core.auth import get_current_user

router = APIRouter(dependencies=[Depends(get_current_user)])

@router.get("/")
async def list_items():
    # All endpoints on this router require a valid JWT
    return {"items": []}
```

**Option 2: Inject UserContext into a specific handler** — use `Depends()` as a parameter to access the authenticated user's details:

```python
from fastapi import APIRouter, Depends
from app.core.auth import get_current_user, UserContext

router = APIRouter()

@router.get("/me")
async def get_my_profile(current_user: UserContext = Depends(get_current_user)):
    return {
        "user_id": current_user.user_id,
        "name": current_user.name,
        "email": current_user.email,
        "roles": current_user.roles,
        "permissions": current_user.permissions,
    }
```

**Option 3: Optional authentication** — use `get_optional_user` when a route should work for both authenticated and anonymous users:

```python
from app.core.auth import get_optional_user, UserContext
from typing import Optional

@router.get("/public-data")
async def get_public_data(current_user: Optional[UserContext] = Depends(get_optional_user)):
    if current_user:
        # Personalized response for authenticated users
        ...
    else:
        # Generic response for anonymous users
        ...
```

## API Documentation

The FastAPI application exposes auto-generated API documentation at two endpoints:

| Endpoint | Interface | Description |
|----------|-----------|-------------|
| `/api/docs` | Swagger UI | Interactive API explorer with a "Try it out" feature for executing requests directly from the browser |
| `/api/redoc` | ReDoc | Clean, readable API reference documentation optimized for reading rather than interaction |

Both endpoints are generated from the OpenAPI schema available at `/api/schema`.

These are configured in `backend/app/main.py` during app creation:

```python
app = FastAPI(
    title="DataAgentX API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/schema",
)
```

### Using Swagger UI for Testing

Navigate to `http://localhost:8000/api/docs` (or the deployed equivalent, e.g., `https://api-dev.dataagentx.ai/api/docs`) to open the interactive Swagger UI.

**Testing unauthenticated endpoints:**

1. Expand the endpoint you want to test (e.g., `GET /health/live`)
2. Click **Try it out**
3. Click **Execute** to send the request
4. View the response body, status code, and headers below

**Testing authenticated endpoints:**

1. Obtain a JWT access token from Keycloak (via the frontend login flow or a direct token request to the Keycloak token endpoint)
2. Click the **Authorize** button (lock icon) at the top of the Swagger UI page
3. In the dialog, enter your token in the format: `Bearer <your-access-token>`
4. Click **Authorize** and close the dialog
5. All subsequent requests from Swagger UI will include the `Authorization` header with your token
6. Expand the authenticated endpoint, click **Try it out**, and **Execute**

> **Tip:** To get a token quickly for dev testing, use the Keycloak token endpoint directly:
> ```bash
> curl -X POST "http://localhost:8080/realms/dataagentx/protocol/openid-connect/token" \
>   -d "grant_type=password" \
>   -d "client_id=dataagentx-app" \
>   -d "username=<your-user>" \
>   -d "password=<your-password>"
> ```
> Copy the `access_token` value from the JSON response.

## Health Check Endpoints

The backend exposes two health check endpoints for monitoring and orchestration. Both are authentication-exempt.

### /health/live — Liveness Probe

A lightweight check that confirms the FastAPI process is running and able to serve requests.

- **Method:** `GET`
- **Path:** `/health/live`
- **Response (200):**
  ```json
  {"data": {"status": "alive"}, "message": "Service is running"}
  ```

This endpoint performs no dependency checks. If it responds, the process is alive.

### /health/ready — Readiness Probe

A deeper check that verifies the application can serve traffic by confirming connectivity to critical dependencies (currently Keycloak).

- **Method:** `GET`
- **Path:** `/health/ready`
- **Response (200) — all healthy:**
  ```json
  {"data": {"providers": {"auth": true}}, "message": "All providers healthy"}
  ```
- **Response (503) — dependency unhealthy:**
  ```json
  {"data": {"providers": {"auth": false}}, "message": "Some providers unhealthy"}
  ```

The readiness check instantiates a `KeycloakAuthProvider` and calls its `health_check()` method to verify the Keycloak server is reachable and responding.

### Kubernetes Probe Mapping

These endpoints are designed to map directly to Kubernetes probe types:

| Kubernetes Probe | Endpoint | Purpose |
|-----------------|----------|---------|
| `livenessProbe` | `/health/live` | Detects if the process is stuck or crashed. Kubernetes restarts the pod if this fails. |
| `readinessProbe` | `/health/ready` | Detects if the pod can serve traffic. Kubernetes removes the pod from the Service's endpoint list if this fails (no traffic routed until healthy). |

Example Kubernetes deployment configuration:

```yaml
livenessProbe:
  httpGet:
    path: /health/live
    port: 8000
  initialDelaySeconds: 20
  periodSeconds: 30
  timeoutSeconds: 5
readinessProbe:
  httpGet:
    path: /health/ready
    port: 8000
  initialDelaySeconds: 10
  periodSeconds: 15
  timeoutSeconds: 5
```

**Why two separate probes?**

- **Liveness** answers: "Is the process alive?" — If not, Kubernetes kills and restarts the pod.
- **Readiness** answers: "Can this pod handle requests right now?" — If not (e.g., Keycloak is temporarily unreachable), Kubernetes stops sending traffic but does not restart the pod. Once the dependency recovers, the pod automatically becomes ready again.

This separation prevents unnecessary pod restarts when an external dependency has a brief outage.

## Environment Configuration

All backend configuration is centralized in the `Settings` class at `app/config/settings.py`. The class uses `os.environ.get()` lookups with sensible defaults, making it easy to run locally without any environment file while still allowing full override in deployed environments.

### Settings Class Pattern

```python
import os
from functools import lru_cache


class Settings:
    # App
    debug: bool = os.environ.get("DEBUG", "true").lower() == "true"

    # Database
    db_name: str = os.environ.get("DB_NAME", "dataagentx")
    db_user: str = os.environ.get("DB_USER", "dataagentx")
    db_password: str = os.environ.get("DB_PASSWORD", "dataagentx")
    db_host: str = os.environ.get("DB_HOST", "postgres")
    db_port: int = int(os.environ.get("DB_PORT", "5432"))

    @property
    def database_url(self) -> str:
        return (
            f"postgresql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    # Auth
    auth_provider: str = os.environ.get("AUTH_PROVIDER", "keycloak")
    keycloak_server_url: str = os.environ.get("KEYCLOAK_SERVER_URL", "http://keycloak:8080")
    keycloak_realm: str = os.environ.get("KEYCLOAK_REALM", "dataagentx")
    keycloak_client_id: str = os.environ.get("KEYCLOAK_CLIENT_ID", "dataagentx-backend")
    keycloak_client_secret: str = os.environ.get("KEYCLOAK_CLIENT_SECRET", "")

    # Temporal
    temporal_host: str = os.environ.get("TEMPORAL_HOST", "temporal")
    temporal_port: int = int(os.environ.get("TEMPORAL_PORT", "7233"))
    temporal_namespace: str = os.environ.get("TEMPORAL_NAMESPACE", "dataagentx")

    # ... additional settings


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
```

Key conventions:

- Each setting is a **class attribute** with a default value derived from `os.environ.get("ENV_VAR_NAME", "default")`
- Boolean settings use `.lower() == "true"` for string-to-bool conversion
- Integer settings wrap the lookup in `int()`
- Computed values (like `database_url`) use `@property` methods
- The `get_settings()` function is decorated with `@lru_cache` so the `Settings` instance is created once and reused
- The module-level `settings = get_settings()` provides a convenient import: `from app.config.settings import settings`

### Adding a New Setting

To add a new environment variable:

1. Add a class attribute to `Settings` with the `os.environ.get()` pattern:

   ```python
   my_new_setting: str = os.environ.get("MY_NEW_SETTING", "default-value")
   ```

2. Use it anywhere in the application via the singleton:

   ```python
   from app.config.settings import settings

   value = settings.my_new_setting
   ```

3. Add the variable to the Kubernetes secret (see below) for deployed environments.

### Kubernetes Environment Injection

In deployed environments, environment variables are injected into the FastAPI container via `envFrom` with a `secretRef` pointing to the `dataagentx-secret` Kubernetes secret:

```yaml
containers:
  - name: fastapi-app
    image: registry.digitalocean.com/msquare-container-registry/dataagentx-backend:dev
    ports:
      - containerPort: 8000
        name: http
    envFrom:
      - secretRef:
          name: dataagentx-secret
```

This means every key in the `dataagentx-secret` Secret is exposed as an environment variable inside the container. The `Settings` class picks them up automatically via `os.environ.get()`.

**How it works:**

| Layer | Mechanism | Example |
|-------|-----------|---------|
| Kubernetes Secret | Key-value pairs stored in `dataagentx-secret` | `DB_HOST=postgres-service` |
| Pod spec | `envFrom.secretRef` injects all keys as env vars | Container sees `DB_HOST` in its environment |
| Python Settings | `os.environ.get("DB_HOST", "postgres")` reads the value | `settings.db_host` returns `"postgres-service"` |

**To add a new secret value for deployed environments:**

1. Add the key-value pair to the `dataagentx-secret` in the appropriate namespace
2. The pod will pick it up on next restart (or rolling deployment)
3. No code changes needed beyond the `Settings` class attribute

## Authentication-Exempt Paths and Routing Patterns

### Exempt Paths

Certain paths bypass JWT authentication entirely. These are defined in `app/core/auth/dependencies.py` as the `EXEMPT_PATHS` set:

```python
EXEMPT_PATHS = {
    "/health/live",
    "/health/ready",
    "/api/docs",
    "/api/redoc",
    "/api/schema",
    "/api/v1/system/metadata",
    "/openapi.json",
}
```

The `get_current_user` dependency checks the request path against this set using `startswith()`. If the path matches, the dependency returns `None` instead of validating a token, allowing the request to proceed without authentication.

| Path | Purpose |
|------|---------|
| `/health/live` | Kubernetes liveness probe |
| `/health/ready` | Kubernetes readiness probe |
| `/api/docs` | Swagger UI documentation |
| `/api/redoc` | ReDoc documentation |
| `/api/schema` | OpenAPI JSON schema |

### Adding New Routes

#### Authenticated Route (requires valid JWT)

Most application routes require authentication. Use the `get_current_user` dependency to enforce JWT validation and access the user context:

```python
from fastapi import APIRouter, Depends
from app.core.auth import get_current_user, UserContext

router = APIRouter()

@router.get("/my-resource")
async def get_my_resource(current_user: UserContext = Depends(get_current_user)):
    """This endpoint requires a valid JWT token."""
    return {"user": current_user.name, "data": "..."}
```

Or protect all endpoints on a router at once:

```python
router = APIRouter(dependencies=[Depends(get_current_user)])

@router.get("/items")
async def list_items():
    """All endpoints on this router require authentication."""
    return {"items": []}
```

Then register the router in `ROUTER_REGISTRY` in `backend/app/main.py`:

```python
{"router": my_feature.router, "prefix": "/api/v1/my-feature", "tags": ["My Feature"]},
```

#### Unauthenticated Route (no JWT required)

For routes that should be publicly accessible without a token, simply omit the `get_current_user` dependency:

```python
from fastapi import APIRouter

router = APIRouter()

@router.get("/public-info")
async def get_public_info():
    """No authentication dependency — accessible without a token."""
    return {"info": "publicly available"}
```

If the route's path is not already in `EXEMPT_PATHS` and the router has a router-level auth dependency, you need to either:

1. **Add the path to `EXEMPT_PATHS`** in `app/core/auth/dependencies.py` if it should always be public:

   ```python
   EXEMPT_PATHS = {
       "/health/live",
       "/health/ready",
       "/api/docs",
       "/api/redoc",
       "/api/schema",
       "/api/v1/system/metadata",
       "/openapi.json",
       "/api/v1/my-public-endpoint",  # Add new exempt path
   }
   ```

2. **Use a separate router without the auth dependency** for the public endpoints, and register it independently in `ROUTER_REGISTRY`.

#### Summary: Route Authentication Decision Tree

```
New endpoint needed
├── Requires authentication?
│   ├── YES → Add get_current_user as Depends() parameter
│   │         Register router with /api/v1/ prefix in ROUTER_REGISTRY
│   └── NO  → Omit auth dependency
│             Add path to EXEMPT_PATHS if needed
│             Register router in ROUTER_REGISTRY
```

---

## Related Documents

- [Architecture Overview](./architecture-overview.md) — System components and data flow
- [Local Setup Guide](./local-setup-guide.md) — Set up your local development environment
- [Temporal Workflow Guide](./temporal-workflow-guide.md) — Workflow development and operations
