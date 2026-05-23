# Requirements Document

## Introduction

Git Sync enables bidirectional synchronization between DataAgentX workspaces and GitHub repositories. The feature allows users to export workspace entities (pipelines, semantic models, domain models, agents, connections, policies, contracts) as version-controlled YAML and native code files, auto-sync changes on save, import from Git repositories with conflict resolution, and promote changes between environments via pull requests.

## Glossary

- **Git_Sync_System**: The backend service responsible for serializing, exporting, importing, and synchronizing workspace entities with a configured GitHub repository.
- **Serializer**: A component that converts a platform entity into one or more file representations (YAML metadata + native code files).
- **Deserializer**: A component that parses file representations back into platform entity data structures.
- **Workspace**: A DataAgentX workspace containing entities such as pipelines, semantic models, domain models, agents, connections, policies, and contracts.
- **Syncable_Entity**: A platform entity type eligible for Git synchronization: pipeline, semantic_model, domain_model, agent, connection, policy, or contract.
- **Lock_File**: A YAML file (.dataagentx/lock.yaml) stored in the repository that maps entity IDs to file paths for identity tracking across sync operations.
- **Export_Service**: The orchestration component that serializes all workspace entities and commits them to the configured GitHub repository.
- **Import_Service**: The orchestration component that reads a GitHub repository, parses files, and creates or updates platform entities.
- **Conflict**: A state where both the platform entity and the corresponding Git file have been modified since the last successful sync.
- **Conflict_Resolution_Strategy**: One of four approaches to resolve a conflict: platform_wins, git_wins, manual, or skip.
- **Auto_Sync_Trigger**: A post-save hook that queues entity changes for automatic commit to Git.
- **Debounce_Manager**: A Redis-backed component that batches rapid entity changes within a configurable time window before committing.
- **Promotion_Service**: A component that creates GitHub pull requests to move changes from one branch to another for environment promotion.
- **Branch_Manager**: A component that manages branch listing, comparison, and commit history retrieval.
- **Git_Sync_Config**: A database record storing the GitHub repository connection settings, sync preferences, and status for a workspace.
- **Commit_Prefix**: A configurable string prepended to all auto-generated commit messages (default: "[dataagentx]").

## Requirements

### Requirement 1: GitHub Authentication Configuration

**User Story:** As a workspace administrator, I want to connect my workspace to a GitHub repository using OAuth credentials, so that the platform can read from and write to the repository on my behalf.

#### Acceptance Criteria

1. THE Git_Sync_System SHALL authenticate with GitHub using OAuth tokens with scopes: repo, read:org, read:user, and workflow.
2. WHEN a user configures Git Sync, THE Git_Sync_System SHALL validate and persist the repository owner (maximum 39 characters), repository name (maximum 100 characters), target branch (maximum 255 characters), path prefix (maximum 255 characters), sync mode (one of: platform_to_git, git_to_platform, bidirectional), and commit prefix (maximum 50 characters) in the Git_Sync_Config record.
3. WHEN a user updates the Git Sync configuration, THE Git_Sync_System SHALL validate that the authenticated user has write access to the specified repository before saving.
4. IF the write-access validation in criterion 3 fails, THEN THE Git_Sync_System SHALL reject the configuration update, return an error message indicating the user lacks write access to the specified repository, and not modify the existing Git_Sync_Config record.
5. THE Git_Sync_System SHALL support Personal Access Tokens with scopes repo, read:org, and workflow as an alternative to OAuth for authentication.
6. IF the OAuth token or Personal Access Token is expired, revoked, or lacks the required scopes, THEN THE Git_Sync_System SHALL return an error message indicating the specific authentication failure reason (expired, revoked, or insufficient scopes) and set the Git_Sync_Config status to "error".

### Requirement 2: Entity Serialization

**User Story:** As a developer, I want workspace entities to be serialized into human-readable YAML and native code files, so that they can be version-controlled and reviewed in Git.

#### Acceptance Criteria

