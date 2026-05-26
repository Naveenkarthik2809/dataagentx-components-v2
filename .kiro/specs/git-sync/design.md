# Design Document: Git Sync

## Overview

Git Sync provides bidirectional synchronization between DataAgentX workspaces and GitHub repositories. The system serializes workspace entities (pipelines, semantic models, domain models, agents, connections, policies, contracts) into human-readable YAML metadata files and native code files (SQL, Python, Markdown), enabling version control, code review, and environment promotion workflows.

The architecture follows an event-driven approach using Temporal workflows for async operations, Redis for debouncing, and the GitHub REST API for repository interactions. The design prioritizes data safety (no secret leakage), idempotent operations, and clear conflict resolution semantics.

### Key Design Decisions

1. **Temporal for async sync operations** — Leverages the existing Temporal infrastructure for durable, retryable workflow execution rather than introducing a new async mechanism.
2. **Lock file for identity tracking** — A `.dataagentx/lock.yaml` file in the repository maps platform UUIDs to file paths, enabling reliable entity identity across renames and re-imports.
3. **SHA-256 checksums for conflict detection** — Three-way comparison (platform checksum, git checksum, last-synced checksum) provides unambiguous conflict detection without requiring full content diffing.
4. **Serializer/Deserializer pattern** — Each entity type implements a concrete serializer/deserializer, enabling type-specific handling while maintaining a consistent interface.
5. **Debounce via Redis** — Batches rapid saves into single commits using a sliding window, reducing GitHub API calls and commit noise.

## Architecture

```mermaid
graph TB
    subgraph "FastAPI Application"
        API[Git Sync Router]
        GS[GitSyncService]
        SER[Serializer Registry]
        DES[Deserializer Registry]
        EXP[ExportService]
        IMP[ImportService]
        CD[ConflictDetector]
        CR[ConflictResolver]
        PS[PromotionService]
        BM[BranchManager]
    end

    subgraph "Temporal Workers"
        ASW[AutoSyncWorkflow]
        ASA[AutoSyncActivities]
    end

    subgraph "Infrastructure"
        Redis[(Redis)]
        DB[(PostgreSQL)]
        GH[GitHub API]
    end

    API --> GS
    GS --> EXP
    GS --> IMP
    GS --> PS
    GS --> BM
    EXP --> SER
    EXP --> GH
    IMP --> DES
    IMP --> CD
    IMP --> GH
    CD --> CR
    GS --> ASW
    ASW --> ASA
    ASA --> Redis
    ASA --> SER
    ASA --> GH
    GS --> DB
    EXP --> DB
    IMP --> DB

```

### Sync Flow Sequence

```mermaid
sequenceDiagram
    participant User
    participant API as FastAPI Router
    participant GS as GitSyncService
    participant EXP as ExportService
    participant SER as Serializer
    participant LF as LockFileManager
    participant GH as GitHub API

    User->>API: POST /git-sync/export
    API->>GS: trigger_export(workspace_id, message)
    GS->>GS: validate config exists, status != syncing
    GS->>GS: set status = "syncing"
    GS->>EXP: export_all(workspace_id)
    EXP->>SER: serialize_all(entities)
    SER-->>EXP: file_tree (YAML + code files)
    EXP->>LF: generate_lock_file(entities, file_tree)
    LF-->>EXP: lock.yaml content
    EXP->>GH: create_commit(branch, files + lock.yaml, message)
    GH-->>EXP: commit_sha
    EXP-->>GS: ExportResult(sha, files_changed)
    GS->>GS: set status = "idle", update last_sync_at
    GS-->>API: ExportResponse
    API-->>User: 200 OK
```

## Components and Interfaces

### 1. GitSyncConfig Model

Extends the existing `WorkspaceServiceConfig` pattern with git-sync-specific fields stored in the `config` JSONB column.

