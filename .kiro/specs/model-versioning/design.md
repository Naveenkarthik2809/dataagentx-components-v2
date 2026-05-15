# Design Document: Model Versioning

## Overview

This document describes the architecture for the Model Versioning feature, which adds a dedicated `model_versions` table to capture full JSONB snapshots of semantic and domain models at deploy time. The design is fully isolated in new files, uses a single router with a `model_type` discriminator, and supports version creation, listing, retrieval, and restoration.

## Architecture

The feature follows the existing layered architecture:

```
Frontend (Next.js + Zustand)          Backend (FastAPI + SQLAlchemy)
┌─────────────────────────┐           ┌──────────────────────────────┐
│ VersionHistoryPanel     │           │ Router: model_versions.py    │
│ Deploy Dialog (patch)   │──HTTP──▶  │   POST /versions             │
│ version-store.ts        │           │   GET  /versions             │
└─────────────────────────┘           │   GET  /versions/{id}        │
                                      │   POST /versions/{id}/restore│
                                      ├──────────────────────────────┤
                                      │ Service: model_versions.py   │
                                      │   create_version()           │
                                      │   list_versions()            │
                                      │   get_version()              │
                                      │   restore_version()          │
                                      ├──────────────────────────────┤
                                      │ Model: model_version.py      │
                                      │   ModelVersion (SQLAlchemy)   │
                                      ├──────────────────────────────┤
                                      │ PostgreSQL                   │
                                      │   model_versions table       │
                                      └──────────────────────────────┘
```

## Components and Interfaces

### 1. Database Model — `ModelVersion`

**File:** `backend/app/models/model_version.py`

A new SQLAlchemy model inheriting from `Base` and `BaseModel` (same pattern as `SemanticModel`, `DomainModel`). This gives us UUID v7 PK, workspace scoping, audit columns, and soft delete for free.

```python
from enum import Enum as PyEnum

class ModelType(str, PyEnum):
    """Extensible string enum for model types."""
    SEMANTIC = "semantic"
    DOMAIN = "domain"
```

```python
class ModelVersion(Base, BaseModel):
    __tablename__ = "model_versions"

    model_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    model_type: Mapped[str] = mapped_column(Text, nullable=False)
    version_number: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    snapshot: Mapped[dict] = mapped_column(JSONB, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "model_type IN ('semantic', 'domain')",
            name="ck_model_versions_model_type",
        ),
        Index(
            "idx_model_versions_model_lookup",
            "workspace_id", "model_id", "model_type",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_model_versions_created_at",
            "workspace_id", "model_id", "created_at",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
```

### 2. Pydantic Schemas

**File:** `backend/app/schemas/model_version.py`

```python
class ModelType(str, PyEnum):
    SEMANTIC = "semantic"
    DOMAIN = "domain"

class ModelVersionCreate(SchemaBase):
    model_id: uuid.UUID
    model_type: ModelType
    version_number: str  # validated non-empty via validator
    description: Optional[str] = None
    snapshot: dict

    @field_validator("version_number")
    @classmethod
    def version_number_not_empty(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("version_number must not be empty")
        return v.strip()

class ModelVersionListItem(SchemaBase):
    id: uuid.UUID
    model_id: uuid.UUID
    model_type: ModelType
    version_number: str
    description: Optional[str] = None
    created_at: datetime
    created_by: Optional[uuid.UUID] = None

class ModelVersionResponse(ModelVersionListItem):
    workspace_id: uuid.UUID
    snapshot: dict
    updated_at: datetime
    deleted_at: Optional[datetime] = None
```

### 3. Service Layer

**File:** `backend/app/services/model_versions.py`

The service encapsulates business logic beyond simple CRUD:

```python
class ModelVersionService:
    def create_version(
        self, db: Session, workspace_id: UUID, user_id: UUID, data: ModelVersionCreate
    ) -> ModelVersion:
        """
        1. Validate model_id exists in workspace (query SemanticModel or DomainModel based on model_type)
        2. Build snapshot from model's current JSONB fields
        3. Create ModelVersion record
        """
        ...

    def list_versions(
        self, db: Session, workspace_id: UUID, model_id: UUID, model_type: str,
        pagination: PaginationParams
    ) -> tuple[list[ModelVersion], PaginationMeta]:
        """
        Query model_versions filtered by workspace_id + model_id + model_type,
        ordered by created_at DESC.
        """
        ...

    def get_version(
        self, db: Session, workspace_id: UUID, version_id: UUID
    ) -> ModelVersion:
        """Fetch single version by id, scoped to workspace. 404 if not found."""
        ...

    def restore_version(
        self, db: Session, workspace_id: UUID, user_id: UUID, version_id: UUID
    ) -> dict:
        """
        1. Fetch the version record (404 if not found/wrong workspace)
        2. Load the parent model (SemanticModel or DomainModel)
        3. Overwrite parent model's JSONB fields with snapshot values
        4. Update parent model's `version` field to version_number
        5. Create a NEW version record capturing the post-restore state
        6. Commit and return updated model data
        """
        ...
```

