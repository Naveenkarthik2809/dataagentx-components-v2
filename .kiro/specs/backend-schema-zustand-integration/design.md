# Design Document: Backend Schema & Zustand Integration

## Overview

This design implements the full 24-table database schema for DataAgentX using FastAPI + SQLAlchemy ORM, exposes RESTful endpoints under `/api/v1/`, and integrates the frontend Zustand stores with a real API client — replacing the current `MockApiClient`.

The backend already has a FastAPI application at `backend/app/` with basic models, routers, and a SQLAlchemy `Base`. This design extends that foundation by:

1. Introducing an abstract `BaseModel` mixin with common columns (UUID v7 PK, workspace scoping, soft delete, audit timestamps)
2. Defining all 24 SQLAlchemy models organized into domain modules
3. Creating Pydantic schemas (create/update/response) with JSONB sub-model validation
4. Building FastAPI routers with CRUD + custom action endpoints
5. Adding cursor-based pagination with offset fallback
6. Implementing multi-tenant workspace scoping via dependency injection
7. Wrapping all responses in a consistent API envelope with `requestId` and `timestamp`
8. Creating a real `ApiClient` on the frontend that implements the existing interface
9. Updating all Zustand stores to use the real client

**Key Design Decisions:**
- Extend the existing `backend/app/` structure rather than rewriting from scratch
- Keep the existing `Base` class and layer a `BaseModel` mixin on top
- Use `uuid7` library for time-sortable UUIDs (cursor pagination leverages this)
- Pydantic v2 (bundled with FastAPI ≥0.100) for schema validation
- `httpx` on the frontend (already in requirements) is not needed — we use the browser `fetch` API via a thin wrapper
- Alembic for migrations (added as a dependency)

---

## Architecture

### High-Level System Architecture

```mermaid
graph TB
    subgraph Frontend["Next.js Frontend"]
        UI[UI Components]
        Stores[Zustand Stores]
        Client[ApiClient - fetch wrapper]
    end

    subgraph Backend["FastAPI Backend"]
        MW[Middleware Layer]
        Routers[API Routers /api/v1/]
        Deps[Dependencies - Auth, Workspace, Pagination]
        Services[Service Layer]
        Models[SQLAlchemy Models]
    end

    subgraph Infra["Infrastructure"]
        PG[(PostgreSQL)]
        KC[Keycloak]
    end

    UI --> Stores
    Stores --> Client
    Client -->|HTTP + JWT| MW
    MW --> Routers
    Routers --> Deps
    Deps --> Services
    Services --> Models
    Models --> PG
    Deps -->|JWT validation| KC
```

### Request Flow

```mermaid
sequenceDiagram
    participant S as Zustand Store
    participant C as ApiClient
    participant M as Envelope Middleware
    participant A as Auth Dependency
    participant W as Workspace Dependency
    participant R as Router Handler
    participant DB as PostgreSQL

    S->>C: fetch("/projects", {page: 1})
    C->>M: GET /api/v1/projects?page=1<br/>Authorization: Bearer <token><br/>X-Workspace-Id: <uuid>
    M->>A: Validate JWT
    A->>W: Extract workspace_id, verify membership
    W->>R: Inject db session + workspace context
    R->>DB: SELECT ... WHERE workspace_id = ? AND deleted_at IS NULL
    DB-->>R: rows
    R-->>M: {data, meta}
    M-->>C: {success, data, message, meta, requestId, timestamp}
    C-->>S: ApiEnvelope<Project[]>
```

### Backend Module Organization

