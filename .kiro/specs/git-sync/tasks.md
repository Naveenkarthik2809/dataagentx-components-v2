# Implementation Plan: Git Sync

## Overview

This plan implements bidirectional Git synchronization between DataAgentX workspaces and GitHub repositories. The implementation follows a bottom-up approach: data models and interfaces first, then core serialization/deserialization logic, lock file management, conflict detection, export/import services, auto-sync via Temporal, and finally promotion and branch management. Property-based tests validate correctness properties defined in the design.

## Tasks

- [ ] 1. Set up database schema and core data models
  - [ ] 1.1 Create Alembic migration for git_sync_conflicts and git_sync_history tables
    - Create migration file with both tables as defined in the design (git_sync_conflicts with resolution strategy check constraint, git_sync_history with action/result check constraints)
    - Add indexes: idx_gsc_workspace_unresolved, idx_gsh_workspace_time
    - _Requirements: 8.5, 9.1, 9.2, 13.4, 14.4_

  - [ ] 1.2 Implement GitSyncConfigData Pydantic model and ErrorSummary
    - Create `app/models/git_sync_config.py` with GitSyncConfigData extending BaseModel
    - Include all fields: repo_owner (max 39), repo_name (max 100), branch (max 255), path_prefix (max 255), sync_mode, commit_prefix (max 50), auto_sync, environment_binding, last_sync_at, last_commit_sha, sync_status, error_summary
    - Implement ErrorSummary model with failed_operation, failure_timestamp, error_message
    - _Requirements: 1.2, 10.1, 13.1, 13.2_

  - [ ] 1.3 Implement core data classes (SerializedFile, SerializationResult, DeserializationError, DeserializationResult, LockEntry, ConflictInfo, EntityChange)
    - Create `app/services/git_sync/models.py` with all shared dataclasses
    - Include ExportResult, ImportResult, AutoSyncParams, AutoSyncResult, CommitParams, CommitResult
    - _Requirements: 2.1, 3.1, 5.1, 8.1_

  - [ ]* 1.4 Write property test for GitSyncConfigData validation (Property 6)
    - **Property 6: Configuration Validation**
    - Generate arbitrary GitSyncConfig inputs and verify acceptance/rejection based on field constraints
    - **Validates: Requirements 1.2**

- [ ] 2. Implement Serializer framework and entity serializers
  - [ ] 2.1 Implement BaseSerializer abstract class with sensitive field exclusion and slug generation
    - Create `app/services/git_sync/serializers/base.py`
    - Implement `_exclude_sensitive_fields` matching patterns: `*_secret`, `*_token`, `*_key`, `*_password`, `auth_config`
    - Implement `_compute_checksum` using SHA-256 over canonical file content
    - Implement `_slugify` producing lowercase alphanumeric-and-hyphen strings (1-128 chars)
    - _Requirements: 2.3, 2.4, 2.8, 14.1_

  - [ ] 2.2 Implement concrete serializers for all entity types (pipeline, semantic_model, domain_model, agent, connection, policy, contract)
    - Create `app/services/git_sync/serializers/` with one module per entity type
    - Each serializer produces YAML metadata with "kind" field and separates native code into .sql/.py/.md files
    - Implement SerializerRegistry for type-based dispatch
    - _Requirements: 2.1, 2.2, 2.6, 2.7_

  - [ ]* 2.3 Write property test for serialization round-trip (Property 1)
    - **Property 1: Serialization Round-Trip**
    - Generate arbitrary valid entities, serialize then deserialize, verify non-secret fields are equal
    - **Validates: Requirements 2.5, 3.6**

  - [ ]* 2.4 Write property test for sensitive field exclusion (Property 2)
    - **Property 2: Sensitive Field Exclusion**
    - Generate entities with sensitive fields, serialize, verify no sensitive values appear in output
    - **Validates: Requirements 2.4, 2.8, 14.1, 14.7**

  - [ ]* 2.5 Write property test for YAML structural validity (Property 3)
    - **Property 3: YAML Structural Validity**
    - Generate arbitrary entities, serialize, verify YAML is parseable and contains correct "kind" field
    - **Validates: Requirements 2.2, 2.7**

  - [ ]* 2.6 Write property test for file organization determinism (Property 4)
    - **Property 4: File Organization Determinism**
    - Generate entities with various names, verify file paths match `{path_prefix}/{entity_type}/{entity_slug}/` pattern deterministically
    - **Validates: Requirements 2.3**

  - [ ]* 2.7 Write property test for native code file separation (Property 5)
    - **Property 5: Native Code File Separation**
    - Generate entities with SQL/Python/Markdown code, verify code stored in separate files with correct extensions
    - **Validates: Requirements 2.6**