**Snapshot field mapping:**

| Model Type | JSONB fields captured in snapshot |
|---|---|
| `semantic` | `tables`, `mappings`, `relations`, `validation_rules`, `metrics`, `security`, `versions` |
| `domain` | `entities`, `events`, `rules`, `versions` |

### 4. Router

**File:** `backend/app/routers/model_versions.py`

Single router handling both semantic and domain models via the `model_type` discriminator:

```python
router = APIRouter(dependencies=[Depends(get_current_user)])
service = ModelVersionService()

@router.post("", status_code=201)
async def create_version(body: ModelVersionCreate, ...):
    ...

@router.get("")
async def list_versions(
    model_id: str = Query(...),
    model_type: ModelType = Query(...),
    ...
):
    ...

@router.get("/{id}")
async def get_version(id: str, ...):
    ...

@router.post("/{id}/restore")
async def restore_version(id: str, ...):
    ...
```

**Registration in `main.py`:**
```python
{"router": model_versions.router, "prefix": "/api/v1/versions", "tags": ["Model Versions"]},
```

### 5. Frontend — Version Store

**File:** `frontend/stores/version-store.ts`

```typescript
interface VersionEntry {
  id: string;
  model_id: string;
  model_type: "semantic" | "domain";
  version_number: string;
  description: string | null;
  created_at: string;
  created_by: string | null;
}

interface VersionStoreState {
  versions: VersionEntry[];
  loading: boolean;
  error: string | null;
}

interface VersionStoreActions {
  fetchVersions: (modelId: string, modelType: string) => Promise<void>;
  createVersion: (payload: CreateVersionPayload) => Promise<void>;
  restoreVersion: (versionId: string) => Promise<void>;
  reset: () => void;
}
```

The store uses `apiClient.get("/versions", { model_id, model_type })` for listing, `apiClient.post("/versions", body)` for creation, and `apiClient.post(`/versions/${id}/restore`)` for restoration.

### 6. Frontend — VersionHistoryPanel Component

**File:** `frontend/components/models/version-history-panel.tsx`

A reusable component that accepts `modelId` and `modelType` props:

```typescript
interface VersionHistoryPanelProps {
  modelId: string;
  modelType: "semantic" | "domain";
  onRestoreComplete?: () => void; // callback to refresh parent model data
}
```

**Behavior:**
- On mount, calls `fetchVersions(modelId, modelType)` from the version store
- Renders a chronological list with `version_number`, `description`, `created_at`, `created_by`
- Each entry has a "Restore" button
- Restore triggers a confirmation dialog, then calls `restoreVersion(id)`
- Shows loading spinner while fetching
- Shows error toast on failure

### 7. Deploy Dialog Integration

The existing Deploy Dialog receives a minimal patch:
- Add a `<Input>` field for `version_number` (required, non-empty validation)
- After the existing deploy logic completes successfully, fire a single `apiClient.post("/versions", { model_id, model_type, version_number, description, snapshot })` call

## Data Models

### `model_versions` Table Schema

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID v7 | PK, auto-generated |
| `workspace_id` | UUID | FK → workspaces.id, NOT NULL |
| `model_id` | UUID | NOT NULL (logical FK, not enforced) |
| `model_type` | TEXT | NOT NULL, CHECK IN ('semantic', 'domain') |
| `version_number` | TEXT | NOT NULL |
| `description` | TEXT | NULLABLE |
| `snapshot` | JSONB | NOT NULL |
| `created_at` | TIMESTAMPTZ | NOT NULL, default now() |
| `updated_at` | TIMESTAMPTZ | NOT NULL, default now() |
| `created_by` | UUID | FK → users.id, NULLABLE |
| `updated_by` | UUID | FK → users.id, NULLABLE |
| `deleted_at` | TIMESTAMPTZ | NULLABLE (soft delete) |

### Indexes

1. `idx_model_versions_model_lookup` — composite on `(workspace_id, model_id, model_type)` WHERE `deleted_at IS NULL`
2. `idx_model_versions_created_at` — composite on `(workspace_id, model_id, created_at)` WHERE `deleted_at IS NULL` for efficient descending-order listing

## Interfaces

### REST API Endpoints