```
backend/app/
├── main.py                    # FastAPI app, middleware, router registration
├── config/
│   └── settings.py            # Environment-based configuration
├── core/
│   ├── database.py            # Engine, SessionLocal, get_db
│   ├── auth.py                # JWT validation dependency
│   ├── workspace.py           # Workspace extraction + membership check
│   ├── pagination.py          # Cursor + offset pagination dependency
│   ├── response.py            # Envelope helpers (success_response, error_response)
│   └── middleware.py          # EnvelopeMiddleware (requestId, timestamp)
├── models/
│   ├── base.py                # Base + BaseModel mixin
│   ├── workspaces.py          # Workspace, User, Role, UserRole
│   ├── data.py                # Project, Connection, DataSource, Destination, TransferRun
│   ├── pipelines.py           # Pipeline
│   ├── agents.py              # Agent, WebhookDelivery
│   ├── ai_models.py           # AiModel
│   ├── semantic.py            # SemanticModel, DomainModel
│   ├── rules.py               # Policy
│   ├── operations.py          # Operation, Notification
│   ├── reports.py             # Report, Contract
│   └── admin.py               # AuditLog, Billing, SchemaLineage, StatusHistory
├── schemas/
│   ├── base.py                # Base schema classes, JSONB sub-models
│   ├── workspaces.py          # Workspace/User/Role schemas
│   ├── data.py                # Project/Connection/DataSource/Destination/TransferRun schemas
│   ├── pipelines.py           # Pipeline schemas
│   ├── agents.py              # Agent/WebhookDelivery schemas
│   ├── ai_models.py           # AiModel schemas
│   ├── semantic.py            # SemanticModel/DomainModel schemas
│   ├── rules.py               # Policy schemas
│   ├── operations.py          # Operation/Notification schemas
│   ├── reports.py             # Report/Contract schemas
│   └── admin.py               # AuditLog/Billing/SchemaLineage/StatusHistory schemas
├── routers/
│   ├── workspaces.py          # /workspaces, /users, /roles
│   ├── projects.py            # /projects
│   ├── connections.py         # /connections + /test, /discover-schema
│   ├── data_sources.py        # /sources + /sync, /objects
│   ├── destinations.py        # /destinations
│   ├── transfer_runs.py       # /runs
│   ├── pipelines.py           # /pipelines + /publish, /execute
│   ├── agents.py              # /agents + /run, /rag/:rid/reindex, /webhook-deliveries
│   ├── ai_models.py           # /ai-models
│   ├── semantic_models.py     # /semantic-models + sub-resource PUTs
│   ├── domain_models.py       # /domain-models + sub-resource PUTs
│   ├── policies.py            # /policies
│   ├── operations.py          # /operations + /alerts/:id/acknowledge, /resolve
│   ├── notifications.py       # /notifications + /read, /read-all
│   ├── reports.py             # /reports + /run
│   ├── contracts.py           # /contracts + /validate
│   ├── audit_logs.py          # /audit-logs (read-only)
│   ├── billing.py             # /billing + /usage
│   ├── schema_lineage.py      # /schema-lineage + /versions
│   └── health.py              # /health (no auth)
└── services/
    └── ...                    # Business logic (connection testing, sync, etc.)
```

---

## Components and Interfaces

### 1. BaseModel Mixin (SQLAlchemy)

```python
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, declared_attr, Mapped, mapped_column

class Base(DeclarativeBase):
    pass

class BaseModel:
    """Mixin providing common columns for all tenant-scoped tables."""

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_uuid_v7()"),
    )

    @declared_attr
    def workspace_id(cls) -> Mapped[uuid.UUID]:
        return mapped_column(
            UUID(as_uuid=True),
            ForeignKey("workspaces.id"),
            nullable=False,
            index=True,
        )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("now()"),
        onupdate=datetime.now(timezone.utc),
    )

    @declared_attr
    def created_by(cls) -> Mapped[uuid.UUID | None]:
        return mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)

    @declared_attr
    def updated_by(cls) -> Mapped[uuid.UUID | None]:
        return mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)

    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    def soft_delete(self, actor_id: uuid.UUID | None = None) -> None:
        self.deleted_at = datetime.now(timezone.utc)
        if actor_id:
            self.updated_by = actor_id
```

### 2. Auth Dependency

```python
from fastapi import Depends, Header, HTTPException
from jose import jwt, JWTError

async def get_current_user(
    authorization: str = Header(..., alias="Authorization"),
    db: Session = Depends(get_db),
) -> User:
    """Validate JWT, extract user identity, return User record."""
    token = authorization.removeprefix("Bearer ")
    try:
        payload = jwt.decode(token, key=..., algorithms=["RS256"])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    external_id = payload.get("sub")
    user = db.query(User).filter(User.external_id == external_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user
```

### 3. Workspace Dependency

