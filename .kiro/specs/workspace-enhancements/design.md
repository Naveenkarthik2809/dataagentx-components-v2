# Design Document: Workspace Enhancements

## Architecture Overview

This feature spans the full stack, touching the PostgreSQL schema, FastAPI backend, and Next.js frontend. The changes are additive — new columns, updated schemas, a commented-out UI section, and a new inline edit capability on the workspace detail view.

```
┌─────────────────────────────────────────────────────────────────┐
│  Frontend (Next.js + React + TypeScript)                        │
│                                                                 │
│  ┌──────────────────┐   ┌──────────────────────────────────┐   │
│  │ WorkspaceSetup   │   │ WorkspaceDetailView              │   │
│  │ Form             │   │  ┌─────────────────────────────┐ │   │
│  │ - name, slug,    │   │  │ HeaderCard (read-only)      │ │   │
│  │   desc, region,  │   │  │  ↕ toggle                   │ │   │
│  │   timezone       │   │  │ InlineEditForm (editable)   │ │   │
│  │ - Source Storage  │   │  └─────────────────────────────┘ │   │
│  │   (commented out)│   │                                    │   │
│  └────────┬─────────┘   └──────────────┬───────────────────┘   │
│           │                             │                       │
│           ▼                             ▼                       │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ Workspace Store (Zustand)                                │   │
│  │ - create() → POST /workspaces                            │   │
│  │ - update() → PUT /workspaces/:id                         │   │
│  └────────────────────────────┬─────────────────────────────┘   │
└───────────────────────────────┼─────────────────────────────────┘
                                │ HTTP (JSON)
┌───────────────────────────────┼─────────────────────────────────┐
│  Backend (FastAPI + SQLAlchemy)│                                 │
│                               ▼                                 │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ Router: /workspaces                                      │   │
│  │ - POST /workspaces (WorkspaceCreate schema)              │   │
│  │ - PUT /workspaces/:id (WorkspaceUpdate schema)           │   │
│  └────────────────────────────┬─────────────────────────────┘   │
│                               ▼                                 │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ Model: Workspace (SQLAlchemy)                            │   │
│  │ + region: Text (nullable)                                │   │
│  │ + timezone: Text (nullable)                              │   │
│  └────────────────────────────┬─────────────────────────────┘   │
│                               ▼                                 │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ PostgreSQL: workspaces table                             │   │
│  │ + region TEXT                                            │   │
│  │ + timezone TEXT                                          │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Components

### 1. Backend: Workspace Model (`backend/app/models/workspaces.py`)

Add two new nullable Text columns to the `Workspace` class:

```python
class Workspace(Base):
    __tablename__ = "workspaces"
    # ... existing columns ...
    region: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    timezone: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
```

### 2. Backend: Alembic Migration

A new migration file adds the columns to the existing table:

```python
def upgrade() -> None:
    op.add_column("workspaces", sa.Column("region", sa.Text(), nullable=True))
    op.add_column("workspaces", sa.Column("timezone", sa.Text(), nullable=True))

def downgrade() -> None:
    op.drop_column("workspaces", "timezone")
    op.drop_column("workspaces", "region")
```

### 3. Backend: Workspace Schemas (`backend/app/schemas/workspaces.py`)

```python
class WorkspaceCreate(SchemaBase):
    name: str
    slug: str
    description: Optional[str] = None
    region: Optional[str] = None      # NEW
    timezone: Optional[str] = None    # NEW
    settings: WorkspaceSettings = WorkspaceSettings()

class WorkspaceUpdate(SchemaBase):
    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    region: Optional[str] = None      # NEW
    timezone: Optional[str] = None    # NEW
    settings: Optional[WorkspaceSettings] = None
```

### 4. Backend: Router Response Serialization (`backend/app/routers/workspaces.py`)

Update `_workspace_to_dict` to include the new fields:

```python
def _workspace_to_dict(w: Workspace) -> dict:
    return {
        "id": str(w.id),
        "name": w.name,
        "slug": w.slug,
        "description": w.description,
        "region": w.region,           # NEW
        "timezone": w.timezone,       # NEW
        "owner_id": str(w.owner_id) if w.owner_id else None,
        "created_at": w.created_at.isoformat() if w.created_at else None,
        "updated_at": w.updated_at.isoformat() if w.updated_at else None,
    }