1. THE Serializer SHALL convert each Syncable_Entity into one YAML metadata file and zero or more native code files (SQL, Python, or Markdown).
2. THE Serializer SHALL include a "kind" field in each YAML metadata file whose value matches one of the defined Syncable_Entity type identifiers (e.g., pipeline, semantic_model, domain_model, agent, connection, policy, contract).
3. THE Serializer SHALL organize files using the pattern: `{path_prefix}/{entity_type}/{entity_slug}/` within the repository, where entity_slug is a lowercase, alphanumeric-and-hyphen string of 1 to 128 characters derived deterministically from the entity name.
4. THE Serializer SHALL exclude all credentials, authentication configurations, and secret values from serialized output.
5. THE Serializer SHALL produce output such that deserializing the serialized files yields an entity whose non-secret fields are equal to the corresponding fields of the original Syncable_Entity (round-trip property).
6. IF a Syncable_Entity contains native code (SQL queries, Python scripts, or Markdown prompts), THEN THE Serializer SHALL store the code in separate files using the extensions .sql for SQL, .py for Python, and .md for Markdown.
7. THE Serializer SHALL produce YAML metadata files that are valid YAML parseable by any compliant YAML 1.1 or 1.2 parser.
8. IF a Syncable_Entity contains a field classified as a credential, authentication configuration, or secret value, THEN THE Serializer SHALL omit that field from the YAML metadata file rather than replacing it with a placeholder or empty value.

### Requirement 3: Entity Deserialization

**User Story:** As a developer, I want to parse YAML and native code files from a Git repository back into platform entities, so that I can import configurations from version control.

#### Acceptance Criteria

1. WHEN the Deserializer receives a set of files grouped by entity directory, THE Deserializer SHALL parse each YAML metadata file and its associated native code files (SQL, Python, Markdown) into the corresponding platform entity data structure as defined by the BaseDeserializer contract.
2. THE Deserializer SHALL validate parsed files against the entity-specific Pydantic schema and return error messages that identify the file path, the field name, and the nature of each validation failure.
3. IF a YAML file is missing required fields, THEN THE Deserializer SHALL return an error listing all missing field names for that file in a single response.
4. IF a native code file referenced in the YAML metadata is missing from the repository, THEN THE Deserializer SHALL return an error identifying the missing file path.
5. IF a YAML file contains syntax errors that prevent parsing, THEN THE Deserializer SHALL return an error identifying the file path and the line number where parsing failed.
6. WHEN a valid serialized file set is deserialized and then re-serialized, THE Deserializer and Serializer SHALL produce output that is semantically equivalent to the original input, meaning all field values and code content are preserved regardless of YAML key ordering or trailing whitespace differences.

### Requirement 4: Manual Export to Git

**User Story:** As a workspace administrator, I want to manually export all workspace entities to a configured GitHub repository, so that I can create a version-controlled backup of my workspace.

#### Acceptance Criteria

1. WHEN a user triggers a manual export, THE Export_Service SHALL serialize all Syncable_Entity instances in the workspace and commit them to the configured branch within 120 seconds.
2. WHEN a user provides a custom commit message of 1 to 72 characters, THE Export_Service SHALL use that message for the Git commit.
3. WHEN a user does not provide a commit message, THE Export_Service SHALL generate a default commit message containing the commit_prefix from Git_Sync_Config, the action performed, the entity types changed, and the count of entities affected.
4. THE Export_Service SHALL generate and include the Lock_File (.dataagentx/lock.yaml) in every export commit.
5. WHEN the export completes successfully, THE Git_Sync_System SHALL update the Git_Sync_Config with the new commit SHA, set last_sync_at to the current timestamp, and set status to "idle".
6. WHEN the export completes successfully, THE Git_Sync_System SHALL return the commit SHA, number of files changed, and target branch to the user.
7. IF the export fails due to a GitHub API error, THEN THE Git_Sync_System SHALL set the Git_Sync_Config status to "error" and return an error message indicating the nature of the GitHub API failure.
8. WHILE an export is in progress, THE Git_Sync_System SHALL set the Git_Sync_Config status to "syncing".
9. IF a user triggers a manual export while the Git_Sync_Config status is "syncing", THEN THE Git_Sync_System SHALL reject the request and return an error message indicating that an export is already in progress.
10. IF a user triggers a manual export and no Git_Sync_Config is configured for the workspace, THEN THE Git_Sync_System SHALL reject the request and return an error message indicating that Git sync has not been configured.
11. IF a user provides a custom commit message that is empty or exceeds 72 characters, THEN THE Export_Service SHALL reject the request and return an error message indicating the allowed commit message length.