```python
# Stored in workspace_service_configs.config JSONB
class GitSyncConfigData(BaseModel):
    repo_owner: str = Field(max_length=39)
    repo_name: str = Field(max_length=100)
    branch: str = Field(max_length=255)
    path_prefix: str = Field(max_length=255, default="")
    sync_mode: Literal["platform_to_git", "git_to_platform", "bidirectional"]
    commit_prefix: str = Field(max_length=50, default="[dataagentx]")
    auto_sync: bool = Field(default=False)
    environment_binding: Optional[Literal["DEV", "STAGING", "PROD"]] = None
    last_sync_at: Optional[datetime] = None
    last_commit_sha: Optional[str] = Field(None, max_length=40)
    sync_status: Literal["idle", "syncing", "error"] = "idle"
    error_summary: Optional[ErrorSummary] = None
```

### 2. Serializer Interface

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass

@dataclass
class SerializedFile:
    """A single file produced by serialization."""
    relative_path: str  # e.g., "pipelines/my-pipeline/metadata.yaml"
    content: str
    extension: str  # ".yaml", ".sql", ".py", ".md"

@dataclass
class SerializationResult:
    """Complete serialization output for one entity."""
    entity_id: UUID
    entity_type: str
    entity_slug: str
    files: list[SerializedFile]
    checksum: str  # SHA-256 of canonical content

class BaseSerializer(ABC):
    """Base class for entity-type-specific serializers."""

    SENSITIVE_PATTERNS: ClassVar[set[str]] = {
        "*_secret", "*_token", "*_key", "*_password", "auth_config"
    }

    @abstractmethod
    def serialize(self, entity: Any) -> SerializationResult:
        """Serialize a platform entity into file representations."""
        ...

    def _exclude_sensitive_fields(self, data: dict) -> dict:
        """Remove fields matching sensitive patterns."""
        ...

    def _compute_checksum(self, files: list[SerializedFile]) -> str:
        """Compute SHA-256 checksum of canonical file content."""
        ...

    def _slugify(self, name: str) -> str:
        """Convert entity name to lowercase alphanumeric-and-hyphen slug (1-128 chars)."""
        ...
```

### 3. Deserializer Interface

```python
@dataclass
class DeserializationError:
    """Structured error from deserialization."""
    file_path: str
    field_name: Optional[str]
    error_type: Literal["missing_field", "invalid_value", "syntax_error", "missing_file"]
    message: str
    line_number: Optional[int] = None

@dataclass
class DeserializationResult:
    """Result of deserializing one entity directory."""
    entity_type: str
    entity_data: Optional[dict]  # None if validation failed
    errors: list[DeserializationError]
    source_path: str

class BaseDeserializer(ABC):
    """Base class for entity-type-specific deserializers."""

    @abstractmethod
    def deserialize(self, files: dict[str, str]) -> DeserializationResult:
        """Parse file contents into entity data structure."""
        ...

    @abstractmethod
    def get_schema(self) -> type[BaseModel]:
        """Return the Pydantic schema for validation."""
        ...
```

### 4. Lock File Manager

```python
@dataclass
class LockEntry:
    """Single entry in the lock file."""
    entity_id: UUID
    file_path: str
    entity_type: str
    entity_name: str
    checksum: str  # SHA-256

class LockFileManager:
    """Manages the .dataagentx/lock.yaml file."""

    LOCK_FILE_PATH: ClassVar[str] = ".dataagentx/lock.yaml"

    def generate(self, entries: list[LockEntry]) -> str:
        """Generate lock file YAML content from entries."""
        ...

    def parse(self, content: str) -> list[LockEntry]:
        """Parse lock file YAML content into entries.
        Raises LockFileCorruptedError if YAML is invalid."""
        ...

    def update_entry(self, entries: list[LockEntry], entity_id: UUID,
                     new_path: str, new_name: str, new_checksum: str) -> list[LockEntry]:
        """Update or insert an entry by entity_id (no duplicates)."""
        ...

    def remove_entry(self, entries: list[LockEntry], entity_id: UUID) -> list[LockEntry]:
        """Remove an entry by entity_id."""
        ...
