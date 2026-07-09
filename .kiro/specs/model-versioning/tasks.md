# Implementation Plan: Model Versioning

## Overview

Implement a model versioning system that captures full JSONB snapshots of semantic and domain models at deploy time. The feature is fully isolated in new files: a new SQLAlchemy model, Pydantic schemas, a dedicated service, a FastAPI router, a Zustand store, and React components. Each version can be set as "default" — the default version's data is what appears on the semantic/domain model listing pages. Integration with existing deploy flows is minimal — a single POST call after deploy completes.

## Tasks

- [x] 1. Backend data layer
  - [x] 1.1 Create the `ModelVersion` SQLAlchemy model
    - Create `backend/app/models/model_version.py`
    - Define `ModelType` string enum with values `"semantic"` and `"domain"`
    - Define `ModelVersion` class inheriting from `Base` and `BaseModel`
    - Add columns: `model_id` (UUID, NOT NULL), `model_type` (Text, NOT NULL), `version_number` (Text, NOT NULL), `description` (Text, nullable), `snapshot` (JSONB, NOT NULL), `is_default` (Boolean, NOT NULL, default False)
    - Add `CheckConstraint` for `model_type IN ('semantic', 'domain')`
    - Add composite index `idx_model_versions_model_lookup` on `(workspace_id, model_id, model_type)` with partial filter `deleted_at IS NULL`
    - Add composite index `idx_model_versions_created_at` on `(workspace_id, model_id, created_at)` with partial filter `deleted_at IS NULL`
    - Add partial unique index `idx_model_versions_default` on `(model_id)` WHERE `is_default = TRUE AND deleted_at IS NULL` to enforce only one default per model
    - _Requirements: 1.1, 7.1, 8.1_

  - [x] 1.2 Create Alembic migration for `model_versions` table
    - Create `backend/alembic/versions/0003_create_model_versions_table.py`
    - Define `upgrade()` to create the `model_versions` table with all columns, constraints, and indexes matching the SQLAlchemy model (including `is_default` column and partial unique index)
    - Define `downgrade()` to drop the table
    - _Requirements: 1.1_

  - [x] 1.3 Create Pydantic schemas for model versioning
    - Create `backend/app/schemas/model_version.py`
    - Define `ModelType` enum (reuse or mirror the ORM enum)
    - Define `ModelVersionCreate` schema with `model_id`, `model_type`, `version_number`, `description`, `snapshot` fields and a `field_validator` that rejects empty/whitespace-only `version_number`
    - Define `ModelVersionListItem` schema with `id`, `model_id`, `model_type`, `version_number`, `description`, `is_default`, `created_at`, `created_by` (excludes `snapshot`)
    - Define `ModelVersionResponse` schema extending `ModelVersionListItem` with `workspace_id`, `snapshot`, `updated_at`, `deleted_at`
    - _Requirements: 1.2, 1.3, 2.3, 3.1, 7.2_

- [x] 2. Backend service and router
  - [x] 2.1 Implement `ModelVersionService`
    - Create `backend/app/services/model_versions.py`
    - Implement `create_version(db, workspace_id, user_id, data)`: validate that `model_id` exists in the workspace (query `SemanticModel` or `DomainModel` based on `model_type`), build snapshot from model's current JSONB fields, create `ModelVersion` record. If this is the first version for the model, set `is_default = True` automatically.
    - Implement `list_versions(db, workspace_id, model_id, model_type, pagination)`: query `model_versions` filtered by workspace + model + type, ordered by `created_at DESC`, return paginated results including `is_default` field
    - Implement `get_version(db, workspace_id, version_id)`: fetch single version scoped to workspace, raise 404 if not found
    - Implement `restore_version(db, workspace_id, user_id, version_id)`: fetch version, load parent model, overwrite JSONB fields with snapshot values, update parent `version` field, create a new version record capturing post-restore state, commit and return updated model
    - Implement `set_default_version(db, workspace_id, user_id, version_id)`: unset `is_default` on all other versions for the same model_id, set `is_default = True` on the target version, update the parent model's `version` field to match the default version's `version_number`, return updated version
    - Snapshot field mapping — semantic: `tables, mappings, relations, validation_rules, metrics, security`; domain: `entities, events, rules`
    - _Requirements: 1.1, 1.4, 1.5, 2.1, 2.2, 2.5, 3.2, 4.2, 4.3, 4.5_

  - [x] 2.2 Implement `model_versions` router
    - Create `backend/app/routers/model_versions.py`
    - `POST ""` → calls `service.create_version`, returns 201 + `ModelVersionResponse`
    - `GET ""` → accepts `model_id` and `model_type` query params, calls `service.list_versions`, returns 200 + list of `ModelVersionListItem` + pagination meta
    - `GET "/{id}"` → calls `service.get_version`, returns 200 + `ModelVersionResponse`
    - `POST "/{id}/restore"` → calls `service.restore_version`, returns 200 + updated model data
    - `POST "/{id}/set-default"` → calls `service.set_default_version`, returns 200 + updated `ModelVersionListItem`
    - Use `Depends(get_current_user)` for auth, `Depends(get_workspace_context)` for workspace scoping, `Depends(get_pagination)` for pagination, `Depends(get_db)` for session
    - Wrap responses with `success_response()` following existing router patterns
    - _Requirements: 1.2, 1.3, 1.4, 2.1, 2.4, 3.1, 3.2, 4.1, 4.4, 4.5, 7.2, 7.3_

  - [x] 2.3 Register the router in `main.py`
    - Import `model_versions` from `app.routers`
    - Add entry to `ROUTER_REGISTRY`: `{"router": model_versions.router, "prefix": "/api/v1/versions", "tags": ["Model Versions"]}`
    - Import `model_version` model in models init to ensure `Base.metadata` picks up the new table
    - _Requirements: 8.2_