| Method | Path | Request | Response |
|---|---|---|---|
| POST | `/api/v1/versions` | `ModelVersionCreate` body | 201 + `ModelVersionResponse` |
| GET | `/api/v1/versions?model_id=&model_type=` | Query params | 200 + `ModelVersionListItem[]` + pagination meta |
| GET | `/api/v1/versions/{id}` | Path param | 200 + `ModelVersionResponse` |
| POST | `/api/v1/versions/{id}/restore` | Path param | 200 + updated parent model data |

### Error Responses

| Scenario | Status | Message |
|---|---|---|
| Empty/missing `version_number` | 422 | "version_number must not be empty" |
| Invalid `model_type` | 422 | Pydantic validation error |
| `model_id` not found in workspace | 404 | "Resource not found" |
| `version_id` not found in workspace | 404 | "Resource not found" |

## Error Handling

1. **Validation errors** — Pydantic validators on `ModelVersionCreate` handle empty `version_number` and invalid `model_type`, returning 422 automatically via FastAPI's validation error handler.
2. **Not found** — Service raises `HTTPException(404)` when model or version doesn't exist in the workspace.
3. **Workspace isolation** — All queries filter by `workspace_id` from the request context, preventing cross-tenant access.
4. **Restore atomicity** — The restore operation runs within a single DB transaction (SQLAlchemy session commit). If any step fails, the transaction rolls back.
5. **Frontend error handling** — The version store catches API errors and sets `error` state. The `VersionHistoryPanel` displays error messages via toast notifications.

## Testing Strategy

**Property-based tests** validate universal invariants across randomized inputs:
- Version creation snapshot completeness (Property 1)
- Empty version_number rejection (Property 2)
- List ordering invariant (Property 3)
- List response shape — excludes snapshot (Property 4)
- Workspace isolation (Property 5)
- Restore round-trip correctness (Property 6)
- Invalid model_type rejection (Property 7)

**Unit tests** cover specific examples and edge cases:
- POST /versions with valid body returns 201
- GET /versions with no results returns empty list + 200
- GET /versions/{id} for non-existent id returns 404
- POST /versions/{id}/restore for non-existent id returns 404
- ModelType enum has exactly "semantic" and "domain" values
- Deploy Dialog renders version_number input field
- VersionHistoryPanel shows restore button on selection
- VersionHistoryPanel shows loading indicator while fetching
- VersionHistoryPanel shows error message on restore failure

**Integration tests** verify end-to-end flows:
- Full deploy → version creation → list → restore cycle
- Frontend store correctly calls API endpoints

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Version creation captures complete snapshot

*For any* valid semantic or domain model with arbitrary JSONB field values, creating a version SHALL produce a record whose `snapshot` field contains an exact copy of all the model's JSONB fields, and whose `model_id`, `model_type`, `version_number`, `workspace_id`, `created_by`, and `created_at` fields are all correctly populated.

**Validates: Requirements 1.1, 1.5**

### Property 2: Empty version_number rejection

*For any* string that is empty or composed entirely of whitespace characters, submitting it as `version_number` to the version creation endpoint SHALL result in a 422 validation error, and no version record SHALL be created.

**Validates: Requirements 1.3, 5.2**

### Property 3: Version list ordering

*For any* model with multiple version records, the list endpoint SHALL return versions ordered by `created_at` descending, such that for every consecutive pair of items (i, i+1) in the response, `items[i].created_at >= items[i+1].created_at`.

**Validates: Requirements 2.2**

### Property 4: Version list excludes snapshot

*For any* version list response, each item in the returned array SHALL contain `id`, `version_number`, `description`, `created_at`, and `created_by` fields, and SHALL NOT contain the `snapshot` field.

**Validates: Requirements 2.3**

### Property 5: Workspace isolation

*For any* two distinct workspaces A and B, version records created in workspace A SHALL never appear in list or get responses when queried from workspace B, and restore attempts from workspace B on versions belonging to workspace A SHALL return 404.

**Validates: Requirements 2.5, 4.5**

### Property 6: Restore round-trip

*For any* model and any previously created version, restoring that version SHALL make the model's JSONB fields exactly equal to the version's snapshot values, AND the model's `version` field SHALL equal the restored version's `version_number`.

**Validates: Requirements 4.2, 4.3**

### Property 7: Invalid model_type rejection

*For any* string that is not a valid `ModelType` enum value (i.e., not "semantic" or "domain"), submitting it as `model_type` to any versioning endpoint SHALL result in a 422 validation error.

**Validates: Requirements 7.2, 7.3**

### Property 8: Version history panel displays all fields

*For any* list of version entries, the `VersionHistoryPanel` component SHALL render the `version_number`, `description`, `created_at`, and `created_by` for each entry in the list.

**Validates: Requirements 6.1**
