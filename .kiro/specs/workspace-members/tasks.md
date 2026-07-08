# Implementation Plan: Workspace Members

## Overview

Implement workspace member management with backend CRUD (service + router + schemas), modify pipeline project visibility based on ownership, add membership validation to the import flow, and create a frontend members management page with a Zustand store.

## Tasks

- [ ] 1. Backend foundation — Model fix, schemas, service, and router
  - [x] 1.1 Verify default role is "admin" in WorkspaceMember model
    - The model in `backend/app/models/workspaces.py` already has `default="admin"` — no change needed
    - _Requirements: 8.1_

  - [x] 1.2 Create Pydantic schemas for workspace members
    - Create `backend/app/schemas/workspace_members.py`
    - Define `MemberRole` enum with values: admin, editor, viewer
    - Define `AddMemberRequest` with `email: EmailStr` and `role: MemberRole = MemberRole.admin`
    - Define `MemberResponse` with id, user_id, email, name, role, created_at fields
    - _Requirements: 2.3, 8.2, 8.3_

  - [x] 1.3 Create WorkspaceMembersService
    - Create `backend/app/services/workspace_members.py`
    - Implement `__init__(self, db: Session)` accepting a database session
    - Implement `_get_workspace(workspace_id)` — fetch workspace or raise 404
    - Implement `_assert_owner(workspace, user_id)` — raise 403 if not owner
    - Implement `list_members(workspace_id)` — query workspace_members joined with users, return list of dicts with id, user_id, email, name, role, created_at
    - Implement `add_member(workspace_id, acting_user_id, email, role="admin")` — assert owner, lookup user by email (404 if not found), check existing membership (409 if duplicate), create record, return member dict
    - Implement `remove_member(workspace_id, acting_user_id, member_id)` — assert owner, prevent self-removal (400), find member record (404 if not found), delete record
    - Implement `is_member(workspace_id, user_id)` — return bool whether user has a workspace_members record
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 8.2_

  - [x] 1.4 Create workspace_members router
    - Create `backend/app/routers/workspace_members.py`
    - Add `router = APIRouter(dependencies=[Depends(get_current_user)])`
    - Implement `GET ""` — instantiate service, call `list_members(ctx.workspace_id)`, return `success_response(data=...)`
    - Implement `POST ""` — parse `AddMemberRequest` body, call `add_member(...)`, return `success_response(data=..., status_code=201)`
    - Implement `DELETE "/{member_id}"` — call `remove_member(...)`, return `success_response(message="Member removed successfully")`
    - _Requirements: 1.1, 1.2, 1.3, 2.1–2.6, 3.1–3.5_

  - [x] 1.5 Register workspace_members router in main.py
    - Import `workspace_members` router in `backend/app/main.py`
    - Add entry to `ROUTER_REGISTRY`: `{"router": workspace_members.router, "prefix": "/api/v1/workspace-members", "tags": ["Workspace Members"]}`
    - _Requirements: 1.1, 2.1, 3.1_

- [ ] 2. Checkpoint — Verify backend member CRUD
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 3. Modify pipeline project visibility and import access control
  - [x] 3.1 Modify PipelineProjectService.list() for owner-based visibility
    - In `backend/app/services/pipeline_projects.py`, import `Workspace` model
    - In the `list()` method, when `user_id` is provided: query the workspace to check `owner_id == user_id`
    - If owner: query all projects matching `workspace_id` (no permission filter)
    - If non-owner: keep existing permission-based filtering but add `workspace_id` filter to `ResourcePermission` query
    - _Requirements: 6.1, 6.2, 6.3_

  - [x] 3.2 Modify git_sync import-repo endpoint for membership validation
    - In `backend/app/routers/git_sync.py`, in the `import_pipeline_from_repo` function
    - After parsing the request, query the workspace to get `owner_id`
    - If the requesting user is NOT the owner: query `WorkspaceMember` to check membership
    - If not a member: return `error_response(message="You don't have access, ask the owner to give access", status_code=403)`
    - If owner or member: proceed with existing import logic
    - After successful import, create a `ResourcePermission` record with role="editor" for the importing user
    - _Requirements: 7.1, 7.2, 7.3, 6.5_

  - [ ]* 3.3 Write property tests for PipelineProjectService visibility logic
    - **Property 9: Owner sees all workspace projects**
    - **Property 10: Non-owner sees only permitted projects**
    - **Validates: Requirements 6.1, 6.2**

  - [ ]* 3.4 Write property tests for membership validation
    - **Property 5: Owner-only mutation enforcement**
    - **Property 12: Import grants editor permission and validates membership**
    - **Validates: Requirements 2.5, 2.6, 3.2, 3.3, 7.1, 7.2, 7.3**

- [ ] 4. Checkpoint — Verify modified services
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Frontend — Members store and UI
  - [x] 5.1 Create workspace-members-store.ts
    - Create `frontend/stores/workspace-members-store.ts`
    - Define `WorkspaceMemberItem` interface with id, userId, email, name, role, createdAt
    - Define `AddMemberPayload` interface with email and optional role
    - Implement Zustand store with state: members, loading, error
    - Implement `fetchMembers()` — GET `/workspace-members`, map response to `WorkspaceMemberItem[]`
    - Implement `addMember(payload)` — POST `/workspace-members`, on success push new member to state, return boolean
    - Implement `removeMember(memberId)` — DELETE `/workspace-members/{id}`, on success filter member from state, return boolean
    - Implement `reset()` — clear all state
    - _Requirements: 4.1, 4.3, 4.4, 4.5_

  - [x] 5.2 Create members management page component
    - Create `frontend/components/workspace-members/members-page.tsx`
    - Accept workspace owner detection: compare authenticated user's ID with workspace `owner_id` from workspace-store
    - Display member list with name and role for all users
    - For owners: show email input + role selector (defaulting to "admin") + add button
    - For owners: show remove button next to each member (except owner)
    - For non-owners: read-only list view without add/remove actions
    - Call `fetchMembers()` on mount
    - Wire add action to `addMember()` store method with toast feedback
    - Wire remove action to `removeMember()` store method with confirmation and toast feedback
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

  - [x] 5.3 Integrate members page into workspace layout
    - Modify `frontend/components/layout/workspace-switcher.tsx` or the app layout
    - Render the members page section below the workspace name area (NOT inside the dropdown)
    - Ensure the workspace-members-store is reset when workspace is switched (add to the `handleSelect` reset calls)
    - _Requirements: 4.1, 4.2, 5.2, 5.3_

  - [x] 5.4 Update workspace-store to include owner_id in Workspace interface
    - In `frontend/stores/workspace-store.ts`, add `ownerId: string | null` to the `Workspace` interface
    - Update `mapApiWorkspace` to map `raw.owner_id` or `raw.ownerId` to the new field
    - _Requirements: 6.3, 4.4, 4.7_

- [ ] 6. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- The workspace_members model already exists — only the default role value changes
- The `/workspaces/me` endpoint already works via workspace_members join — no backend change needed for workspace switching
- The frontend uses `apiClient` from `@/lib/api/client` which automatically includes the JWT and X-Workspace-Id header

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["1.4", "5.4"] },
    { "id": 3, "tasks": ["1.5", "3.1", "3.2"] },
    { "id": 4, "tasks": ["3.3", "3.4", "5.1"] },
    { "id": 5, "tasks": ["5.2"] },
    { "id": 6, "tasks": ["5.3"] }
  ]
}
```
