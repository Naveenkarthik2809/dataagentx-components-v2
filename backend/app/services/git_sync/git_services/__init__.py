"""
Git Services — focused sub-services for pipeline-scoped Git operations.

Structure:
    git_services/
    ├── _base.py               → GitServiceBase (shared utilities)
    ├── service.py             → GitSyncService (workspace-level orchestrator)
    ├── commit_service.py      → CommitService (push, status, discard)
    ├── branch_service.py      → BranchService (switch, create, list, history, diff)
    ├── conflict_service.py    → ConflictService (pull + conflict resolution)
    └── import_export_service.py → ImportExportService (create repo, import from repo/zip)
"""

from app.services.git_sync.git_services._base import GitServiceBase, GitSyncServiceError
from app.services.git_sync.git_services.service import GitSyncService
from app.services.git_sync.git_services.commit_service import CommitService
from app.services.git_sync.git_services.branch_service import BranchService
from app.services.git_sync.git_services.conflict_service import ConflictService
from app.services.git_sync.git_services.import_export_service import ImportExportService

__all__ = [
    "GitServiceBase",
    "GitSyncServiceError",
    "GitSyncService",
    "CommitService",
    "BranchService",
    "ConflictService",
    "ImportExportService",
]