```python
async def get_workspace_context(
    x_workspace_id: str = Header(..., alias="X-Workspace-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorkspaceContext:
    """Extract workspace, verify user membership."""
    workspace_id = UUID(x_workspace_id)
    
    membership = db.query(UserRole).filter(
        UserRole.user_id == current_user.id,
        UserRole.workspace_id == workspace_id,
        UserRole.deleted_at.is_(None),
    ).first()
    
    if not membership:
        raise HTTPException(status_code=400, detail="Invalid workspace")
    
    return WorkspaceContext(
        workspace_id=workspace_id,
        user=current_user,
        permissions=...,
    )
```

### 4. Pagination Dependency

```python
from dataclasses import dataclass
from uuid import UUID

@dataclass
class PaginationParams:
    cursor: UUID | None = None
    page: int | None = None
    page_size: int = 20

def get_pagination(
    cursor: str | None = None,
    page: int | None = None,
    page_size: int = 20,
) -> PaginationParams:
    if cursor:
        return PaginationParams(cursor=UUID(cursor), page_size=page_size)
    return PaginationParams(page=page or 1, page_size=page_size)
```

### 5. Envelope Middleware

```python
import uuid as uuid_mod
from datetime import datetime, timezone

class EnvelopeMiddleware:
    """Wraps all JSON responses in the standard envelope."""
    
    async def __call__(self, request, call_next):
        response = await call_next(request)
        # Inject requestId and timestamp into response body
        request_id = str(uuid_mod.uuid4())
        timestamp = datetime.now(timezone.utc).isoformat()
        # ... modify response JSON to include requestId, timestamp
```

### 6. Frontend ApiClient