- [ ] 3. Implement Deserializer framework and entity deserializers
  - [ ] 3.1 Implement BaseDeserializer abstract class with schema validation
    - Create `app/services/git_sync/deserializers/base.py`
    - Implement YAML parsing with line-number error reporting
    - Implement Pydantic schema validation with structured error collection
    - _Requirements: 3.1, 3.2, 3.3, 3.5_

  - [ ] 3.2 Implement concrete deserializers for all entity types
    - Create `app/services/git_sync/deserializers/` with one module per entity type
    - Each deserializer parses YAML metadata and associated native code files
    - Handle missing file references with appropriate error reporting
    - Implement DeserializerRegistry for type-based dispatch
    - _Requirements: 3.1, 3.4_

  - [ ]* 3.3 Write property test for deserialization error reporting (Property 19)
    - **Property 19: Deserialization Error Reporting**
    - Generate YAML files with missing/invalid fields, verify errors identify file path, field name, and failure nature
    - **Validates: Requirements 3.2, 3.3**

- [ ] 4. Implement Lock File Manager
  - [ ] 4.1 Implement LockFileManager class
    - Create `app/services/git_sync/lock_file.py`
    - Implement generate(), parse(), update_entry(), remove_entry() methods
    - Lock file stored at `.dataagentx/lock.yaml` with version field
    - Handle corrupted YAML with LockFileCorruptedError
    - Ensure update_entry replaces existing UUID entries (no duplicates on rename)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.6, 5.7_

  - [ ]* 4.2 Write property test for lock file integrity (Property 7)
    - **Property 7: Lock File Integrity**
    - Generate sets of entities, produce lock file, verify exactly one entry per UUID with correct fields and no duplicates
    - **Validates: Requirements 5.1, 5.2, 5.7**

  - [ ]* 4.3 Write property test for lock file deletion tracking (Property 8)
    - **Property 8: Lock File Deletion Tracking**
    - Generate entities, delete some, regenerate lock file, verify deleted entities are absent
    - **Validates: Requirements 5.3**

- [ ] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement Conflict Detection and Resolution
  - [ ] 6.1 Implement ConflictDetector with three-way checksum comparison
    - Create `app/services/git_sync/conflict_detector.py`
    - Implement detect() method returning conflicts, platform_only changes, and git_only changes
    - Both sides differ from lock = conflict; only one side differs = no conflict
    - Handle missing lock entries (flag as conflict)
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.7_

  - [ ] 6.2 Implement ConflictResolver with all four strategies
    - Create `app/services/git_sync/conflict_resolver.py`
    - Implement platform_wins, git_wins, manual (with schema validation), and skip strategies
    - Persist resolution in git_sync_conflicts table
    - Generate unified diff for diff view
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

  - [ ]* 6.3 Write property test for conflict detection three-way comparison (Property 9)
    - **Property 9: Conflict Detection Three-Way Comparison**
    - Generate entity checksums with various platform/git/lock combinations, verify conflict flagging logic
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4**

  - [ ]* 6.4 Write property test for missing lock entry conflict (Property 10)
    - **Property 10: Missing Lock Entry Conflict**
    - Generate entities existing on both sides without lock entries, verify they are flagged as conflicts
    - **Validates: Requirements 8.6, 8.7**

  - [ ]* 6.5 Write property test for conflict resolution correctness (Property 16)
    - **Property 16: Conflict Resolution Correctness**
    - Generate conflicts and apply each strategy, verify correct outcomes (platform retained, git overwrites, manual applied)
    - **Validates: Requirements 9.1, 9.2, 9.3**

  - [ ]* 6.6 Write property test for invalid manual merge rejection (Property 17)
    - **Property 17: Invalid Manual Merge Rejection**
    - Generate invalid merged content, verify rejection and conflict remains unresolved
    - **Validates: Requirements 9.4**

- [ ] 7. Implement GitHub Client
  - [ ] 7.1 Implement GitHubClient wrapper class
    - Create `app/services/git_sync/github_client.py`
    - Implement validate_write_access(), get_file_tree(), create_commit(), get_file_content()
    - Implement create_pull_request(), list_branches(), get_commit_history(), compare_branches()
    - Handle rate limiting with queue (max 100 operations, max 60 min wait)
    - Batch file operations into single commit requests
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 14.3, 14.5, 14.6_