```

### 5. Frontend: Workspace Store — API-backed Creation

Update the `addWorkspace` action to call the backend API instead of creating locally:

```typescript
addWorkspace: async (data: WorkspaceFormData, sourceStorage: "github" | "gitlab" | null) => {
  set({ loading: true, error: null });
  try {
    const res = await apiClient.post<Record<string, unknown>>("/workspaces", {
      name: data.name,
      slug: data.slug || data.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
      description: data.description || null,
      region: data.region || null,
      timezone: data.timezone || null,
    });
    if (res.success && res.data) {
      const workspace = mapApiWorkspace(res.data);
      set((s) => ({
        workspaces: [...s.workspaces, workspace],
        activeWorkspaceId: workspace.id,
        setupComplete: true,
        showSetupForm: false,
        loading: false,
      }));
      return workspace;
    } else {
      set({ error: res.message, loading: false });
      toast.error(res.message || "Failed to create workspace");
      return null;
    }
  } catch (e) {
    const msg = (e as Error).message;
    set({ error: msg, loading: false });
    toast.error(msg);
    return null;
  }
},
```

### 6. Frontend: Setup Form — Source Storage Commented Out

The Source Storage section (GitHub/GitLab buttons) is wrapped in a block comment:

```tsx
{/* Source Storage — commented out until fully implemented
<div className="flex flex-col gap-3">
  ... GitHub/GitLab buttons ...
</div>
*/}
```

### 7. Frontend: Workspace Detail View — Inline Edit

Add an edit button to the header card and a togglable inline edit form:

```typescript
// State management in WorkspaceDetailView
const [isEditing, setIsEditing] = useState(false);

// Header card gets an edit button
<button onClick={() => setIsEditing(true)} aria-label="Edit workspace">
  <Icon name="edit" size={20} />
</button>

// Conditional rendering
{isEditing ? (
  <InlineEditForm
    workspace={workspace}
    onSave={handleSave}
    onCancel={() => setIsEditing(false)}
  />
) : (
  <HeaderCard workspace={workspace} onEdit={() => setIsEditing(true)} />
)}
```

### 8. Frontend: Name Suffix Utilities

Pure utility functions for handling the "'s Workspace" suffix:

```typescript
const WORKSPACE_SUFFIX = "'s Workspace";

/** Strip the "'s Workspace" suffix to get the base name for editing */
export function stripWorkspaceSuffix(name: string): string {
  if (name.endsWith(WORKSPACE_SUFFIX)) {
    return name.slice(0, -WORKSPACE_SUFFIX.length);
  }
  return name;
}

/** Append "'s Workspace" suffix, avoiding double-append */
export function appendWorkspaceSuffix(baseName: string): string {
  if (baseName.endsWith(WORKSPACE_SUFFIX)) {
    return baseName;
  }
  return baseName + WORKSPACE_SUFFIX;
}
```

## Interfaces

### Backend API Contracts

#### POST /workspaces

**Request Body (WorkspaceCreate):**
```json
{
  "name": "string (required)",
  "slug": "string (required)",
  "description": "string | null",
  "region": "string | null",
  "timezone": "string | null",
  "settings": {}
}
```

**Success Response (201):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "string",
    "slug": "string",
    "description": "string | null",
    "region": "string | null",
    "timezone": "string | null",
    "owner_id": "uuid",
    "created_at": "ISO 8601",
    "updated_at": "ISO 8601"
  }
}
```

#### PUT /workspaces/:id

**Request Body (WorkspaceUpdate):**
```json
{
  "name": "string | undefined",
  "slug": "string | undefined",
  "description": "string | undefined",
  "region": "string | undefined",
  "timezone": "string | undefined"
}
```