```typescript
// frontend/lib/api/client.ts
import type { ApiClient, ApiEnvelope } from "./types";

class RealApiClient implements ApiClient {
  private baseUrl: string;
  private timeout: number;

  constructor() {
    this.baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
    this.timeout = Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS) || 30000;
  }

  private async request<T>(method: string, url: string, body?: unknown): Promise<ApiEnvelope<T>> {
    const token = this.getToken();
    const workspaceId = this.getWorkspaceId();

    const headers: Record<string, string> = {
      "Authorization": `Bearer ${token}`,
      "X-Workspace-Id": workspaceId,
    };
    if (body) headers["Content-Type"] = "application/json";

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const res = await fetch(`${this.baseUrl}/api/v1${url}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const envelope = await res.json();

      if (res.status === 401) {
        await this.handleUnauthorized();
        // Retry or redirect
      }

      return {
        success: envelope.success,
        data: envelope.data,
        message: envelope.message,
        meta: envelope.meta ?? undefined,
      };
    } catch (err) {
      clearTimeout(timeoutId);
      return {
        success: false,
        data: null as T,
        message: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  get<T>(url: string, params?: Record<string, unknown>): Promise<ApiEnvelope<T>> { ... }
  post<T>(url: string, body: unknown): Promise<ApiEnvelope<T>> { ... }
  put<T>(url: string, body: unknown): Promise<ApiEnvelope<T>> { ... }
  delete<T>(url: string): Promise<ApiEnvelope<T>> { ... }
}

export const apiClient = new RealApiClient();
```

### 7. Store Integration Pattern

All stores switch from `mockClient` to `apiClient`:

```typescript
// Before
import { mockClient } from "@/lib/api/mock-client";

// After
import { apiClient } from "@/lib/api/client";

// Usage remains identical:
const res = await apiClient.get<Project[]>("/projects", params);
```

No changes to `BaseStoreState<T>` or `BaseStoreActions<T>` interfaces.

---

## Data Models

### SQLAlchemy Model Hierarchy

```mermaid
classDiagram
    class Base {
        <<DeclarativeBase>>
    }
    class BaseModel {
        <<Mixin>>
        +UUID id
        +UUID workspace_id
        +datetime created_at
        +datetime updated_at
        +UUID created_by
        +UUID updated_by
        +datetime deleted_at
        +soft_delete(actor_id)
    }
    class AppendOnlyBase {
        <<Mixin>>
        +UUID id
        +UUID workspace_id
        +datetime created_at
    }
    class Workspace {
        +str name
        +str slug
        +str plan
        +str status
        +UUID owner_id
        +int member_count
        +JSONB settings
    }
    class User {
        +str email
        +str name
        +str status
        +str external_id
        +JSONB preferences
    }
    class Project {
        +str name
        +str slug
        +str environment
        +str status
        +UUID owner_id
        +JSONB resources
        +JSONB settings
    }

    Base <|-- Workspace
    BaseModel <|.. Workspace
    Base <|-- User
    BaseModel <|.. User
    Base <|-- Project
    BaseModel <|.. Project
```

### Pydantic Schema Pattern

Each resource has three schema variants:

| Variant | Purpose | Excludes |
|---------|---------|----------|
| `{Resource}Create` | POST body | id, created_at, updated_at, created_by, updated_by, deleted_at, workspace_id |
| `{Resource}Update` | PUT body (all fields optional) | id, created_at, updated_at, created_by, updated_by, deleted_at, workspace_id |
| `{Resource}Response` | GET response | nothing — full representation |

JSONB columns are typed as nested Pydantic models:

```python
class WorkspaceSettings(BaseModel):
    retention_days: int = 90
    sso_enabled: bool = False
    ip_allowlist: list[str] = []
    limits: WorkspaceLimits = WorkspaceLimits()

class WorkspaceLimits(BaseModel):
    max_users: int = 50
    max_pipelines: int = 100
    max_agents: int = 25
    max_datasources: int = 50
    max_storage_gb: int = 500
```

### API Envelope Schema

```python
class ApiEnvelope(BaseModel, Generic[T]):
    success: bool
    data: T | None
    message: str
    meta: PaginationMeta | None = None
    requestId: str  # UUID v4
    timestamp: str  # ISO 8601

class PaginationMeta(BaseModel):
    # Offset mode
    totalCount: int | None = None
    totalPages: int | None = None
    currentPage: int | None = None
    pageSize: int
    # Cursor mode
    nextCursor: str | None = None
    previousCursor: str | None = None
```

### Key JSONB Sub-Models (representative examples)

| Table | JSONB Column | Pydantic Sub-Model |
|-------|-------------|-------------------|
| workspaces | settings | `WorkspaceSettings` (with nested `WorkspaceLimits`) |
| connections | auth_method | `AuthMethod` (with `AuthField[]`) |
| connections | auth_config | `dict[str, Any]` (encrypted, validated at app layer) |
| data_sources | objects | `list[DataObject]` (with nested `Column[]`) |
| pipelines | drafts | `list[PipelineDraft]` (with `CanvasNode[]`, `CanvasConnection[]`, `VcsInfo`) |
| agents | prompts | `list[AgentPrompt]` |
| agents | tools | `list[AgentTool]` |
| agents | rag_contexts | `list[RagContext]` (with `RagFile[]`) |
| semantic_models | tables/mappings/relations/metrics/security | Individual sub-models per section |
| domain_models | entities/events/rules | `list[Entity]`, `list[DomainEvent]`, `list[DomainRule]` |
| audit_logs | metadata | `AuditMetadata` (before, after, diff) |

### Database Migration Strategy

- Add `alembic` to `requirements.txt`
- Initialize with `alembic init backend/alembic`
- Generate initial migration from all 24 models
- Use `gen_uuid_v7()` PostgreSQL function (created via a raw SQL migration or extension)
- Partial indexes defined in models via `Index(..., postgresql_where=...)` are auto-detected by Alembic

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Soft-delete query exclusion

*For any* collection of database records where some have `deleted_at` set to a non-null timestamp and others have `deleted_at = NULL`, the default query scope SHALL return only records where `deleted_at IS NULL`.

**Validates: Requirements 1.4, 11.1, 11.2**

### Property 2: Soft-delete preserves record

*For any* model instance, calling `soft_delete(actor_id)` SHALL set `deleted_at` to a non-null timestamp and `updated_by` to the actor, while the record remains physically present in the database.

**Validates: Requirements 1.5, 4.3, 11.3**

### Property 3: Workspace isolation on queries

*For any* set of records distributed across multiple workspaces, querying with a specific `workspace_id` context SHALL return only records belonging to that workspace — never records from other workspaces.

**Validates: Requirements 1.6, 4.2, 6.3, 6.4**

### Property 4: CHECK constraint enforcement

*For any* value outside the allowed set defined by a CHECK constraint (e.g., status, environment, plan), attempting to persist a record with that value SHALL raise a validation or integrity error.

**Validates: Requirements 2.2**

### Property 5: JSONB schema validation with nested path errors

*For any* JSONB input that violates the documented structure (missing required fields, wrong types, invalid array elements, or invalid nested objects), the Pydantic schema SHALL reject the input and return an error message identifying the invalid nested path.

**Validates: Requirements 3.2, 12.1, 12.2, 12.3, 12.4, 10.5**

### Property 6: Workspace ID mismatch rejection

*For any* request where the provided `workspace_id` in the body does not match the workspace context from the `X-Workspace-Id` header, the schema validation SHALL reject the request.

**Validates: Requirements 3.5**

### Property 7: Cursor pagination correctness

*For any* ordered dataset and any valid cursor position (a UUID v7 id), the cursor-based pagination SHALL return only records with `id` greater than the cursor, limited to `page_size`, in ascending order. When no cursor is provided, it SHALL return from the beginning. The response SHALL include a valid `next_cursor` when more records exist.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

### Property 8: Offset pagination correctness

*For any* dataset of size N and pagination parameters `page` and `page_size`, offset-based pagination SHALL return records at positions `[(page-1)*page_size, page*page_size)`, and the metadata SHALL report `totalCount = N`, `totalPages = ceil(N/page_size)`, `currentPage = page`.

**Validates: Requirements 5.5, 5.6**

### Property 9: Include-deleted parameter

*For any* dataset containing M soft-deleted records out of N total, querying with `include_deleted=true` SHALL return all N records, while querying without it SHALL return exactly N-M records.

**Validates: Requirements 11.4**

### Property 10: API envelope consistency

*For any* API response (success or error), the response body SHALL contain `success` (boolean), `data`, `message` (string), `meta` (object or null), `requestId` (valid UUID), and `timestamp` (valid ISO 8601 string).

**Validates: Requirements 10.1, 10.2, 10.4**

### Property 11: Authentication enforcement

*For any* API endpoint (except `/health` and OpenAPI schema endpoints), a request without a valid `Authorization: Bearer <token>` header or with an expired/malformed JWT SHALL receive a 401 response with `success: false`.

**Validates: Requirements 13.1, 13.2**

### Property 12: JWT claim extraction round-trip

*For any* valid JWT token containing a `sub` claim, the auth dependency SHALL extract an `external_id` that exactly equals the `sub` claim value in the token.

**Validates: Requirements 13.3**

### Property 13: ApiClient request construction

*For any* request method and URL path, the ApiClient SHALL construct the fetch URL as `${baseUrl}/api/v1${url}`, include `Authorization: Bearer <token>` and `X-Workspace-Id` headers, and include `Content-Type: application/json` only for POST and PUT methods.

**Validates: Requirements 7.2, 7.3, 7.4, 7.5**

### Property 14: ApiClient response mapping

*For any* backend response, the ApiClient SHALL map HTTP 2xx responses to `ApiEnvelope` with `success: true` and correctly extracted `data`/`message`/`meta`, and map HTTP 4xx/5xx responses to `ApiEnvelope` with `success: false` and the error message.

**Validates: Requirements 7.6, 7.7**

### Property 15: Store create appends to data array

*For any* valid item payload, when a store's `create` action is called and the API returns `success: true`, the store's `data` array length SHALL increase by 1 and SHALL contain the returned item.

**Validates: Requirements 8.4**

### Property 16: Store update merges into data array

*For any* existing item in the store and any partial update, when the store's `update` action is called and the API returns `success: true`, the corresponding item in the store's `data` array SHALL reflect the merged fields.

**Validates: Requirements 8.5**

### Property 17: Store remove deletes from data array

*For any* item present in the store's `data` array, when the store's `remove` action is called and the API returns successfully, the item SHALL no longer be present in the `data` array and the array length SHALL decrease by 1.

**Validates: Requirements 8.6**

### Property 18: Store error handling

*For any* API response with `success: false`, the store SHALL set its `error` field to the response `message`, set `loading` to `false`, and when `meta` is present in a successful response, the store SHALL set its `meta` field to that value.

**Validates: Requirements 8.7, 8.8**

---

## Error Handling

### Backend Error Strategy

| Error Type | HTTP Status | Envelope Format |
|-----------|-------------|-----------------|
| Pydantic validation failure | 422 | `{ success: false, data: { field: message, ... }, message: "Validation failed" }` |
| Missing/invalid auth token | 401 | `{ success: false, data: null, message: "Invalid or expired token" }` |
| Missing workspace header | 400 | `{ success: false, data: null, message: "X-Workspace-Id header required" }` |
| Resource not found (or cross-tenant) | 404 | `{ success: false, data: null, message: "Resource not found" }` |
| Permission denied | 403 | `{ success: false, data: null, message: "Insufficient permissions" }` |
| Database integrity error | 409 | `{ success: false, data: null, message: "Conflict: <detail>" }` |
| Unhandled exception | 500 | `{ success: false, data: null, message: "Internal server error" }` |

### Error Handling Implementation

1. **Global exception handler** (already exists in `main.py`) — catches unhandled exceptions, returns 500 envelope
2. **Pydantic `RequestValidationError` handler** — catches FastAPI's automatic validation errors, reformats into envelope with field-level details
3. **Custom `HTTPException` handler** — wraps FastAPI HTTPExceptions in envelope format
4. **Database `IntegrityError` handler** — catches SQLAlchemy integrity errors (unique violations, FK violations), returns 409

### Frontend Error Strategy

1. **Network errors** — `fetch` throws on network failure; caught in try/catch, returned as `{ success: false, message: "Network error: ..." }`
2. **Timeout** — `AbortController` with configurable timeout; caught as `{ success: false, message: "Request timed out" }`
3. **401 responses** — trigger token refresh via Keycloak SDK; if refresh fails, redirect to login
4. **Store-level** — all stores set `error` field on `success: false` responses; UI components read `error` to display toasts/alerts

---

## Testing Strategy

### Property-Based Testing

This feature is suitable for property-based testing. The backend already includes `hypothesis>=6.100` in requirements.txt. The frontend will use `fast-check` for TypeScript property tests.

**Backend (Python — Hypothesis):**
- Properties 1-12 (backend logic: soft delete, workspace isolation, pagination, validation, auth, envelope)
- Minimum 100 iterations per property
- Tag format: `# Feature: backend-schema-zustand-integration, Property N: <title>`

**Frontend (TypeScript — fast-check):**
- Properties 13-18 (ApiClient construction/mapping, store CRUD behavior)
- Minimum 100 iterations per property
- Tag format: `// Feature: backend-schema-zustand-integration, Property N: <title>`

### Unit Tests (Example-Based)

| Area | Tests |
|------|-------|
| Auth dependency | Valid token → user resolved; expired token → 401; missing header → 401 |
| Workspace dependency | Valid header + membership → context; no membership → 400; missing header → 400 |
| Custom actions | POST /connections/{id}/test → returns test result; POST /sources/{id}/sync → creates transfer_run |
| Pydantic schemas | Specific valid/invalid payloads for each resource |
| ApiClient | 401 triggers refresh; network error returns envelope; timeout aborts |

### Integration Tests

| Area | Tests |
|------|-------|
| Full CRUD flow | Create → Read → Update → Delete for each resource |
| Custom endpoints | Test connection, sync, execute pipeline, run agent, validate contract |
| Pagination | Cursor traversal across pages; offset with various page sizes |
| Multi-tenant | Cross-workspace access returns 404; same-workspace access succeeds |
| Alembic migrations | Upgrade/downgrade cycle succeeds without data loss |

### Test Infrastructure

- **Backend**: `pytest` + `hypothesis` + `httpx.AsyncClient` (TestClient) + SQLite in-memory for unit tests, PostgreSQL for integration
- **Frontend**: `vitest` + `fast-check` + `msw` (Mock Service Worker) for API mocking
- **CI**: Run property tests with `--hypothesis-seed=0` for reproducibility; run `vitest --run` for single execution
