"""
Git Sync service package — bidirectional synchronization between
DataAgentX workspaces and GitHub/GitLab repositories.

Structure:
    git_sync/
    ├── clients/       — Git provider API clients (GitHub, GitLab)
    ├── serializers/   — Entity → file serialization
    ├── deserializers/ — File → entity deserialization
    ├── sync/          — Export, import, promotion, branch management
    ├── conflict/      — Conflict detection and resolution
    ├── utils/         — Lock file, debounce, commit messages, audit
    ├── config.py      — Pydantic config model
    ├── models.py      — Shared dataclasses
    └── service.py     — Top-level orchestrator

Public API:
    from app.services.git_sync import GitSyncService, GitSyncConfigData
"""

from app.services.git_sync.service import GitSyncService, GitSyncServiceError
from app.services.git_sync.config import GitSyncConfigData

__all__ = ["GitSyncService", "GitSyncServiceError", "GitSyncConfigData"]