### Requirement 5: Lock File Management

**User Story:** As a developer, I want a lock file to track the mapping between platform entity IDs and their file paths in the repository, so that entities can be reliably identified across sync operations.

#### Acceptance Criteria

1. THE Lock_File SHALL map each entity's platform UUID to its file path, entity type, entity name, and last-synced content checksum computed using the SHA-256 algorithm.
2. WHEN an entity is exported, THE Lock_File SHALL be updated with the entity's current file path, entity name, and recomputed checksum.
3. WHEN an entity is deleted from the platform, THE Lock_File SHALL remove the corresponding entry during the next export.
4. THE Lock_File SHALL be stored at the path `.dataagentx/lock.yaml` within the repository.
5. IF the Lock_File is missing from the repository during import, THEN THE Import_Service SHALL treat all entities as new and generate a fresh Lock_File after completing the import.
6. IF the Lock_File is present but cannot be parsed as valid YAML, THEN THE Import_Service SHALL reject the import, return an error message indicating the lock file is corrupted, and leave existing platform entities unchanged.
7. WHEN an exported entity's file path changes due to a rename, THE Lock_File SHALL update the file path for the existing UUID entry rather than creating a duplicate entry.

### Requirement 6: Auto-Sync on Entity Save

**User Story:** As a developer, I want changes to workspace entities to be automatically committed to Git when I save them, so that my Git repository stays up to date without manual intervention.

#### Acceptance Criteria

1. IF auto_sync is enabled in the Git_Sync_Config, THEN WHEN a Syncable_Entity is created, updated, or deleted, THE Auto_Sync_Trigger SHALL queue the change for commit.
2. THE Debounce_Manager SHALL batch all queued changes within a 5-second window into a single commit, where the window starts from the first queued change and resets if a new change arrives before the window expires.
3. WHEN the debounce window expires, THE Git_Sync_System SHALL serialize all changed entities and create a single commit containing all changes on the configured branch.
4. WHEN a single entity changes within one debounce window, THE Git_Sync_System SHALL generate a commit message in the format: "{Commit_Prefix} {Action} {entity_type}: {entity_name}".
5. WHEN 2 to 3 entities change within one debounce window, THE Git_Sync_System SHALL generate a commit message listing each change in the format: "{Commit_Prefix} {Action1} {entity_type}: {name}, {Action2} {entity_type}: {name}".
6. WHEN more than 3 entities change within one debounce window, THE Git_Sync_System SHALL generate a commit message in the format: "{Commit_Prefix} {count} changes ({count_per_type} {entity_type}s, ...)".
7. THE Git_Sync_System SHALL execute auto-sync commits asynchronously using a Temporal workflow such that the user's save operation completes without waiting for the Git commit, adding no more than 200 milliseconds of latency to the save response.
8. IF an auto-sync commit fails, THEN THE Git_Sync_System SHALL retry the commit up to 3 times with exponential backoff starting at 1 second (1s, 2s, 4s) before marking the sync status as "error" in the Git_Sync_Config.
9. WHILE auto_sync is disabled in the Git_Sync_Config, THE Auto_Sync_Trigger SHALL not queue any changes for commit.
10. IF the Temporal workflow service is unavailable when an auto-sync commit is triggered, THEN THE Git_Sync_System SHALL mark the sync status as "error" in the Git_Sync_Config and preserve the queued changes for retry when the service recovers.
11. WHEN a new entity change occurs while a previous auto-sync commit is in progress, THE Debounce_Manager SHALL queue the new change into a separate debounce window independent of the in-progress commit.

