# Design Document: CRUD Response & Zustand Integration

## Architecture Overview

This feature standardizes the full-stack CRUD integration across three layers:

1. **Backend routers** → use `GenericCRUDService` + `response.py` helpers for consistent API envelopes
2. **Pydantic schemas** → validate request bodies and serialize responses
3. **Frontend Zustand stores** → implement `BaseStoreActions` pattern with correct API paths

All API responses follow the envelope: `{ success, data, message, meta, requestId, timestamp }`.

---

## Component Architecture

### Backend Components

```
backend/app/
├── core/
│   ├── response.py          # success_response, error_response, validation_error_response
│   ├── workspace.py         # WorkspaceContext dependency
│   └── pagination.py        # PaginationParams, PaginationMeta
├── services/
│   ├── base.py              # GenericCRUDService (list/get/create/update/delete)
│   └── jsonb_sub_entity.py  # NEW: JsonbSubEntityService for JSONB array CRUD
├── schemas/
│   └── workspaces.py        # WorkspaceCreate, WorkspaceUpdate, WorkspaceResponse (exists)
├── routers/
│   ├── workspaces.py        # REFACTORED: use GenericCRUDService + response helpers
│   └── agents.py            # EXTENDED: add sub-entity endpoints
└── models/
    └── workspaces.py        # Workspace SQLAlchemy model (exists)
```

### Frontend Components

```
frontend/
├── lib/api/
│   ├── client.ts            # RealApiClient singleton (exists)
│   └── types.ts             # ApiEnvelope, PaginationMeta, ApiClient (exists)
├── stores/
│   ├── types.ts             # BaseStoreState, BaseStoreActions (exists)
│   ├── workspace-store.ts   # REFACTORED: add BaseStoreActions CRUD
│   ├── data-sources-store.ts    # FIXED: /data-endpoints?direction=source
│   ├── destinations-store.ts    # FIXED: /data-endpoints?direction=destination
│   ├── connectors-store.ts      # FIXED: /connections
│   ├── operations-store.ts      # FIXED: /operations
│   ├── tools-store.ts           # FIXED: /agents/{agentId}/tools
│   ├── prompts-store.ts         # FIXED: /agents/{agentId}/prompts
│   ├── agent-runs-store.ts      # FIXED: /transfer-runs?runner_type=agent (read-only)
│   ├── semantic-model-store.ts  # REFACTORED: real API calls
│   ├── domain-modeler-store.ts  # REFACTORED: real API calls
│   ├── notifications-store.ts   # NEW
│   ├── policies-store.ts        # NEW
│   ├── schema-lineage-store.ts  # NEW
│   ├── contracts-store.ts       # NEW
│   ├── data-endpoints-store.ts  # NEW
│   └── users-store.ts           # NEW
```

---

## Detailed Design

### 1. Workspace Router Refactor (Requirements 1, 3, 7, 11)

The workspace router is refactored to use `GenericCRUDService` and `response.py` helpers, matching the pattern established by the agents router.

```python
# backend/app/routers/workspaces.py

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, UserContext
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import success_response, error_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.workspaces import Workspace, User, WorkspaceMember
from app.schemas.workspaces import WorkspaceCreate, WorkspaceUpdate, WorkspaceResponse
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Workspace)


@router.get("")
async def list_workspaces(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
):
    items, meta = service.list(db, ctx.workspace_id, pagination)
    return success_response(
        data=[WorkspaceResponse.model_validate(w).model_dump() for w in items],
        meta=meta.to_dict(),
    )


@router.get("/{id}")
async def get_workspace(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=WorkspaceResponse.model_validate(item).model_dump())


@router.post("", status_code=201)
async def create_workspace(
    body: WorkspaceCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=WorkspaceResponse.model_validate(item).model_dump(),
        status_code=201,
    )


@router.put("/{id}")
async def update_workspace(
    id: str,
    body: WorkspaceUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=WorkspaceResponse.model_validate(item).model_dump())


@router.delete("/{id}", status_code=204)
async def delete_workspace(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Legacy Endpoints (preserved for backward compatibility) ──────────────────

@router.get("/me")
async def list_my_workspaces(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # ... existing logic, but wrapped in success_response/error_response ...

@router.post("/provision")
async def provision_workspace(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # ... existing logic, but wrapped in success_response/error_response ...
```

