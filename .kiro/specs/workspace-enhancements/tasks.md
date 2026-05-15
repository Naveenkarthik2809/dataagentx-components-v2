# Implementation Plan: Workspace Enhancements

## Overview

This plan implements workspace enhancements across the full stack: adding region/timezone columns to the backend model, wiring workspace creation through the API, commenting out the Source Storage UI section, adding inline edit to the workspace detail view, and implementing name suffix utilities. Tasks are ordered backend-first (model → migration → schema → router) then frontend (store → form → detail view → utilities).

## Tasks

- [x] 1. Backend: Add region and timezone columns
  - [x] 1.1 Add `region` and `timezone` columns to the Workspace model
    - Add `region: Mapped[Optional[str]] = mapped_column(Text, nullable=True)` to `backend/app/models/workspaces.py`
    - Add `timezone: Mapped[Optional[str]] = mapped_column(Text, nullable=True)` to `backend/app/models/workspaces.py`
    - _Requirements: 1.1, 1.2_

  - [x] 1.2 Create Alembic migration for the new columns
    - Generate a new migration file in `backend/alembic/versions/`
    - `upgrade()`: `op.add_column("workspaces", sa.Column("region", sa.Text(), nullable=True))` and same for `timezone`
    - `downgrade()`: `op.drop_column("workspaces", "timezone")` and `op.drop_column("workspaces", "region")`
    - _Requirements: 1.3_

  - [x] 1.3 Add `region` and `timezone` to Pydantic schemas
    - Add `region: Optional[str] = None` and `timezone: Optional[str] = None` to `WorkspaceCreate` in `backend/app/schemas/workspaces.py`
    - Add `region: Optional[str] = None` and `timezone: Optional[str] = None` to `WorkspaceUpdate` in `backend/app/schemas/workspaces.py`
    - _Requirements: 1.4, 1.5_

  - [x] 1.4 Update `_workspace_to_dict` in the router to include new fields
    - Add `"region": w.region` and `"timezone": w.timezone` to the dict returned by `_workspace_to_dict` in `backend/app/routers/workspaces.py`
    - _Requirements: 1.6_

- [x] 2. Checkpoint - Verify backend changes
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Frontend: Wire workspace creation through backend API
  - [x] 3.1 Update `mapApiWorkspace` to map `region` and `timezone` from API response
    - Change `region: ""` to `region: String(raw.region ?? "")` in `frontend/stores/workspace-store.ts`
    - Change `timezone: ""` to `timezone: String(raw.timezone ?? "")` in `frontend/stores/workspace-store.ts`
    - _Requirements: 2.2_

  - [x] 3.2 Rewrite `addWorkspace` to call POST /workspaces API
    - Replace the local-only `addWorkspace` action with an async version that calls `apiClient.post("/workspaces", {...})` with name, slug, description, region, timezone
    - On success: add workspace to list, set as active, set `setupComplete: true`, close form
    - On error: display toast error, keep form open, clear loading state
    - Set loading state while request is in progress
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6_

  - [x] 3.3 Update `WorkspaceSetupForm` submit handler to use async `addWorkspace`
    - Remove the mock `setTimeout` delay in `onSubmit`
    - Await the async `addWorkspace` call
    - Navigate to workspace detail view on success (set `viewingWorkspace`)
    - _Requirements: 2.4, 2.6_

  - [ ]* 3.4 Write unit tests for workspace creation flow
    - Test that `addWorkspace` sends correct payload to API
    - Test error handling displays toast
    - Test loading state management
    - _Requirements: 2.1, 2.5, 2.6_

- [x] 4. Frontend: Comment out Source Storage section
  - [x] 4.1 Wrap Source Storage section in block comment in `workspace-setup-form.tsx`
    - Wrap the entire Source Storage `<div>` (GitHub/GitLab buttons) in `{/* ... */}` JSX comment
    - Remove the `sourceStorage` state and `handleConnect` callback since they are no longer used in the form
    - Ensure all other form fields (name, slug, description, region, timezone) remain unchanged
    - _Requirements: 3.1, 3.2, 3.3_

- [x] 5. Frontend: Inline edit on workspace detail view
  - [x] 5.1 Create name suffix utility functions
    - Create `frontend/lib/utils/workspace-name.ts` with `stripWorkspaceSuffix` and `appendWorkspaceSuffix` functions
    - `stripWorkspaceSuffix`: removes "'s Workspace" suffix if present
    - `appendWorkspaceSuffix`: appends "'s Workspace" avoiding double-append
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [ ]* 5.2 Write property test for name suffix round-trip
    - **Property 4: Name suffix round-trip preservation**
    - **Validates: Requirements 5.1, 5.3**

  - [ ]* 5.3 Write property test for strip suffix identity
    - **Property 5: Strip suffix identity for names without suffix**
    - **Validates: Requirements 5.2**

  - [ ]* 5.4 Write property test for append suffix idempotence
    - **Property 6: Append suffix idempotence**
    - **Validates: Requirements 5.4**

  - [x] 5.5 Add edit button and inline edit form to `workspace-detail-view.tsx`
    - Add `isEditing` state to `WorkspaceDetailView`
    - Add an edit button (pencil icon) to the header card top-right corner
    - When `isEditing` is true, render an inline edit form with fields for name, slug, description, region, timezone
    - Pre-populate name field using `stripWorkspaceSuffix(workspace.name)`
    - Pre-populate other fields with current workspace values
    - Include "Save" and "Cancel" buttons
    - Use the same zod validation schema as the setup form
    - _Requirements: 4.1, 4.2, 4.3, 4.8, 5.1, 5.2_

  - [x] 5.6 Wire edit form save to PUT /workspaces/:id API
    - On "Save": apply `appendWorkspaceSuffix` to the name, then call `update(workspace.id, data)` from the store
    - On success: collapse edit form back to read-only header card with updated values
    - On error: display toast error, keep edit form open
    - On "Cancel": collapse edit form without saving
    - _Requirements: 4.4, 4.5, 4.6, 4.7, 5.3, 5.4_

  - [ ]* 5.7 Write unit tests for inline edit form
    - Test pre-population with suffix stripping
    - Test save applies suffix before API call
    - Test cancel discards changes
    - Test validation errors prevent submission
    - _Requirements: 4.2, 4.8, 5.1_

- [x] 6. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties for the name suffix utilities
- Unit tests validate specific examples and edge cases
- The backend uses Python (FastAPI + SQLAlchemy), the frontend uses TypeScript (Next.js + React + Zustand)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3"] },
    { "id": 1, "tasks": ["1.2", "1.4"] },
    { "id": 2, "tasks": ["3.1", "4.1", "5.1"] },
    { "id": 3, "tasks": ["3.2", "5.2", "5.3", "5.4"] },
    { "id": 4, "tasks": ["3.3", "3.4", "5.5"] },
    { "id": 5, "tasks": ["5.6", "5.7"] }
  ]
}
```
