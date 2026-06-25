"""
Git Sync shared data models — dataclasses used across serializers,
services, and workflows.
"""

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Literal, Optional
from uuid import UUID


# ─── Enums ────────────────────────────────────────────────────────────────────


class EntityType(str, Enum):
    PIPELINE = "pipeline"
    SEMANTIC_MODEL = "semantic_model"
    DOMAIN_MODEL = "domain_model"
    AGENT = "agent"
    CONNECTION = "connection"
    POLICY = "policy"
    CONTRACT = "contract"


class ChangeAction(str, Enum):
    CREATED = "created"
    UPDATED = "updated"
    DELETED = "deleted"


# ─── Serialization Models ─────────────────────────────────────────────────────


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


# ─── Deserialization Models ───────────────────────────────────────────────────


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


# ─── Lock File Models ─────────────────────────────────────────────────────────


@dataclass
class LockEntry:
    """Single entry in the lock file."""

    entity_id: UUID
    file_path: str
    entity_type: str
    entity_name: str
    checksum: str  # SHA-256


# ─── Conflict Models ─────────────────────────────────────────────────────────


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


# ─── Entity Checksum (for conflict detection input) ──────────────────────────


@dataclass
class EntityChecksum:
    """Checksum data for conflict detection comparison."""

    entity_id: UUID
    entity_type: str
    entity_name: str
    file_path: str
    checksum: str
    modified_at: datetime


# ─── Change Tracking ─────────────────────────────────────────────────────────


@dataclass
class EntityChange:
    """Describes a create/update/delete event on an entity."""

    entity_id: UUID
    entity_type: str
    entity_name: str
    action: ChangeAction
    timestamp: datetime


# ─── Export Models ────────────────────────────────────────────────────────────


@dataclass
class ExportResult:
    """Result of an export operation."""

    commit_sha: str
    files_changed: int
    branch: str
    canvas_state: Optional[dict] = None


# ─── Import Models ────────────────────────────────────────────────────────────


@dataclass
class ImportAction:
    """Planned action for a single entity during import."""

    entity_id: Optional[UUID]  # None for new entities
    entity_type: str
    entity_name: str
    file_path: str
    action: ChangeAction
    entity_data: Optional[dict] = None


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
    actions: list[ImportAction] = field(default_factory=list)
    canvas_state: Optional[dict] = None  # { nodes: [...], connections: [...] }


# ─── Auto-Sync Workflow Models ────────────────────────────────────────────────


@dataclass
class AutoSyncParams:
    """Parameters passed to the AutoSync Temporal workflow."""

    workspace_id: str  # UUID as string for Temporal serialization
    workspace_service_config_id: str


@dataclass
class AutoSyncResult:
    """Result returned by the AutoSync workflow."""

    success: bool
    commit_sha: Optional[str] = None
    files_changed: int = 0
    error_message: Optional[str] = None


@dataclass
class CommitParams:
    """Parameters for committing files to GitHub."""

    branch: str
    files: list[dict]  # [{relative_path, content, action}]
    message: str
    repo_owner: str
    repo_name: str
    token: str


@dataclass
class CommitResult:
    """Result of a Git commit operation."""

    sha: str
    files_changed: int


# ─── Promotion Models ─────────────────────────────────────────────────────────


@dataclass
class PromotionResult:
    """Result of a promotion (PR creation) operation."""

    pr_url: str
    pr_number: int
    head_branch: str
    base_branch: str
    approval_required: bool = False


# ─── Branch Models ────────────────────────────────────────────────────────────


@dataclass
class BranchInfo:
    """Information about a repository branch."""

    name: str
    last_commit_sha: str
    ahead: int = 0
    behind: int = 0
    environment_binding: Optional[str] = None


@dataclass
class CommitInfo:
    """Information about a single commit."""

    sha: str
    message: str
    author: str
    date: datetime
    files_changed: int = 0


# ─── Pipeline Git Integration Models ─────────────────────────────────────────


@dataclass
class CreateRepoResult:
    """Result of creating a new pipeline repository."""

    pipeline_id: UUID
    repo_url: str
    default_branch: str
    initial_commit_sha: str


@dataclass
class ImportFromRepoResult:
    """Result of importing a pipeline from an existing repository."""

    pipeline_id: UUID
    project_id: UUID
    repo_url: str
    branch: str
    import_result: ImportResult


@dataclass
class ImportFromZipResult:
    """Result of importing a pipeline from a zip file."""

    pipeline_id: UUID
    project_id: UUID
    repo_url: str
    branch: str
    initial_commit_sha: str
    import_result: ImportResult


@dataclass
class PullResult:
    """Result of pulling remote changes for a pipeline."""

    has_conflicts: bool
    import_result: Optional[ImportResult] = None
    conflicts: list = field(default_factory=list)  # list[ConflictSection]
    last_commit_sha: str = ""
    canvas_state: Optional[dict] = None  # {nodes: [...], connections: [...]}


@dataclass
class ConflictSection:
    """A single conflicting section during a pull operation."""

    id: str
    file_path: str
    section_name: str
    ours: str
    theirs: str


@dataclass
class ConflictResolution:
    """User's resolution choice for a single conflict."""

    conflict_id: str
    resolution: Literal["ours", "theirs", "manual"]
    manual_content: Optional[str] = None


@dataclass
class DiffResult:
    """Result of comparing two git refs."""

    files: list  # list[DiffFile]
    base_ref: str
    head_ref: str


@dataclass
class DiffFile:
    """A single file in a diff result."""

    path: str
    status: str  # "added", "modified", "deleted"
    additions: int
    deletions: int
    patch: str
