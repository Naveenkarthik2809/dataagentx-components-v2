# Design Document: Workspace Members

## Architecture Overview

This feature adds workspace member management to the existing multi-tenant architecture. It introduces a new backend service and router for member CRUD, modifies the pipeline project listing to differentiate owner vs. member visibility, adds membership validation to the import flow, and provides a dedicated frontend members management section.

The architecture follows the existing patterns:
- **Backend**: FastAPI router → service layer → SQLAlchemy models (PostgreSQL)
- **Frontend**: Zustand store → API client → React components
- **Auth**: Keycloak JWT + X-Workspace-Id header via `WorkspaceContext` dependency

### System Context

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend (Next.js)                        │
│                                                                 │
│  WorkspaceSwitcher ──► workspace-store (fetchWorkspaces)        │
│  MembersPage ────────► workspace-members-store (CRUD)           │
│  PipelineProjects ───► pipeline-projects-store (list)           │
└──────────────────────────────┬──────────────────────────────────┘
                               │ HTTP (JWT + X-Workspace-Id)
┌──────────────────────────────▼──────────────────────────────────┐
│                     Backend (FastAPI)                            │
│                                                                 │
│  /workspace-members ──► WorkspaceMembersService                 │
│  /workspaces/me ─────► (modified) includes member workspaces    │
│  /pipeline-projects ─► PipelineProjectService (modified)        │
│  /pipeline-git/import-repo ──► (modified) membership check      │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                    ┌──────────▼──────────┐
                    │   PostgreSQL DB     │
                    │  workspace_members  │
                    │  resource_permissions│
                    │  workspaces         │
                    │  users              │
                    └─────────────────────┘
```

---

## Components

### Backend Components

#### 1. WorkspaceMembersService (`backend/app/services/workspace_members.py`)

A dedicated service class (not extending GenericCRUDService) that handles member management logic:

```python
from typing import Optional
from uuid import UUID
from sqlalchemy.orm import Session
from fastapi import HTTPException

from app.models.workspaces import User, Workspace, WorkspaceMember


