"""
Git Sync service package — bidirectional synchronization between
DataAgentX workspaces and GitHub/GitLab repositories.

Structure:
    git_sync/
    ├── git_services/  — Focused sub-services (commit, branch, conflict, import/export)
    ├── clients/       — Git provider API clients (GitHub, GitLab)
    ├── serializers/   — Entity → file serialization
    ├── deserializers/ — File → entity deserialization
    ├── utils/         — Lock file, commit messages
    ├── config.py      — Pydantic config model
    └── models.py      — Shared dataclasses

Public API:
    from app.services.git_sync import GitSyncService, GitSyncServiceError
    from app.services.git_sync.git_services import CommitService, BranchService, ConflictService, ImportExportService
"""

from app.services.git_sync.git_services.service import GitSyncService
from app.services.git_sync.git_services._base import GitSyncServiceError
from app.services.git_sync.config import GitSyncConfigData

__all__ = ["GitSyncService", "GitSyncServiceError", "GitSyncConfigData"]