**Key decisions:**
- `/me` and `/provision` endpoints are preserved but refactored to use response helpers
- Standard CRUD endpoints use `WorkspaceContext` for workspace-scoped access
- `GenericCRUDService` handles soft-delete, audit columns, and pagination
- Route ordering: `/me` and `/provision` must be registered before `/{id}` to avoid path conflicts

---

### 2. Workspace Pydantic Schemas (Requirement 2)

The existing `backend/app/schemas/workspaces.py` already defines `WorkspaceCreate`, `WorkspaceUpdate`, and `WorkspaceResponse`. The schemas need minor adjustments:

- `WorkspaceCreate`: Make `owner_id` optional (auto-populated from `ctx.user.user_id`)
- Remove `plan`, `status`, `member_count` from `WorkspaceCreate` (server-managed fields)
- Keep `name` and `slug` as required; `description` and `settings` as optional

```python
class WorkspaceCreate(SchemaBase):
    name: str
    slug: str
    description: Optional[str] = None
    settings: WorkspaceSettings = WorkspaceSettings()


class WorkspaceUpdate(SchemaBase):
    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    settings: Optional[WorkspaceSettings] = None
```

---

### 3. JSONB Sub-Entity CRUD Service (Requirement 9)

A new `JsonbSubEntityService` handles CRUD operations on JSONB array columns within a parent entity.

```python
# backend/app/services/jsonb_sub_entity.py

import uuid as uuid_mod
from typing import Any, Type
from fastapi import HTTPException
from sqlalchemy.orm import Session


class JsonbSubEntityService:
    """
    CRUD operations on a JSONB array column of a parent entity.
    
    Each sub-entity is a dict with at minimum an 'id' field (UUID string).
    Operations read the array, mutate it, and write it back atomically.
    """

    def __init__(self, parent_model: Type[Any], array_field: str):
        self.parent_model = parent_model
        self.array_field = array_field

    def _get_parent(self, db: Session, parent_id: uuid_mod.UUID, workspace_id: uuid_mod.UUID) -> Any:
        record = (
            db.query(self.parent_model)
            .filter(
                self.parent_model.id == parent_id,
                self.parent_model.workspace_id == workspace_id,
                self.parent_model.deleted_at.is_(None),
            )
            .first()
        )
        if not record:
            raise HTTPException(status_code=404, detail="Parent resource not found")
        return record

    def list(self, db: Session, parent_id: uuid_mod.UUID, workspace_id: uuid_mod.UUID) -> list[dict]:
        parent = self._get_parent(db, parent_id, workspace_id)
        return getattr(parent, self.array_field) or []

    def create(
        self, db: Session, parent_id: uuid_mod.UUID, workspace_id: uuid_mod.UUID, data: dict
    ) -> list[dict]:
        parent = self._get_parent(db, parent_id, workspace_id)
        items = list(getattr(parent, self.array_field) or [])
        data["id"] = str(uuid_mod.uuid4())
        items.append(data)
        setattr(parent, self.array_field, items)
        db.commit()
        db.refresh(parent)
        return getattr(parent, self.array_field)

    def update(
        self, db: Session, parent_id: uuid_mod.UUID, workspace_id: uuid_mod.UUID,
        item_id: str, data: dict
    ) -> list[dict]:
        parent = self._get_parent(db, parent_id, workspace_id)
        items = list(getattr(parent, self.array_field) or [])
        found = False
        for i, item in enumerate(items):
            if item.get("id") == item_id:
                items[i] = {**item, **data, "id": item_id}
                found = True
                break
        if not found:
            raise HTTPException(status_code=404, detail="Sub-entity not found")
        setattr(parent, self.array_field, items)
        db.commit()
        db.refresh(parent)
        return getattr(parent, self.array_field)

    def delete(
        self, db: Session, parent_id: uuid_mod.UUID, workspace_id: uuid_mod.UUID, item_id: str
    ) -> None:
        parent = self._get_parent(db, parent_id, workspace_id)
        items = list(getattr(parent, self.array_field) or [])
        new_items = [item for item in items if item.get("id") != item_id]
        if len(new_items) == len(items):
            raise HTTPException(status_code=404, detail="Sub-entity not found")
        setattr(parent, self.array_field, new_items)
        db.commit()
```

**Agent router extension:**