class WorkspaceMembersService:
    """Service for workspace member CRUD operations."""

    def __init__(self, db: Session):
        self.db = db

    def _get_workspace(self, workspace_id: UUID) -> Workspace:
        """Fetch workspace or raise 404."""
        workspace = (
            self.db.query(Workspace)
            .filter(Workspace.id == workspace_id, Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            raise HTTPException(status_code=404, detail="Workspace not found")
        return workspace

    def _assert_owner(self, workspace: Workspace, user_id: UUID) -> None:
        """Raise 403 if user is not the workspace owner."""
        if workspace.owner_id != user_id:
            raise HTTPException(status_code=403, detail="Only the workspace owner can perform this action")

    def list_members(self, workspace_id: UUID) -> list[dict]:
        """Return all members of a workspace with user details."""
        ...

    def add_member(self, workspace_id: UUID, acting_user_id: UUID, email: str, role: str = "editor") -> dict:
        """Add a user to the workspace by email. Owner-only."""
        ...

    def remove_member(self, workspace_id: UUID, acting_user_id: UUID, member_id: UUID) -> None:
        """Remove a member from the workspace. Owner-only. Cannot remove self."""
        ...

    def is_member(self, workspace_id: UUID, user_id: UUID) -> bool:
        """Check if a user is a member of the workspace."""
        ...
```

**Key design decisions:**
- Not extending `GenericCRUDService` because workspace_members doesn't follow the standard workspace-scoped pattern (it IS the workspace scoping mechanism)
- Ownership check uses `Workspace.owner_id` comparison
- Email lookup uses the existing `User` model's `email` field
- Returns dicts with joined user data (email, name) rather than raw model instances

#### 2. Workspace Members Router (`backend/app/routers/workspace_members.py`)

```python
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.core.response import success_response, error_response

router = APIRouter(dependencies=[Depends(get_current_user)])


# GET  /workspace-members          → list members
# POST /workspace-members          → add member (owner-only)
# DELETE /workspace-members/{id}   → remove member (owner-only)
```

**Endpoints:**

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/workspace-members` | Any authenticated user | List workspace members |
| POST | `/workspace-members` | Workspace owner only | Add member by email |
| DELETE | `/workspace-members/{id}` | Workspace owner only | Remove member by ID |

#### 3. Modified PipelineProjectService (`backend/app/services/pipeline_projects.py`)

The `list()` method is modified to differentiate between workspace owner and workspace member:

```python
def list(self, db, workspace_id, pagination, ..., user_id=None):
    if user_id:
        # Check if user is the workspace owner
        workspace = db.query(Workspace).filter(Workspace.id == workspace_id).first()
        if workspace and workspace.owner_id == user_id:
            # Owner: see ALL projects in workspace
            query = db.query(self.model).filter(
                self.model.workspace_id == workspace_id,
            )
        else:
            # Non-owner member: only see projects with resource_permission
            permitted_project_ids = (
                db.query(ResourcePermission.resource_id)
                .filter(
                    ResourcePermission.user_id == user_id,
                    ResourcePermission.workspace_id == workspace_id,
                    ResourcePermission.resource_type == "pipeline_project",
                    ResourcePermission.deleted_at.is_(None),
                )
                .subquery()
            )
            query = db.query(self.model).filter(
                self.model.id.in_(permitted_project_ids),
            )
    else:
        # Fallback: workspace-scoped listing
        query = db.query(self.model).filter(
            self.model.workspace_id == workspace_id,
        )
    ...
```

#### 4. Modified Import-Repo Endpoint (`backend/app/routers/git_sync.py`)

Add membership validation before allowing import for non-owner users:

```python
@router.post("/import-repo")
async def import_pipeline_from_repo(body, ctx, db):
    # Membership validation for non-owner users
    workspace = db.query(Workspace).filter(Workspace.id == ctx.workspace_id).first()
    if workspace.owner_id != UUID(ctx.user.user_id):
        is_member = (
            db.query(WorkspaceMember)
            .filter(
                WorkspaceMember.workspace_id == ctx.workspace_id,
                WorkspaceMember.user_id == UUID(ctx.user.user_id),
            )
            .first()
        )
        if not is_member:
            return error_response(
                message="You don't have access, ask the owner to give access",
                status_code=403,
            )
    # ... proceed with import
```

#### 5. Modified Workspaces Router — GET /workspaces/me

The current implementation already returns workspaces via `workspace_members` join, which naturally includes both owned workspaces (owner gets a membership record on creation) and workspaces where the user was added as a member. **No change needed** — the existing `list_my_workspaces` endpoint already works correctly because workspace provisioning creates a `WorkspaceMember` record for the owner.

---

### Frontend Components

#### 6. Workspace Members Store (`frontend/stores/workspace-members-store.ts`)

```typescript
import { create } from "zustand";
import { apiClient } from "@/lib/api/client";

export interface WorkspaceMemberItem {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: "admin" | "editor" | "viewer";
  createdAt: string;
}

interface AddMemberPayload {
  email: string;
  role?: "admin" | "editor" | "viewer";
}

interface WorkspaceMembersState {
  members: WorkspaceMemberItem[];
  loading: boolean;
  error: string | null;
}

interface WorkspaceMembersActions {
  fetchMembers: () => Promise<void>;
  addMember: (payload: AddMemberPayload) => Promise<boolean>;
  removeMember: (memberId: string) => Promise<boolean>;
  reset: () => void;
}

export const useWorkspaceMembersStore = create<WorkspaceMembersState & WorkspaceMembersActions>()(
  (set) => ({
    members: [],
    loading: false,
    error: null,
    fetchMembers: async () => { /* GET /workspace-members */ },
    addMember: async (payload) => { /* POST /workspace-members */ },
    removeMember: async (memberId) => { /* DELETE /workspace-members/{id} */ },
    reset: () => set({ members: [], loading: false, error: null }),
  })
);
```

#### 7. Members Management Page (`frontend/components/workspace-members/members-page.tsx`)

A dedicated section rendered below the workspace name area in the app layout (NOT inside the workspace switcher dropdown). It displays:

- List of workspace members with name and role
- For workspace owner: add-member input (email) with role selector and remove buttons
- For non-owner members: read-only list view

**Ownership detection**: The frontend determines if the current user is the workspace owner by comparing the authenticated user's ID against the workspace's `owner_id` field (included in workspace data from `/workspaces/me`).

---

## Interfaces

### API Request/Response Schemas

#### List Members Response

```typescript
// GET /workspace-members
{
  "success": true,
  "data": [
    {
      "id": "uuid",           // workspace_members.id
      "user_id": "uuid",      // user.id
      "email": "user@example.com",
      "name": "John Doe",
      "role": "editor",
      "created_at": "2024-01-15T10:00:00Z"
    }
  ]
}
```

#### Add Member Request/Response

```typescript
// POST /workspace-members
// Request:
{
  "email": "user@example.com",
  "role": "editor"  // optional, defaults to "editor"
}

// Response (201):
{
  "success": true,
  "data": {
    "id": "uuid",
    "user_id": "uuid",
    "email": "user@example.com",
    "name": "John Doe",
    "role": "editor",
    "created_at": "2024-01-15T10:00:00Z"
  },
  "message": "Member added successfully"
}

// Error responses:
// 404: { "success": false, "message": "User not found" }
// 409: { "success": false, "message": "User is already a member of this workspace" }
// 403: { "success": false, "message": "Only the workspace owner can perform this action" }
```

#### Remove Member Response

```typescript
// DELETE /workspace-members/{id}
// Response (200):
{
  "success": true,
  "message": "Member removed successfully"
}

// Error responses:
// 404: { "success": false, "message": "Member not found" }
// 403: { "success": false, "message": "Only the workspace owner can perform this action" }
// 400: { "success": false, "message": "Cannot remove yourself from the workspace" }
```

### Pydantic Schemas (`backend/app/schemas/workspace_members.py`)

```python
from pydantic import BaseModel, EmailStr
from typing import Optional
from enum import Enum


class MemberRole(str, Enum):
    admin = "admin"
    editor = "editor"
    viewer = "viewer"


class AddMemberRequest(BaseModel):
    email: EmailStr
    role: MemberRole = MemberRole.editor


class MemberResponse(BaseModel):
    id: str
    user_id: str
    email: str
    name: str
    role: str
    created_at: str
```

---

## Data Models

### Existing Model: WorkspaceMember (modification)

**Change**: Default role from `"admin"` to `"editor"`:

```python
# backend/app/models/workspaces.py - WorkspaceMember class
role: Mapped[str] = mapped_column(Text, nullable=False, default="editor")  # Changed from "admin"
```

### Workspace Response Enhancement

The `/workspaces/me` response will include `owner_id` so the frontend can determine ownership:

```python
def _workspace_to_dict(w: Workspace) -> dict:
    return {
        "id": str(w.id),
        "name": w.name,
        "slug": w.slug,
        "description": w.description,
        "region": w.region,
        "timezone": w.timezone,
        "owner_id": str(w.owner_id) if w.owner_id else None,  # Already present
        "created_at": w.created_at.isoformat() if w.created_at else None,
        "updated_at": w.updated_at.isoformat() if w.updated_at else None,
    }
```

---

## Error Handling

| Scenario | HTTP Code | Message |
|----------|-----------|---------|
| Unauthenticated request | 401 | Handled by `get_current_user` dependency |
| Non-owner attempts add/remove | 403 | "Only the workspace owner can perform this action" |
| Non-member attempts import | 403 | "You don't have access, ask the owner to give access" |
| Email not found in users table | 404 | "User not found" |
| Member ID not found | 404 | "Member not found" |
| User already a member | 409 | "User is already a member of this workspace" |
| Owner attempts self-removal | 400 | "Cannot remove yourself from the workspace" |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Member list completeness and workspace isolation

*For any* workspace with N members, calling the list members service SHALL return exactly N members, each with valid user_id, email, name, and role fields, AND *for any* two distinct workspaces A and B, the member list for workspace A SHALL never contain members that belong exclusively to workspace B.

**Validates: Requirements 1.1, 1.2**

### Property 2: Non-existent email rejection

*For any* email string that does not match an existing user in the users table, attempting to add that email as a workspace member SHALL result in a 404 error response.

**Validates: Requirements 2.2**

### Property 3: Add member creates correct record with editor default

*For any* valid user email and workspace, adding that user as a member SHALL create a workspace_members record where the user_id matches the looked-up user, the workspace_id matches the target workspace, and the role is "editor" when no explicit role is specified.

**Validates: Requirements 2.3, 8.2**

### Property 4: Duplicate member prevention (idempotence guard)

*For any* user who is already a member of a workspace, attempting to add them again SHALL result in a 409 conflict response and the workspace_members table SHALL remain unchanged.

**Validates: Requirements 2.4**

### Property 5: Owner-only mutation enforcement

*For any* user who is not the workspace owner, attempting to add or remove a member SHALL result in a 403 forbidden response and the workspace_members table SHALL remain unchanged.

**Validates: Requirements 2.5, 2.6, 3.2, 3.3**

### Property 6: Member removal deletes record

*For any* existing workspace member (who is not the owner), removing them by their member ID SHALL result in the workspace_members record being deleted, and subsequent list calls SHALL not include that member.

**Validates: Requirements 3.1**

### Property 7: Non-existent member removal yields 404

*For any* UUID that does not correspond to an existing workspace_members record in the target workspace, attempting to remove that member SHALL result in a 404 error response.

**Validates: Requirements 3.4**

### Property 8: Workspace listing includes owned and member workspaces

*For any* user who owns workspace A and is a member (via workspace_members) of workspace B, calling GET /workspaces/me SHALL return both workspace A and workspace B. Conversely, *for any* workspace from which the user is removed, that workspace SHALL no longer appear in subsequent GET /workspaces/me responses.

**Validates: Requirements 5.1, 5.2, 5.3**

### Property 9: Owner sees all workspace projects

*For any* workspace owner calling the pipeline project list method, the result SHALL contain all pipeline projects where `workspace_id` matches the current workspace, regardless of whether explicit resource_permission records exist for that owner.

**Validates: Requirements 6.1**

### Property 10: Non-owner sees only permitted projects

*For any* workspace member who is not the owner, calling the pipeline project list method SHALL return only pipeline projects for which an active resource_permission record exists with matching user_id and workspace_id. Projects without such a record SHALL be excluded.

**Validates: Requirements 6.2**

### Property 11: Project creation grants owner permission

*For any* pipeline project creation, the system SHALL produce a resource_permission record with the creator's user_id, the workspace_id, resource_type="pipeline_project", resource_id matching the new project's ID, and role="owner".

**Validates: Requirements 6.4**

### Property 12: Import grants editor permission and validates membership

*For any* successful repository import, the system SHALL produce a resource_permission record with the importing user's user_id, the workspace_id, resource_type="pipeline_project", resource_id matching the imported project's ID, and role="editor". Additionally, *for any* non-owner user who is not in workspace_members for the target workspace, the import SHALL be rejected with a 403 response.

**Validates: Requirements 6.5, 7.1, 7.2, 7.3**

### Property 13: Valid role values acceptance

*For any* role value in the set {"admin", "editor", "viewer"}, creating a workspace member with that role SHALL succeed. *For any* role value outside that set, creation SHALL be rejected.

**Validates: Requirements 8.3**