### Requirement 7: Import from Git Repository

**User Story:** As a workspace administrator, I want to import entities from a GitHub repository into my workspace, so that I can restore a workspace or set up a new environment from version-controlled definitions.

#### Acceptance Criteria

1. WHEN a user triggers an import, THE Import_Service SHALL read the file tree from the configured branch, parse all entity files, resolve entity identity using the Lock_File, and create or update entities in the workspace, completing within 120 seconds for repositories containing up to 500 entity files.
2. WHEN an entity exists in the repository but not in the workspace (no matching entry in the Lock_File), THE Import_Service SHALL create the entity in the workspace and record its mapping in the Lock_File.
3. WHEN an entity exists in both the repository and the workspace and the workspace entity has not been modified since the last successful sync (based on the last_sync_at timestamp), THE Import_Service SHALL update the workspace entity with the repository version.
4. WHEN an entity exists in the Lock_File but not in the repository, THE Import_Service SHALL soft-delete the entity from the workspace.
5. WHEN a user requests a dry-run import, THE Import_Service SHALL return a preview listing each affected entity with its file path, entity kind, entity name, and planned action (create, update, or delete), along with a summary count per action type, without modifying any entities.
6. WHEN an import is triggered, THE Import_Service SHALL validate all entity files for YAML syntax and schema conformance before applying any changes; IF one or more files fail validation, THEN THE Import_Service SHALL skip only the invalid entities, apply changes for all valid entities, and include each validation error (file path and failure reason) in the results summary.
7. IF the GitHub API is unreachable or returns an error during import, THEN THE Import_Service SHALL abort the import without modifying any workspace entities and return an error indicating the connectivity failure.
8. IF an entity exists in both the repository and the workspace and the workspace entity has been modified after the last successful sync, THEN THE Import_Service SHALL flag the entity as a conflict, skip it from automatic update, and include it in the results summary as an unresolved conflict.
9. WHEN the import completes, THE Import_Service SHALL return a results summary containing the count of entities created, updated, soft-deleted, skipped due to validation errors, and skipped due to conflicts.

### Requirement 8: Conflict Detection

**User Story:** As a developer, I want the system to detect when both the platform and Git have changes to the same entity since the last sync, so that I can resolve conflicts before they cause data loss.

#### Acceptance Criteria

1. WHEN an entity's current checksum on both the platform and the Git repository differs from the last-synced checksum stored in the Lock_File, THE Git_Sync_System SHALL flag the entity as a Conflict.
2. WHEN only the platform checksum differs from the last-synced checksum in the Lock_File and the Git checksum matches the last-synced checksum, THE Git_Sync_System SHALL proceed with the sync operation for that entity without flagging a conflict.
3. WHEN only the Git checksum differs from the last-synced checksum in the Lock_File and the platform checksum matches the last-synced checksum, THE Git_Sync_System SHALL proceed with the sync operation for that entity without flagging a conflict.
4. THE Git_Sync_System SHALL detect conflicts by comparing the entity's current checksum on each side against the last-synced checksum stored in the Lock_File.
5. WHEN conflicts exist, THE Git_Sync_System SHALL provide a list of all conflicting entities (up to 500 entities) with their entity ID, entity type, file path, platform modification timestamp, and Git modification timestamp.
6. IF the Lock_File is missing or does not contain a last-synced checksum for an entity that exists on both the platform and the Git repository, THEN THE Git_Sync_System SHALL flag that entity as a Conflict.
7. IF an entity with the same entity type and name exists on both the platform and the Git repository but has no entry in the Lock_File, THEN THE Git_Sync_System SHALL flag that entity as a Conflict.

### Requirement 9: Conflict Resolution