```python
# Added to backend/app/routers/agents.py

from app.services.jsonb_sub_entity import JsonbSubEntityService

tools_service = JsonbSubEntityService(Agent, "tools")
prompts_service = JsonbSubEntityService(Agent, "prompts")
rag_service = JsonbSubEntityService(Agent, "rag_contexts")


@router.get("/{id}/tools")
async def list_tools(id: str, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    items = tools_service.list(db, UUID(id), ctx.workspace_id)
    return success_response(data=items)


@router.post("/{id}/tools", status_code=201)
async def create_tool(id: str, body: dict, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    items = tools_service.create(db, UUID(id), ctx.workspace_id, body)
    return success_response(data=items, status_code=201)


@router.put("/{id}/tools/{tool_id}")
async def update_tool(id: str, tool_id: str, body: dict, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    items = tools_service.update(db, UUID(id), ctx.workspace_id, tool_id, body)
    return success_response(data=items)


@router.delete("/{id}/tools/{tool_id}", status_code=204)
async def delete_tool(id: str, tool_id: str, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)):
    tools_service.delete(db, UUID(id), ctx.workspace_id, tool_id)

# Same pattern for /prompts and /rag-contexts
```

---

### 4. Workspace Zustand Store Standardization (Requirement 4)

The workspace store is extended to implement `BaseStoreActions` while preserving existing provisioning and active workspace logic.

```typescript
// frontend/stores/workspace-store.ts — additions

interface WorkspaceActions extends BaseStoreActions<Workspace> {
  // Existing actions preserved
  fetchWorkspaces: () => Promise<void>;  // legacy alias for fetch
  provisionWorkspace: (userName: string) => Promise<Workspace | null>;
  setActiveWorkspace: (id: string) => void;
  // ... other existing actions
}

// BaseStoreActions implementation:
fetch: async (params) => {
  set({ loading: true, error: null });
  try {
    const res = await apiClient.get<Workspace[]>("/workspaces", params);
    set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
},
create: async (item) => { /* POST /workspaces */ },
update: async (id, item) => { /* PUT /workspaces/{id} */ },
remove: async (id) => { /* DELETE /workspaces/{id} */ },
```

---

### 5. Frontend Store Path Corrections (Requirements 8, 10)

| Store | Current Path | Correct Path |
|-------|-------------|--------------|
| `data-sources-store` | `/data/sources` | `/data-endpoints?direction=source` |
| `destinations-store` | `/data/destinations` | `/data-endpoints?direction=destination` |
| `connectors-store` | `/connectors` | `/connections` |
| `operations-store` | `/operations/alerts` | `/operations` |
| `tools-store` | `/agent-tools` | `/agents/{agentId}/tools` |
| `prompts-store` | `/prompts` | `/agents/{agentId}/prompts` |
| `agent-runs-store` | `/agent-runs` | `/transfer-runs?runner_type=agent` |

**Tools/Prompts store interface change:**

```typescript
// frontend/stores/tools-store.ts
export interface ToolsActions extends BaseStoreActions<AgentTool> {
  // agentId is required for all CRUD operations
  fetch: (params?: Record<string, unknown> & { agentId: string }) => Promise<void>;
  create: (item: Partial<AgentTool> & { agentId: string }) => Promise<void>;
  update: (id: string, item: Partial<AgentTool> & { agentId: string }) => Promise<void>;
  remove: (id: string, params?: { agentId: string }) => Promise<void>;
  // ... other actions
}

// Implementation:
fetch: async (params) => {
  const { agentId, ...rest } = params ?? {};
  set({ loading: true, error: null });
  try {
    const res = await apiClient.get<AgentTool[]>(`/agents/${agentId}/tools`, rest);
    set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
},
```

---

### 6. Agent Runs Store — Read-Only (Requirement 14)

```typescript
// frontend/stores/agent-runs-store.ts

export interface ReadOnlyStoreState<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  selectedItem: T | null;
  meta: PaginationMeta | null;
}

export interface ReadOnlyStoreActions<T> {
  fetch: (params?: Record<string, unknown>) => Promise<void>;
  setSelected: (item: T | null) => void;
  reset: () => void;
}

// Implementation:
fetch: async (params) => {
  set({ loading: true, error: null });
  try {
    const res = await apiClient.get<AgentRun[]>("/transfer-runs", {
      runner_type: "agent",
      ...params,
    });
    set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
},
// No create, update, or remove actions
```

---

### 7. Semantic Model Store API Integration (Requirement 12)