- [x] 3. Checkpoint
  - Ensure all backend code compiles without errors, ask the user if questions arise.

- [ ] 4. Frontend store and UI
  - [-] 4.1 Create the version store
    - Create `frontend/stores/version-store.ts`
    - Define `VersionEntry` interface with `id`, `model_id`, `model_type`, `version_number`, `description`, `is_default`, `created_at`, `created_by`
    - Define `VersionStoreState` with `versions: VersionEntry[]`, `loading: boolean`, `error: string | null`
    - Implement `fetchVersions(modelId, modelType)` — calls `apiClient.get("/versions", { model_id, model_type })`
    - Implement `createVersion(payload)` — calls `apiClient.post("/versions", payload)`
    - Implement `restoreVersion(versionId)` — calls `apiClient.post(`/versions/${versionId}/restore`)`
    - Implement `setDefaultVersion(versionId)` — calls `apiClient.post(`/versions/${versionId}/set-default`)`, then refreshes the versions list
    - Implement `reset()` to clear state
    - Follow the Zustand `create` pattern used in `data-sources-store.ts`
    - _Requirements: 4.1, 6.3, 8.3_

  - [-] 4.2 Create the `VersionHistoryPanel` component
    - Create `frontend/components/models/version-history-panel.tsx`
    - Accept props: `modelId: string`, `modelType: "semantic" | "domain"`, `onRestoreComplete?: () => void`
    - On mount, call `fetchVersions(modelId, modelType)` from the version store
    - Render a chronological list showing `version_number`, `description`, `created_at`, `created_by` for each entry
    - The default version should have a "Default" badge displayed next to it
    - Each entry has a 3-dot menu (⋮) with actions: "Set as Default" and "Restore"
    - "Set as Default" calls `setDefaultVersion(id)` — updates the listing to show this version's data
    - "Restore" triggers a confirmation dialog, then calls `restoreVersion(id)` and invokes `onRestoreComplete` callback
    - Show loading spinner while fetching
    - Show error toast on failure
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [-] 4.3 Integrate `VersionHistoryPanel` into semantic model and domain model detail pages
    - Add the `VersionHistoryPanel` component to the semantic model detail/overview page (e.g., `/models/semantic/{id}` or the sidebar)
    - Add the `VersionHistoryPanel` component to the domain model detail page (`/models/domain-models/{id}`)
    - Pass `modelId`, `modelType`, and an `onRestoreComplete` callback that refreshes the parent model data
    - _Requirements: 6.1, 8.4_

- [ ] 5. Deploy dialog integration
  - [~] 5.1 Patch the Semantic Model Deploy Dialog to create a version on deploy
    - In the semantic wizard stepper's `handleConfirmDeploy`, after deploy succeeds, fire `apiClient.post("/versions", { model_id, model_type: "semantic", version_number, description, snapshot })` using the current model's JSONB data
    - The version_number comes from the existing version label input
    - If this is the first version, it becomes the default automatically (handled by backend)
    - _Requirements: 5.1, 5.2, 5.3, 8.5_

  - [~] 5.2 Patch the Domain Model Deploy Dialog to create a version on deploy
    - In the domain model entities page's `handleConfirmDeploy`, after deploy succeeds, fire `apiClient.post("/versions", { model_id, model_type: "domain", version_number, description, snapshot })` using the current model's JSONB data
    - The version_number comes from the existing version input
    - If this is the first version, it becomes the default automatically (handled by backend)
    - _Requirements: 5.1, 5.2, 5.3, 8.5_

- [~] 6. Final checkpoint
  - Ensure all code compiles without errors, frontend builds cleanly, ask the user if questions arise.

## Notes

- All new backend code lives in isolated files: `model_version.py` (model), `model_version.py` (schema), `model_versions.py` (service), `model_versions.py` (router)
- All new frontend code lives in isolated files: `version-store.ts`, `version-history-panel.tsx`
- The only existing files modified are: Deploy Dialogs (single POST call addition), `main.py` (router registration), and model detail pages (add VersionHistoryPanel)
- The `is_default` column with a partial unique index ensures exactly one default version per model at the database level
- The "Set as Default" action determines which version's data is shown on the listing pages — the parent model's `version` field is updated to match
- Snapshot captures all JSONB fields at creation time — no lazy loading or references

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3"] },
    { "id": 4, "tasks": ["4.1", "4.2", "4.3"] },
    { "id": 5, "tasks": ["5.1", "5.2"] }
  ]
}
```
