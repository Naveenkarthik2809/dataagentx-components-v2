# Requirements Document

## Introduction

Model Versioning adds a dedicated `model_versions` table to capture full JSONB snapshots of semantic and domain models at deploy time. Users assign a manual version string (e.g., "1.0.0") during the deploy dialog, view a chronological version history list, and restore any previous version. The implementation is fully isolated in new files with minimal changes to existing deploy flows.

## Glossary

- **Versioning_Service**: The backend service responsible for creating, listing, and retrieving model version records in the `model_versions` table.
- **Versioning_API**: The FastAPI router exposing REST endpoints for model version operations.
- **Version_Store**: The frontend Zustand store managing version history state and API calls.
- **Version_History_Panel**: The frontend UI component displaying a chronological list of versions for a given model.
- **Deploy_Dialog**: The existing frontend dialog where users finalize and deploy a semantic or domain model.
- **Model_Type**: A Python string enum with values "semantic" and "domain", stored in the `model_type` column.
- **Snapshot**: A full JSONB copy of all model fields at the time of version creation.
- **Version_Number**: A user-provided string label (e.g., "1.0.0", "2.1-beta") entered manually in the Deploy_Dialog.

## Requirements

### Requirement 1: Version Record Creation

**User Story:** As a model author, I want a version snapshot to be saved when I deploy a model, so that I have a historical record of every deployed state.

#### Acceptance Criteria

1. WHEN a user submits the Deploy_Dialog with a Version_Number, THE Versioning_API SHALL create a new record in the `model_versions` table containing the model's id, workspace_id, Model_Type, Version_Number, optional description, full Snapshot of all JSONB fields, created_at timestamp, and created_by user id.
2. THE Versioning_API SHALL accept a POST request at `/versions` with a JSON body containing model_id, model_type, version_number, description (optional), and snapshot.
3. WHEN the version_number field is empty or missing in the request body, THE Versioning_API SHALL return a 422 validation error with a descriptive message.
4. WHEN the model_id does not reference an existing model in the workspace, THE Versioning_API SHALL return a 404 error.
5. THE Versioning_Service SHALL store the Snapshot as a complete copy of all JSONB fields of the source model at the time of creation.

### Requirement 2: Version History Listing

**User Story:** As a model author, I want to view a list of all previous versions of a model, so that I can track changes over time.

#### Acceptance Criteria

1. THE Versioning_API SHALL expose a GET endpoint at `/versions` that accepts query parameters model_id and model_type and returns a paginated list of version records.
2. WHEN a user requests the version history, THE Versioning_API SHALL return records ordered by created_at descending (newest first).
3. THE Versioning_API SHALL return each version record with id, version_number, description, created_at, and created_by fields (excluding the full Snapshot for list responses).
4. WHEN no versions exist for the given model_id, THE Versioning_API SHALL return an empty list with a 200 status code.
5. THE Versioning_API SHALL scope all queries to the current workspace_id to enforce multi-tenant isolation.

### Requirement 3: Single Version Retrieval

**User Story:** As a model author, I want to view the full details of a specific version, so that I can inspect what was deployed at that point in time.

#### Acceptance Criteria

1. THE Versioning_API SHALL expose a GET endpoint at `/versions/{id}` that returns the full version record including the Snapshot.
2. WHEN the requested version id does not exist in the current workspace, THE Versioning_API SHALL return a 404 error.

### Requirement 4: Version Restoration

**User Story:** As a model author, I want to restore a model to a previous version, so that I can revert unwanted changes.

#### Acceptance Criteria

1. WHEN a user triggers a restore action for a specific version, THE Version_Store SHALL send a POST request to `/versions/{id}/restore`.
2. WHEN a restore request is received, THE Versioning_Service SHALL overwrite the target model's JSONB fields with the values from the selected version's Snapshot.
3. WHEN a restore request is received, THE Versioning_Service SHALL update the model's `version` field to the restored version's Version_Number.
4. WHEN a restore is completed successfully, THE Versioning_API SHALL return the updated model data with a 200 status code.
5. IF the version id does not exist or belongs to a different workspace, THEN THE Versioning_API SHALL return a 404 error.

### Requirement 5: Version Number Input in Deploy Dialog

**User Story:** As a model author, I want to type a version label during deploy, so that I can use meaningful version identifiers like "1.0.0" or "2.1-beta".

#### Acceptance Criteria

1. WHEN the Deploy_Dialog is displayed, THE Deploy_Dialog SHALL render a text input field for Version_Number entry.
2. THE Deploy_Dialog SHALL require the Version_Number field to be non-empty before allowing submission.
3. WHEN the user submits the Deploy_Dialog, THE Deploy_Dialog SHALL pass the entered Version_Number to the version creation API call.

### Requirement 6: Frontend Version History Panel

**User Story:** As a model author, I want a version history panel in the model detail view, so that I can browse and restore past versions without leaving the page.

#### Acceptance Criteria

1. THE Version_History_Panel SHALL display a chronological list of versions showing version_number, description, created_at, and created_by for each entry.
2. WHEN a user selects a version entry, THE Version_History_Panel SHALL provide a restore action button.
3. WHEN the restore action is confirmed, THE Version_Store SHALL call the restore endpoint and refresh the model data in the parent store.
4. WHILE the version history is loading, THE Version_History_Panel SHALL display a loading indicator.
5. IF the restore operation fails, THEN THE Version_History_Panel SHALL display an error message to the user.

### Requirement 7: Model Type Enum Extensibility

**User Story:** As a developer, I want model_type to be a Python enum, so that adding future model types requires only extending the enum without schema changes.

#### Acceptance Criteria

1. THE Versioning_Service SHALL define Model_Type as a Python string enum with initial values "semantic" and "domain".
2. THE Versioning_API SHALL validate that the model_type field in requests matches a valid Model_Type enum value.
3. WHEN an invalid model_type is provided, THE Versioning_API SHALL return a 422 validation error.

### Requirement 8: Code Isolation

**User Story:** As a developer, I want the versioning feature to be implemented in dedicated new files, so that existing code remains stable and review is straightforward.

#### Acceptance Criteria

1. THE Versioning_Service SHALL be implemented in a new dedicated service file separate from existing service modules.
2. THE Versioning_API SHALL be implemented in a new dedicated router file separate from existing router modules.
3. THE Version_Store SHALL be implemented in a new dedicated store file separate from existing frontend stores.
4. THE Version_History_Panel SHALL be implemented in new dedicated component files separate from existing components.
5. WHEN integrating with existing deploy flows, THE Deploy_Dialog SHALL require only the addition of a single POST call to the Versioning_API after the existing deploy logic completes.