```

### 5. Conflict Detector

```python
@dataclass
class ConflictInfo:
    """Information about a detected conflict."""
    entity_id: UUID
    entity_type: str
    file_path: str
    platform_checksum: str
    git_checksum: str
    lock_checksum: str
    platform_modified_at: datetime
    git_modified_at: datetime

class ConflictDetector:
    """Detects conflicts using three-way checksum comparison."""

    def detect(
        self,
        platform_entities: list[EntityChecksum],
        git_entities: list[EntityChecksum],
        lock_entries: list[LockEntry],
    ) -> tuple[list[ConflictInfo], list[EntityChecksum], list[EntityChecksum]]:
        """
        Returns:
            - conflicts: entities modified on both sides
            - platform_only: entities only modified on platform
            - git_only: entities only modified on git
        """
        ...
```

### 6. Export Service

```python
class ExportService:
    """Orchestrates manual and auto-sync exports."""

    def __init__(self, github_client: GitHubClient,
                 serializer_registry: SerializerRegistry,
                 lock_manager: LockFileManager, db: Session):
        ...

    async def export_all(
        self,
        workspace_id: UUID,
        commit_message: Optional[str] = None,
    ) -> ExportResult:
        """Full workspace export to configured branch."""
        ...

    async def export_entities(
        self,
        workspace_id: UUID,
        entity_changes: list[EntityChange],
        commit_message: str,
    ) -> ExportResult:
        """Export specific changed entities (used by auto-sync)."""
        ...
```

### 7. Import Service

```python
@dataclass
class ImportResult:
    """Summary of an import operation."""
    created: int
    updated: int
    deleted: int
    skipped_validation: int
    skipped_conflicts: int
    errors: list[DeserializationError]
    conflicts: list[ConflictInfo]

class ImportService:
    """Orchestrates imports from GitHub repository."""

    async def import_all(
        self,
        workspace_id: UUID,
        branch: Optional[str] = None,
        dry_run: bool = False,
    ) -> ImportResult:
        """Full import from configured or specified branch."""
        ...

    async def _resolve_identity(
        self,
        deserialized: list[DeserializationResult],
        lock_entries: list[LockEntry],
        workspace_entities: list[Any],
    ) -> list[ImportAction]:
        """Determine create/update/delete actions using lock file."""
        ...
```

### 8. Auto-Sync Temporal Workflow

```python
# app/temporal/workflows/git_sync.py

@workflow.defn
class AutoSyncWorkflow:
    """Temporal workflow for debounced auto-sync commits."""

    @workflow.run
    async def run(self, params: AutoSyncParams) -> AutoSyncResult:
        """
        1. Wait for debounce window (5s sliding)
        2. Collect all entity changes
        3. Serialize changed entities
        4. Commit to GitHub
        5. Update lock file and sync status
        """
        ...

# app/temporal/activities/git_sync.py

@activity.defn
async def serialize_entities(params: SerializeParams) -> list[SerializedFile]:
    """Serialize a batch of changed entities."""
    ...

@activity.defn
async def commit_to_github(params: CommitParams) -> CommitResult:
    """Create a single commit with all file changes."""
    ...

@activity.defn
async def update_sync_status(params: StatusUpdateParams) -> None:
    """Update GitSyncConfig status and last_sync_at."""
    ...
```

### 9. Debounce Manager

```python
class DebounceManager:
    """Redis-backed debounce for auto-sync batching."""

    WINDOW_SECONDS: ClassVar[int] = 5

    def __init__(self, redis_client: Redis):
        self.redis = redis_client

    async def queue_change(self, workspace_id: UUID, change: EntityChange) -> bool:
        """
        Queue a change. Returns True if this starts a new window.
        Uses Redis sorted sets with timestamp scores.
        """
        ...

    async def get_pending_changes(self, workspace_id: UUID) -> list[EntityChange]:
        """Retrieve and clear all pending changes for a workspace."""
        ...

    async def has_active_window(self, workspace_id: UUID) -> bool:
        """Check if a debounce window is currently active."""
        ...