The semantic model store replaces local-only CRUD with real API calls while preserving wizard UI state locally.

```typescript
// Key changes to frontend/stores/semantic-model-store.ts

fetch: async (params) => {
  set({ loading: true, error: null });
  try {
    const res = await apiClient.get<DataModel[]>("/semantic-models", params);
    set({ data: res.data ?? [], loading: false });
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
},

// Sub-resource updates:
saveTables: async (modelId: string, tables: SemanticTable[]) => {
  set({ loading: true, error: null });
  try {
    await apiClient.put(`/semantic-models/${modelId}/tables`, tables);
    set((s) => ({ modelTables: { ...s.modelTables, [modelId]: tables }, loading: false }));
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
},
// Same pattern for mappings, relations, rules, metrics, security
```

**Wizard state remains local** (wizardActive, wizardStep, wizardModelName, etc.) — no API persistence needed for transient UI state.

---

### 8. Domain Modeler Store API Integration (Requirement 13)

Same pattern as semantic model store:

```typescript
// Key changes to frontend/stores/domain-modeler-store.ts

fetch: async (params) => {
  set({ loading: true, error: null });
  try {
    const res = await apiClient.get<DomainModel[]>("/domain-models", params);
    set({ data: res.data ?? [], loading: false });
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
},

// Sub-resource updates:
saveEntities: async (modelId: string, entities: Entity[]) => {
  await apiClient.put(`/domain-models/${modelId}/entities`, entities);
},
saveEvents: async (modelId: string, events: DomainEvent[]) => {
  await apiClient.put(`/domain-models/${modelId}/events`, events);
},
saveRules: async (modelId: string, rules: BusinessRule[]) => {
  await apiClient.put(`/domain-models/${modelId}/rules`, rules);
},
```

**Builder UI state remains local** (activeTab, eventBuilderStep, editingEvent, etc.).

---

### 9. Missing Frontend Stores (Requirement 5)

Each new store follows the exact same pattern as `agents-store.ts`:

```typescript
// Template for new stores (e.g., frontend/stores/notifications-store.ts)

import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import type { BaseStoreState, BaseStoreActions } from "./types";

interface Notification { id: string; /* entity-specific fields */ }

type NotificationsStore = BaseStoreState<Notification> & BaseStoreActions<Notification>;

const initialState: BaseStoreState<Notification> = {
  data: [], loading: false, error: null, selectedItem: null, meta: null,
};

export const useNotificationsStore = create<NotificationsStore>((set, get) => ({
  ...initialState,
  fetch: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await apiClient.get<Notification[]>("/notifications", params);
      set({ data: res.data ?? [], meta: res.meta ?? null, loading: false });
    } catch (e) { set({ error: (e as Error).message, loading: false }); }
  },
  create: async (item) => { /* POST /notifications */ },
  update: async (id, item) => { /* PUT /notifications/{id} */ },
  remove: async (id) => { /* DELETE /notifications/{id} with error handling */ },
  setSelected: (item) => set({ selectedItem: item }),
  reset: () => set(initialState),
}));
```

New stores to create: `notifications-store.ts`, `policies-store.ts`, `schema-lineage-store.ts`, `contracts-store.ts`, `data-endpoints-store.ts`, `users-store.ts`.

---

### 10. Store Error Handling Standardization (Requirement 6)

All stores must follow this pattern for the `remove` action (currently some silently fail):

```typescript
remove: async (id) => {
  set({ loading: true, error: null });
  try {
    const res = await apiClient.delete(`/entity/${id}`);
    if (res.success) {
      set((s) => ({
        data: s.data.filter((d) => d.id !== id),
        selectedItem: s.selectedItem?.id === id ? null : s.selectedItem,
        loading: false,
      }));
    } else {
      set({ error: res.message, loading: false });
    }
  } catch (e) {
    set({ error: (e as Error).message, loading: false });
  }
},
```

---

## Data Models

### API Envelope (all responses)

```typescript
interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  meta?: PaginationMeta;
  requestId?: string;   // injected by middleware
  timestamp?: string;   // injected by middleware
}
```

### JSONB Sub-Entity Shape

```typescript
interface SubEntity {
  id: string;          // UUID assigned by server on create
  [key: string]: any;  // entity-specific fields (name, type, config, etc.)
}
```

---

## Error Handling