**Success Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "string",
    "slug": "string",
    "description": "string | null",
    "region": "string | null",
    "timezone": "string | null",
    "owner_id": "uuid",
    "created_at": "ISO 8601",
    "updated_at": "ISO 8601"
  }
}
```

### Frontend Interfaces

#### InlineEditForm Props

```typescript
interface InlineEditFormProps {
  workspace: Workspace;
  onSave: (data: WorkspaceFormData) => Promise<void>;
  onCancel: () => void;
}
```

#### Name Suffix Utilities

```typescript
function stripWorkspaceSuffix(name: string): string;
function appendWorkspaceSuffix(baseName: string): string;
```

## Data Models

### Updated Workspace Model (Backend)

| Column      | Type                  | Nullable | Default | Notes                    |
|-------------|-----------------------|----------|---------|--------------------------|
| id          | UUID                  | No       | uuid_v7 | Primary key              |
| name        | Text                  | No       | —       |                          |
| slug        | Text                  | No       | —       | Unique (where not deleted)|
| owner_id    | UUID (FK → users.id)  | No       | —       |                          |
| description | Text                  | Yes      | NULL    |                          |
| region      | Text                  | Yes      | NULL    | **NEW**                  |
| timezone    | Text                  | Yes      | NULL    | **NEW**                  |
| settings    | JSONB                 | No       | '{}'    |                          |
| created_at  | DateTime (tz)         | No       | now()   |                          |
| updated_at  | DateTime (tz)         | No       | now()   |                          |
| deleted_at  | DateTime (tz)         | Yes      | NULL    | Soft delete              |

### Updated Frontend Workspace Type

```typescript
export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  region: string;        // mapped from API (empty string if null)
  timezone: string;      // mapped from API (empty string if null)
  sourceStorage: "github" | "gitlab" | null;
  resources: WorkspaceResources;
  createdAt: string;
  updatedAt: string;
}
```

### mapApiWorkspace Update

```typescript
function mapApiWorkspace(raw: Record<string, unknown>): Workspace {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    slug: String(raw.slug ?? ""),
    description: String(raw.description ?? ""),
    region: String(raw.region ?? ""),
    timezone: String(raw.timezone ?? ""),
    sourceStorage: null,
    resources: EMPTY_RESOURCES,
    createdAt: String(raw.created_at ?? raw.createdAt ?? ""),
    updatedAt: String(raw.updated_at ?? raw.updatedAt ?? ""),
  };
}
```

## Error Handling

| Scenario                          | Backend Response          | Frontend Behavior                                    |
|-----------------------------------|---------------------------|------------------------------------------------------|
| Workspace creation fails          | 500 with error message    | Toast error, form remains open, loading state cleared |
| Workspace update fails            | 500 with error message    | Toast error, edit form stays open                    |
| Workspace not found on update     | 404                       | Toast error "Workspace not found"                    |
| Invalid slug format               | 422 (Pydantic validation) | Toast error with validation details                  |
| Network error                     | No response               | Toast "Network error", form remains open             |
| Duplicate slug                    | 500 (DB constraint)       | Toast error with message                             |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Workspace creation updates store state

*For any* valid workspace form data (non-empty name, valid slug format, valid region, valid timezone), when the API returns a successful creation response, the workspace store SHALL contain the new workspace in its list AND the activeWorkspaceId SHALL equal the new workspace's ID.

**Validates: Requirements 2.2, 2.3**

### Property 2: Edit form pre-populates with current workspace values

*For any* workspace with arbitrary field values (name, slug, description, region, timezone), when the inline edit form is opened, each form field's initial value SHALL equal the corresponding workspace field value (with the name field showing the base name per the suffix stripping rule).

**Validates: Requirements 4.2**

### Property 3: Edit form validation rejects invalid inputs

*For any* input where the name is empty, OR the slug contains characters outside `[a-z0-9-]`, OR the description exceeds 500 characters, the edit form SHALL display a validation error and prevent form submission.

**Validates: Requirements 4.8**

### Property 4: Name suffix round-trip preservation

*For any* string `s` that ends with "'s Workspace", applying `stripWorkspaceSuffix` then `appendWorkspaceSuffix` SHALL produce the original string `s`.

**Validates: Requirements 5.1, 5.3**

### Property 5: Strip suffix identity for names without suffix

*For any* string `s` that does NOT end with "'s Workspace", `stripWorkspaceSuffix(s)` SHALL return `s` unchanged.

**Validates: Requirements 5.2**

### Property 6: Append suffix idempotence

*For any* string `s`, `appendWorkspaceSuffix(appendWorkspaceSuffix(s))` SHALL equal `appendWorkspaceSuffix(s)`.

**Validates: Requirements 5.4**