```

### 10. GitHub Client

```python
class GitHubClient:
    """Wrapper around GitHub REST API for git-sync operations."""

    def __init__(self, token: str, repo_owner: str, repo_name: str):
        ...

    async def validate_write_access(self) -> bool:
        """Check if the authenticated user has push access."""
        ...

    async def get_file_tree(self, branch: str, path_prefix: str) -> list[FileEntry]:
        """Retrieve the file tree for a branch/path."""
        ...

    async def create_commit(
        self, branch: str, files: list[FileChange], message: str
    ) -> str:
        """Create a single commit with multiple file changes. Returns commit SHA."""
        ...

    async def get_file_content(self, branch: str, path: str) -> str:
        """Read a single file's content."""
        ...

    async def create_pull_request(
        self, head: str, base: str, title: str, body: str
    ) -> PullRequestResult:
        """Create a pull request."""
        ...

    async def list_branches(self) -> list[BranchInfo]:
        """List repository branches with metadata."""
        ...

    async def get_commit_history(
        self, branch: str, page: int = 1, per_page: int = 50
    ) -> list[CommitInfo]:
        """Get commit history for a branch."""
        ...

    async def compare_branches(self, base: str, head: str) -> BranchComparison:
        """Compare two branches (ahead/behind counts)."""
        ...
```

### 11. Promotion Service

```python
class PromotionService:
    """Creates pull requests for environment promotion."""

    async def promote(
        self,
        workspace_id: UUID,
        target_branch: str,
    ) -> PromotionResult:
        """
        Create a PR from workspace branch to target branch.
        Includes markdown checklist of changed entities in PR body.
        """
        ...

    def _build_pr_body(self, changes: list[EntityChange]) -> str:
        """Generate markdown checklist for PR body."""
        ...
```

### 12. Commit Message Generator

```python
class CommitMessageGenerator:
    """Generates commit messages based on entity changes."""

    def generate(
        self, changes: list[EntityChange], commit_prefix: str
    ) -> str:
        """
        Generate commit message based on change count:
        - 1 change: "{prefix} {action} {type}: {name}"
        - 2-3 changes: "{prefix} {action1} {type}: {name}, {action2} ..."
        - 4+ changes: "{prefix} {count} changes ({n} {type}s, ...)"
        """
        ...
```

## Data Models

### Database Schema Additions

The git-sync feature leverages the existing `workspace_service_configs` table with `service_type = 'github'` for storing the connection and sync configuration. Additional tables are needed for conflict tracking and sync history.

```sql
-- Conflicts table for tracking unresolved conflicts
CREATE TABLE git_sync_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    entity_id UUID NOT NULL,
    entity_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    platform_checksum TEXT NOT NULL,
    git_checksum TEXT NOT NULL,
    lock_checksum TEXT NOT NULL,
    platform_modified_at TIMESTAMPTZ NOT NULL,
    git_modified_at TIMESTAMPTZ NOT NULL,
    resolution_strategy TEXT,  -- NULL = unresolved
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_gsc_resolution CHECK (
        resolution_strategy IN ('platform_wins', 'git_wins', 'manual', 'skip')
    )
);

CREATE INDEX idx_gsc_workspace_unresolved
    ON git_sync_conflicts(workspace_id)
    WHERE resolved_at IS NULL;