**User Story:** As a developer, I want to resolve sync conflicts using different strategies, so that I can choose the appropriate resolution for each situation.

#### Acceptance Criteria

1. WHEN a user selects the "platform_wins" strategy for a conflicting entity, THE Git_Sync_System SHALL retain the platform version of the entity, mark the conflict as resolved, and overwrite the corresponding Git file on the next export or auto-sync commit.
2. WHEN a user selects the "git_wins" strategy for a conflicting entity, THE Git_Sync_System SHALL import the Git version, overwrite the platform entity with the Git content, and mark the conflict as resolved.
3. WHEN a user selects the "manual" strategy and submits merged content for a conflicting entity, THE Git_Sync_System SHALL validate that the submitted content conforms to the entity's schema, apply the validated content to both the platform entity and the Git file, and mark the conflict as resolved.
4. IF a user submits merged content for the "manual" strategy that fails schema validation, THEN THE Git_Sync_System SHALL reject the submission, display an error message indicating the validation failures, and retain the conflict in its unresolved state.
5. WHEN a user selects the "skip" strategy for a conflicting entity, THE Git_Sync_System SHALL leave the conflict unresolved, exclude the entity from the current sync operation, and re-present the conflict on subsequent sync operations until it is resolved using a different strategy.
6. WHEN a user requests the diff view for a conflicting entity, THE Git_Sync_System SHALL display a unified diff comparing the platform version and the Git version, showing added, removed, and unchanged lines.
7. IF a conflict resolution operation fails due to a Git communication error or platform persistence error, THEN THE Git_Sync_System SHALL retain the conflict in its unresolved state, display an error message indicating the failure reason, and allow the user to retry the resolution.

### Requirement 10: Branch-Environment Binding

**User Story:** As a workspace administrator, I want to bind my workspace to a specific Git branch and environment level, so that changes are isolated per environment and can be promoted through a defined workflow.

#### Acceptance Criteria

1. THE Git_Sync_Config SHALL support an environment_binding field with values: DEV, STAGING, or PROD, defaulting to unset (null) when no binding has been configured.
2. WHEN a workspace is bound to a branch, THE Git_Sync_System SHALL direct all auto-sync commits to that specific branch.
3. IF the bound branch does not exist or is unreachable when an auto-sync commit is attempted, THEN THE Git_Sync_System SHALL mark the sync status as error, skip the commit, and display an error message indicating the branch is unavailable.
4. THE Branch_Manager SHALL list all branches in the configured repository with their associated environment binding, last commit SHA, and ahead/behind counts relative to the main branch, returning at most 100 branches per request.
5. THE Branch_Manager SHALL provide commit history for any branch, including commit SHA, message, author, date, and number of files changed, returning at most 50 commits per request with pagination support.

### Requirement 11: Environment Promotion via Pull Requests

**User Story:** As a workspace administrator, I want to promote changes from one environment to another by creating a pull request, so that changes go through a review process before reaching higher environments.

#### Acceptance Criteria

1. WHEN a user triggers a promotion, THE Promotion_Service SHALL create a GitHub pull request from the workspace's current branch to the specified target branch.
2. THE Promotion_Service SHALL include in the pull request body a Markdown checklist listing each entity changed since the last promotion to the target branch, where each checklist item contains the action performed (created, updated, or deleted), the entity type, and the entity name.
3. WHEN the pull request is successfully created, THE Promotion_Service SHALL return the pull request URL, PR number, head branch, and base branch to the user.
4. IF the target branch has branch protection rules requiring reviews, THEN THE Promotion_Service SHALL create the PR and include in the response a flag indicating that approval is required before merge.
5. IF there are no differences between the workspace's current branch and the target branch, THEN THE Promotion_Service SHALL not create a pull request and SHALL return an error message indicating that no changes are available to promote.
6. IF the GitHub API is unreachable or returns an error during pull request creation, THEN THE Promotion_Service SHALL return an error message indicating the promotion failed and SHALL preserve the workspace state unchanged.