| Layer | Error Type | Handling |
|-------|-----------|----------|
| Backend router | Validation error (422) | FastAPI auto-returns Pydantic validation errors |
| Backend router | Not found (404) | `GenericCRUDService` raises `HTTPException(404)` |
| Backend router | Unexpected error (500) | Global exception handler returns `error_response` |
| Frontend store | API returns `success: false` | Set `error` state to `res.message` |
| Frontend store | Network/timeout error | Set `error` state to exception message |
| Frontend store | 401 Unauthorized | `RealApiClient` dispatches `auth:unauthorized` event |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: API Envelope Structure Consistency

For any backend router endpoint and any valid request, the response SHALL be a JSON object containing exactly the fields `success` (boolean), `data` (any), `message` (string), and `meta` (object or null).

**Validates: Requirements 1.1, 1.2, 1.4, 1.5, 3.1, 3.2, 3.3, 3.4, 11.2, 11.3, 11.4**

### Property 2: Workspace Schema Validation Round-Trip

For any valid `WorkspaceCreate` payload (with required `name` and `slug`), creating a workspace and then fetching it by ID SHALL return a `WorkspaceResponse` containing all the original fields plus server-assigned `id`, `created_at`, and `updated_at`.

**Validates: Requirements 2.1, 2.3**

### Property 3: Invalid Payload Rejection

For any payload missing required fields (`name` or `slug` for WorkspaceCreate) or containing fields with incorrect types, the workspace Create/Update endpoint SHALL return status code 422 with `success: false`.

**Validates: Requirements 2.2, 2.4**

### Property 4: Not-Found Returns 404

For any UUID that does not correspond to an existing non-deleted resource (workspace, agent, or sub-entity), the corresponding GET, PUT, or DELETE endpoint SHALL return status code 404 with `success: false`.

**Validates: Requirements 1.7, 9.13, 9.14**

### Property 5: JSONB Sub-Entity Create Appends with UUID

For any valid sub-entity payload and any existing agent, creating a sub-entity (tool, prompt, or rag_context) SHALL increase the JSONB array length by exactly one, and the new item SHALL have a valid UUID `id` field that was not present in the array before the operation.

**Validates: Requirements 9.1, 9.5, 9.9, 9.15**

### Property 6: JSONB Sub-Entity Update Preserves Array Length

For any existing sub-entity within an agent's JSONB array, updating that sub-entity SHALL preserve the array length and modify only the targeted item (identified by `id`), leaving all other items unchanged.

**Validates: Requirements 9.2, 9.6, 9.10**

### Property 7: JSONB Sub-Entity Delete Reduces Array Length

For any existing sub-entity within an agent's JSONB array, deleting that sub-entity SHALL reduce the array length by exactly one, and the deleted item's `id` SHALL no longer appear in the array.

**Validates: Requirements 9.3, 9.7, 9.11**

### Property 8: Store Loading State Lifecycle

For any Zustand store implementing `BaseStoreActions` and any `fetch` invocation, the store SHALL transition through states: `{loading: true, error: null}` → either `{loading: false, data: [...], error: null}` on success or `{loading: false, error: <message>}` on failure.

**Validates: Requirements 6.1, 6.2, 6.3, 12.12, 12.13, 13.9, 13.10, 14.8**

### Property 9: Store Create Appends Item

For any Zustand store implementing `BaseStoreActions` and any successful `create` call, the `data` array length SHALL increase by exactly one, and the new item SHALL be present in the array.

**Validates: Requirements 6.4**

### Property 10: Store Update Replaces Item

For any Zustand store implementing `BaseStoreActions`, any item in the `data` array, and any successful `update` call for that item's ID, the item at that ID SHALL reflect the updated fields and the array length SHALL remain unchanged.

**Validates: Requirements 6.5**

### Property 11: Store Remove Filters Item and Clears Selection

For any Zustand store implementing `BaseStoreActions`, any item in the `data` array, and any successful `remove` call for that item's ID, the `data` array length SHALL decrease by exactly one, the removed ID SHALL not appear in the array, and if `selectedItem.id` matched the removed ID then `selectedItem` SHALL be null.

**Validates: Requirements 6.6, 8.4**

### Property 12: Soft-Delete Excludes from List

For any workspace that has been soft-deleted (DELETE returns 204), subsequent list requests SHALL NOT include that workspace in the returned `data` array.

**Validates: Requirements 1.3**