- [ ] 8. Implement Export Service
  - [ ] 8.1 Implement ExportService with full workspace export
    - Create `app/services/git_sync/export_service.py`
    - Implement export_all() orchestrating serialization, lock file generation, and commit
    - Implement export_entities() for auto-sync partial exports
    - Validate config exists and status != syncing before export
    - Set status transitions: idle → syncing → idle/error
    - Enforce 120-second timeout
    - _Requirements: 4.1, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10_

  - [ ] 8.2 Implement commit message validation and custom message handling
    - Validate custom messages: 1-72 characters, reject empty or oversized
    - Generate default messages using CommitMessageGenerator when no custom message provided
    - _Requirements: 4.2, 4.3, 4.11_

  - [ ] 8.3 Implement post-export sensitive field validation
    - After serialization, scan output for values matching sensitive patterns before committing
    - Abort export if sensitive data detected
    - _Requirements: 14.7_

- [ ] 9. Implement Commit Message Generator and Debounce Manager
  - [ ] 9.1 Implement CommitMessageGenerator
    - Create `app/services/git_sync/commit_message.py`
    - 1 change: "{prefix} {action} {type}: {name}"
    - 2-3 changes: "{prefix} {action1} {type}: {name}, {action2} {type}: {name}"
    - 4+ changes: "{prefix} {count} changes ({n} {type}s, ...)"
    - _Requirements: 6.4, 6.5, 6.6_

  - [ ]* 9.2 Write property test for commit message format (Property 11)
    - **Property 11: Commit Message Format**
    - Generate varying numbers of entity changes, verify message format matches the rules
    - **Validates: Requirements 6.4, 6.5, 6.6**

  - [ ] 9.3 Implement DebounceManager with Redis-backed sliding window
    - Create `app/services/git_sync/debounce.py`
    - Implement queue_change(), get_pending_changes(), has_active_window()
    - Use Redis sorted sets with timestamp scores
    - 5-second sliding window that resets on new changes
    - _Requirements: 6.2, 6.11_

  - [ ]* 9.4 Write property test for debounce batching (Property 12)
    - **Property 12: Debounce Batching**
    - Generate sequences of save events within 5-second windows, verify batching into single commits
    - **Validates: Requirements 6.2**

- [ ] 10. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 11. Implement Import Service
  - [ ] 11.1 Implement ImportService with full import workflow
    - Create `app/services/git_sync/import_service.py`
    - Implement import_all() orchestrating: read file tree → parse → resolve identity → detect conflicts → apply changes
    - Handle missing lock file (treat all as new, generate fresh lock file)
    - Handle corrupted lock file (reject import with error)
    - Enforce 120-second timeout for up to 500 entity files
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6, 7.7, 7.8, 7.9, 5.5, 5.6_

  - [ ] 11.2 Implement dry-run import mode
    - Return preview listing each entity with file path, kind, name, and planned action (create/update/delete)
    - Include summary counts per action type
    - Ensure no workspace modifications during dry-run
    - _Requirements: 7.5_

  - [ ]* 11.3 Write property test for import identity resolution (Property 13)
    - **Property 13: Import Identity Resolution**
    - Generate repository/workspace/lock file states, verify correct create/soft-delete decisions
    - **Validates: Requirements 7.2, 7.4**

  - [ ]* 11.4 Write property test for import partial application (Property 14)
    - **Property 14: Import Partial Application**
    - Generate mixes of valid/invalid entity files, verify valid ones applied and invalid ones skipped with errors
    - **Validates: Requirements 7.6**

  - [ ]* 11.5 Write property test for dry-run immutability (Property 15)
    - **Property 15: Dry-Run Immutability**
    - Generate import scenarios, run dry-run, verify no workspace state changes and correct preview returned
    - **Validates: Requirements 7.5**

- [ ] 12. Implement Auto-Sync Temporal Workflow
  - [ ] 12.1 Implement AutoSyncWorkflow and activities
    - Create `app/temporal/workflows/git_sync.py` and `app/temporal/activities/git_sync.py`
    - Implement workflow: wait for debounce window → collect changes → serialize → commit → update status
    - Implement activities: serialize_entities, commit_to_github, update_sync_status
    - Ensure async execution adds no more than 200ms latency to save response
    - _Requirements: 6.1, 6.3, 6.7, 6.9_

  - [ ] 12.2 Implement auto-sync retry logic and error handling
    - Exponential backoff: 1s, 2s, 4s (3 retries before marking error)
    - Handle Temporal unavailability: mark error, preserve queued changes
    - Handle new changes during in-progress commit (separate debounce window)
    - _Requirements: 6.8, 6.10, 6.11_

  - [ ] 12.3 Implement Auto_Sync_Trigger hook on entity save
    - Create post-save hook that queues changes via DebounceManager when auto_sync is enabled
    - Skip queueing when auto_sync is disabled
    - Start Temporal workflow when new debounce window begins
    - _Requirements: 6.1, 6.9_