```

```sql
-- Sync history / audit log entries
CREATE TABLE git_sync_history (
    id UUID PRIMARY KEY DEFAULT gen_uuid_v7(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES users(id),
    action_type TEXT NOT NULL,  -- 'export', 'import', 'auto_sync', 'promote', 'pull'
    branch TEXT NOT NULL,
    commit_sha TEXT,
    entities_affected JSONB NOT NULL DEFAULT '[]'::jsonb,
    result TEXT NOT NULL,  -- 'success', 'partial_failure', 'failure'
    error_message TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    CONSTRAINT ck_gsh_action CHECK (
        action_type IN ('export', 'import', 'auto_sync', 'promote', 'pull')
    ),
    CONSTRAINT ck_gsh_result CHECK (
        result IN ('success', 'partial_failure', 'failure')
    )
);

CREATE INDEX idx_gsh_workspace_time
    ON git_sync_history(workspace_id, started_at DESC);
```

### Lock File Format

```yaml
# .dataagentx/lock.yaml
version: 1
entities:
  "550e8400-e29b-41d4-a716-446655440000":
    file_path: "pipelines/etl-daily-load/metadata.yaml"
    entity_type: "pipeline"
    entity_name: "ETL Daily Load"
    checksum: "sha256:a3f2b8c9d1e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0"
  "660e8400-e29b-41d4-a716-446655440001":
    file_path: "semantic_models/revenue-model/metadata.yaml"
    entity_type: "semantic_model"
    entity_name: "Revenue Model"
    checksum: "sha256:b4f3c9d0e2f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a1"
```

### Serialized Entity File Structure

```
{path_prefix}/
├── pipelines/
│   └── etl-daily-load/
│       ├── metadata.yaml
│       ├── extract.sql
│       └── transform.py
├── semantic_models/
│   └── revenue-model/
│       ├── metadata.yaml
│       └── measures.sql
├── agents/
│   └── support-agent/
│       ├── metadata.yaml
│       └── prompt.md
└── .dataagentx/
    └── lock.yaml
```

### Entity YAML Metadata Example

```yaml
# pipelines/etl-daily-load/metadata.yaml
kind: pipeline
name: ETL Daily Load
description: Daily extraction and transformation pipeline
version: 3
schedule:
  cron: "0 2 * * *"
  timezone: UTC
nodes:
  - id: extract-node
    type: sql_extract
    code_file: extract.sql
  - id: transform-node
    type: python_transform
    code_file: transform.py
    depends_on: [extract-node]
# Note: No credentials, tokens, or connection passwords appear here
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Serialization Round-Trip

*For any* valid Syncable_Entity, serializing it and then deserializing the resulting files SHALL produce an entity whose non-secret fields are equal to the corresponding fields of the original entity.

**Validates: Requirements 2.5, 3.6**

### Property 2: Sensitive Field Exclusion

*For any* Syncable_Entity containing fields classified as credentials, authentication tokens, API keys, connection passwords, or secret values (matching patterns `*_secret`, `*_token`, `*_key`, `*_password`, `auth_config`), the serialized output SHALL not contain those field values — the fields are omitted entirely rather than replaced with placeholders.

**Validates: Requirements 2.4, 2.8, 14.1, 14.7**

### Property 3: YAML Structural Validity

*For any* Syncable_Entity, the serialized YAML metadata file SHALL be parseable by a compliant YAML parser and SHALL contain a "kind" field whose value matches the entity's type identifier.

**Validates: Requirements 2.2, 2.7**

### Property 4: File Organization Determinism

*For any* Syncable_Entity with a given name and type, the serializer SHALL produce files at paths matching `{path_prefix}/{entity_type}/{entity_slug}/` where entity_slug is a deterministic, lowercase, alphanumeric-and-hyphen string of 1-128 characters derived from the entity name.

**Validates: Requirements 2.3**

### Property 5: Native Code File Separation

*For any* Syncable_Entity containing native code (SQL, Python, or Markdown), the serializer SHALL store the code in separate files with extensions `.sql`, `.py`, or `.md` respectively, and the YAML metadata SHALL reference these files rather than inlining the code.

**Validates: Requirements 2.6**

### Property 6: Configuration Validation

*For any* GitSyncConfig input, the system SHALL accept configurations where repo_owner ≤ 39 chars, repo_name ≤ 100 chars, branch ≤ 255 chars, path_prefix ≤ 255 chars, sync_mode ∈ {platform_to_git, git_to_platform, bidirectional}, and commit_prefix ≤ 50 chars; and SHALL reject configurations violating any of these constraints.

**Validates: Requirements 1.2**

### Property 7: Lock File Integrity

*For any* set of exported entities, the lock file SHALL contain exactly one entry per entity mapping its UUID to the current file path, entity type, entity name, and SHA-256 checksum — with no duplicate UUIDs even after entity renames.

**Validates: Requirements 5.1, 5.2, 5.7**

### Property 8: Lock File Deletion Tracking

*For any* entity that has been deleted from the platform, the lock file generated on the next export SHALL not contain an entry for that entity's UUID.

**Validates: Requirements 5.3**

### Property 9: Conflict Detection Three-Way Comparison

*For any* entity with a lock file entry, the system SHALL flag it as a conflict if and only if both the platform checksum and the git checksum differ from the last-synced checksum in the lock file. If only one side differs, no conflict is flagged.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4**

### Property 10: Missing Lock Entry Conflict

*For any* entity that exists on both the platform and the Git repository but has no corresponding entry in the lock file, the system SHALL flag it as a conflict.

**Validates: Requirements 8.6, 8.7**

### Property 11: Commit Message Format

*For any* set of entity changes within a debounce window, the generated commit message SHALL follow the format: single change uses "{prefix} {action} {type}: {name}", 2-3 changes lists each, and 4+ changes uses "{prefix} {count} changes ({n} {type}s, ...)".

**Validates: Requirements 6.4, 6.5, 6.6**

### Property 12: Debounce Batching

*For any* sequence of entity save events occurring within a 5-second sliding window, the debounce manager SHALL batch them into a single commit rather than creating individual commits per save.

**Validates: Requirements 6.2**

### Property 13: Import Identity Resolution

*For any* entity present in the repository but absent from the workspace (no lock file match), the import service SHALL create it. For any entity in the lock file but absent from the repository, the import service SHALL soft-delete it from the workspace.

**Validates: Requirements 7.2, 7.4**

### Property 14: Import Partial Application

*For any* mix of valid and invalid entity files in a repository, the import service SHALL apply changes for all valid entities and skip only the invalid ones, including each validation error in the results summary.

**Validates: Requirements 7.6**

### Property 15: Dry-Run Immutability

*For any* import scenario, a dry-run import SHALL return a preview listing each affected entity with its planned action (create, update, delete) and summary counts, without modifying any workspace entities.

**Validates: Requirements 7.5**

### Property 16: Conflict Resolution Correctness

*For any* conflict resolved with "platform_wins", the platform version SHALL be retained and the git file overwritten on next sync. For "git_wins", the git version SHALL overwrite the platform entity. For "manual" with valid content, the merged content SHALL be applied to both sides.

**Validates: Requirements 9.1, 9.2, 9.3**

### Property 17: Invalid Manual Merge Rejection

*For any* merged content submitted for manual conflict resolution that fails schema validation, the system SHALL reject the submission and retain the conflict in its unresolved state.

**Validates: Requirements 9.4**

### Property 18: Promotion PR Body Checklist

*For any* set of entity changes between two branches, the promotion service SHALL generate a PR body containing a markdown checklist where each item includes the action (created, updated, deleted), entity type, and entity name.

**Validates: Requirements 11.2**

### Property 19: Deserialization Error Reporting

*For any* YAML file that fails schema validation, the deserializer SHALL return errors identifying the file path, field name, and nature of each validation failure in a single response.

**Validates: Requirements 3.2, 3.3**

### Property 20: Audit Log Completeness

*For any* sync operation (export, import, auto-sync, promote, pull), the system SHALL create an audit log entry containing the actor identity, operation type, affected entity identifiers, timestamp, and outcome status.

**Validates: Requirements 13.4, 14.4**

## Error Handling

### Error Categories

| Category | Handling Strategy | User Impact |
|----------|------------------|-------------|
| **Authentication Failure** | Set status to "error", return specific reason (expired/revoked/insufficient scopes) | User must reconfigure credentials |
| **GitHub API Error** | Abort operation, preserve state, return error message | User retries manually |
| **Rate Limit Exceeded** | Queue operations (max 100), retry after reset time (max 60 min) | Transparent delay; error if exceeded |
| **Validation Error** | Skip invalid entities, apply valid ones, report all errors | Partial success with error details |
| **Lock File Corruption** | Reject import, return error, leave entities unchanged | User must fix lock file in repo |
| **Conflict** | Flag entity, skip from auto-update, present for resolution | User resolves manually |
| **Temporal Unavailable** | Mark status "error", preserve queued changes for retry | Auto-sync paused until recovery |
| **Branch Unavailable** | Mark status "error", skip commit | User must fix branch config |
| **Concurrent Export** | Reject with "already syncing" message | User waits for current operation |

### Retry Strategy

Auto-sync failures use exponential backoff:
- Attempt 1: Immediate
- Attempt 2: After 1 second
- Attempt 3: After 2 seconds
- Attempt 4: After 4 seconds
- After 4 attempts: Mark status as "error"

Rate limit handling:
- Queue pending operations (max 100)
- Wait for `X-RateLimit-Reset` header value
- Maximum wait: 60 minutes
- If queue exceeds 100 or wait exceeds 60 min: discard queue, mark error

### State Machine

```mermaid
stateDiagram-v2
    [*] --> idle: Configuration saved
    idle --> syncing: Export/Import/AutoSync triggered
    syncing --> idle: Operation succeeds
    syncing --> error: Operation fails (after retries)
    error --> idle: User reconfigures or retry succeeds
    error --> syncing: Retry triggered
```

## Testing Strategy

### Property-Based Testing (Hypothesis)

The feature is well-suited for property-based testing due to its pure transformation logic (serialization/deserialization), deterministic conflict detection, and input-dependent commit message generation.

**Library**: `hypothesis` (already in requirements.txt)
**Configuration**: Minimum 100 examples per property test
**Tag format**: `Feature: git-sync, Property {N}: {title}`

Property tests target the following components:
- **Serializer/Deserializer**: Round-trip, sensitive field exclusion, YAML validity, file organization
- **LockFileManager**: Integrity, deletion tracking, rename handling
- **ConflictDetector**: Three-way comparison logic
- **CommitMessageGenerator**: Format rules based on change count
- **DebounceManager**: Batching behavior
- **ImportService**: Identity resolution, partial application, dry-run immutability
- **ConflictResolver**: Resolution strategy correctness
- **PromotionService**: PR body generation

### Unit Tests (Example-Based)

Unit tests cover specific scenarios, edge cases, and integration points:
- Authentication error handling (expired, revoked, insufficient scopes)
- Export rejection when not configured or already syncing
- Lock file missing/corrupted scenarios
- GitHub API error responses
- Branch unavailability
- Rate limit queue overflow
- Authorization checks (non-admin denied)
- Commit message length validation

### Integration Tests

Integration tests verify end-to-end flows with mocked GitHub API:
- Full export workflow (serialize → commit → update status)
- Full import workflow (read tree → parse → resolve → apply)
- Auto-sync via Temporal workflow (save → debounce → commit)
- Promotion PR creation
- Manual pull with conflict detection

### Test File Organization

```
backend/tests/
├── properties/
│   ├── test_git_sync_serializer.py      # Properties 1-5
│   ├── test_git_sync_config.py          # Property 6
│   ├── test_git_sync_lock_file.py       # Properties 7-8
│   ├── test_git_sync_conflict.py        # Properties 9-10, 16-17
│   ├── test_git_sync_commit_message.py  # Property 11
│   ├── test_git_sync_debounce.py        # Property 12
│   ├── test_git_sync_import.py          # Properties 13-15, 19
│   ├── test_git_sync_promotion.py       # Property 18
│   └── test_git_sync_audit.py           # Property 20
├── test_git_sync_export.py              # Unit + integration tests for export
├── test_git_sync_import.py              # Unit + integration tests for import
├── test_git_sync_auto_sync.py           # Unit tests for auto-sync flow
└── test_git_sync_promotion.py           # Unit tests for promotion
```