### Requirement 12: Manual Pull from Git

**User Story:** As a workspace administrator, I want to manually pull changes from the configured Git branch into my workspace, so that I can sync changes from merged pull requests into my environment.

#### Acceptance Criteria

1. WHEN a workspace administrator triggers a manual pull, THE Git_Sync_System SHALL execute a full import from the configured branch using the Import_Service and return a summary indicating the number of entities created, updated, and deleted.
2. WHEN a user specifies a branch for the pull operation, THE Git_Sync_System SHALL import from the specified branch instead of the configured default.
3. THE Git_Sync_System SHALL apply the same conflict detection and resolution logic during a manual pull as during a standard import.
4. IF the specified branch does not exist or is not accessible in the configured repository, THEN THE Git_Sync_System SHALL reject the pull request and display an error message indicating the branch could not be found or accessed.
5. IF the pull operation fails due to a network error, authentication failure, or invalid repository content, THEN THE Git_Sync_System SHALL abort the import without modifying existing workspace entities and display an error message indicating the cause of failure.
6. IF a user without the workspace administrator role attempts to trigger a manual pull, THEN THE Git_Sync_System SHALL deny the operation and indicate that administrator privileges are required.

### Requirement 13: Sync Status and History

**User Story:** As a developer, I want to see the current sync status and history of sync operations, so that I can monitor the health of my Git synchronization.

#### Acceptance Criteria

1. THE Git_Sync_System SHALL expose the current sync status including: a boolean indicating whether Git sync is configured, last_sync_at timestamp (ISO 8601), current branch name, pending changes count (number of entities modified since last_sync_at), and last commit SHA (40-character hex string).
2. THE Git_Sync_System SHALL maintain a status field on Git_Sync_Config with values: "idle", "syncing", or "error".
3. WHEN a sync operation transitions between states (idle to syncing, syncing to idle, syncing to error, or error to idle), THE Git_Sync_System SHALL update the status field within 2 seconds of the transition event.
4. THE Git_Sync_System SHALL log all sync operations (exports, imports, auto-syncs, promotions) in the platform audit log with the actor identifier, action type, timestamp (ISO 8601), and result ("success" or "failure").
5. IF the status field is "error", THEN THE Git_Sync_System SHALL expose an error summary including the failed operation type, the timestamp of the failure, and an error message indicating the reason for failure.

### Requirement 14: Security and Data Protection

**User Story:** As a security-conscious administrator, I want to ensure that sensitive data is never exposed through Git synchronization, so that credentials and secrets remain protected.

#### Acceptance Criteria

1. THE Serializer SHALL exclude all credential fields, authentication tokens, API keys, connection passwords, and secret values (any field marked as sensitive in the entity schema or matching the patterns `*_secret`, `*_token`, `*_key`, `*_password`, `auth_config`) from serialized output for all entity types.
2. THE Git_Sync_System SHALL store OAuth tokens and Personal Access Tokens in the database in encrypted form such that the stored value is not readable as plaintext without the application decryption key.
3. THE Git_Sync_System SHALL batch multiple file operations into a single GitHub API commit request per sync operation to remain within the GitHub API rate limit of 5,000 requests per hour.
4. THE Git_Sync_System SHALL log all sync operations (export, import, pull, promote) in the audit log including the actor identity, operation type, list of affected entity identifiers, and outcome status (success, partial_failure, or failure with error reason).
5. IF the GitHub API rate limit is exceeded, THEN THE Git_Sync_System SHALL queue pending operations (up to a maximum of 100 queued operations) and retry after the rate limit reset time indicated in the API response header, with a maximum wait duration of 60 minutes.
6. IF the queued operations exceed 100 or the rate limit does not reset within 60 minutes, THEN THE Git_Sync_System SHALL discard the queue, mark the sync status as "error", and log the failure in the audit log.
7. WHEN a serialization operation completes, THE Git_Sync_System SHALL validate that the serialized output contains no values matching known sensitive field patterns before committing to the Git repository.