- [ ] 13. Implement Promotion Service and Branch Manager
  - [ ] 13.1 Implement BranchManager
    - Create `app/services/git_sync/branch_manager.py`
    - Implement list_branches() with environment binding, last commit SHA, ahead/behind counts (max 100 per request)
    - Implement get_commit_history() with pagination (max 50 per request)
    - _Requirements: 10.2, 10.3, 10.4, 10.5_

  - [ ] 13.2 Implement PromotionService with PR creation
    - Create `app/services/git_sync/promotion_service.py`
    - Implement promote() creating PR from workspace branch to target branch
    - Generate markdown checklist PR body listing each entity change (action, type, name)
    - Handle no-diff case (return error, don't create PR)
    - Handle branch protection (flag approval required in response)
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [ ]* 13.3 Write property test for promotion PR body checklist (Property 18)
    - **Property 18: Promotion PR Body Checklist**
    - Generate sets of entity changes, verify PR body contains correct markdown checklist items
    - **Validates: Requirements 11.2**

- [ ] 14. Implement API Router and GitSyncService orchestration
  - [ ] 14.1 Implement GitSyncService orchestration layer
    - Create `app/services/git_sync/service.py`
    - Wire together ExportService, ImportService, PromotionService, BranchManager, ConflictResolver
    - Implement configuration CRUD with write-access validation
    - Implement manual pull (delegates to ImportService with conflict detection)
    - _Requirements: 1.2, 1.3, 1.4, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

  - [ ] 14.2 Implement FastAPI router with all endpoints
    - Create `app/routers/git_sync.py`
    - POST /git-sync/config — create/update configuration
    - GET /git-sync/status — current sync status
    - POST /git-sync/export — trigger manual export
    - POST /git-sync/import — trigger import (with dry_run query param)
    - POST /git-sync/pull — manual pull
    - POST /git-sync/promote — create promotion PR
    - GET /git-sync/branches — list branches
    - GET /git-sync/branches/{branch}/commits — commit history
    - GET /git-sync/conflicts — list unresolved conflicts
    - POST /git-sync/conflicts/{id}/resolve — resolve a conflict
    - GET /git-sync/conflicts/{id}/diff — get diff view
    - _Requirements: 1.2, 4.1, 7.1, 11.1, 12.1, 13.1_

  - [ ] 14.3 Implement authorization checks and token encryption
    - Enforce workspace administrator role for export, import, pull, promote, config operations
    - Encrypt OAuth tokens and PATs before database storage
    - _Requirements: 12.6, 14.2_

- [ ] 15. Implement Audit Logging and Sync Status
  - [ ] 15.1 Implement audit logging for all sync operations
    - Create `app/services/git_sync/audit.py`
    - Log all operations (export, import, auto_sync, promote, pull) to git_sync_history table
    - Include actor_id, action_type, branch, commit_sha, entities_affected, result, error_message
    - Ensure status transitions update within 2 seconds
    - _Requirements: 13.3, 13.4, 13.5, 14.4_

  - [ ]* 15.2 Write property test for audit log completeness (Property 20)
    - **Property 20: Audit Log Completeness**
    - Generate sync operations, verify audit entries contain all required fields
    - **Validates: Requirements 13.4, 14.4**

- [ ] 16. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document using Hypothesis
- Unit tests validate specific examples and edge cases
- The implementation uses Python with FastAPI, Pydantic, Temporal, Redis, and PostgreSQL as specified in the design
- All 20 correctness properties from the design are covered by property test sub-tasks

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["1.4", "2.1", "3.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "4.2", "4.3"] },
    { "id": 3, "tasks": ["2.3", "2.4", "2.5", "2.6", "2.7", "3.3", "6.1", "7.1"] },
    { "id": 4, "tasks": ["6.2", "6.3", "6.4", "9.1", "9.3"] },
    { "id": 5, "tasks": ["6.5", "6.6", "9.2", "9.4", "8.1"] },
    { "id": 6, "tasks": ["8.2", "8.3", "11.1"] },
    { "id": 7, "tasks": ["11.2", "11.3", "11.4", "11.5", "12.1"] },
    { "id": 8, "tasks": ["12.2", "12.3", "13.1", "13.2"] },
    { "id": 9, "tasks": ["13.3", "14.1"] },
    { "id": 10, "tasks": ["14.2", "14.3", "15.1"] },
    { "id": 11, "tasks": ["15.2"] }
  ]
}
```
