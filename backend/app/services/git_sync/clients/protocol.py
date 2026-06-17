"""
GitClient protocol — defines the interface that all Git provider clients must implement.

Both GitHubClient and GitLabClient implement this protocol, allowing the rest of
the git-sync system to be provider-agnostic.
"""

from typing import Protocol, runtime_checkable

from app.services.git_sync.models import BranchInfo, CommitInfo, PromotionResult


@runtime_checkable
class FileChange(Protocol):
    path: str
    content: str
    action: str  # "upsert" or "delete"


@runtime_checkable
class GitClient(Protocol):
    """Protocol defining the interface for Git provider clients."""

    async def validate_write_access(self) -> bool:
        """Check if the authenticated user has push/write access."""
        ...

    async def get_file_tree(self, branch: str, path_prefix: str = "") -> list[dict]:
        """Retrieve the file tree for a branch/path.

        Returns list of {path, type, sha, size} dicts.
        """
        ...

    async def get_file_content(self, branch: str, path: str) -> str:
        """Read a single file's content from the repository."""
        ...

    async def create_commit(self, branch: str, files: list, message: str) -> str:
        """Create a single commit with multiple file changes.

        Returns the commit SHA.
        """
        ...

    async def create_pull_request(
        self, head: str, base: str, title: str, body: str
    ) -> PromotionResult:
        """Create a pull/merge request."""
        ...

    async def list_branches(self) -> list[BranchInfo]:
        """List repository branches (max 100)."""
        ...

    async def get_commit_history(
        self, branch: str, page: int = 1, per_page: int = 50
    ) -> list[CommitInfo]:
        """Get commit history for a branch (paginated)."""
        ...

    async def compare_branches(self, base: str, head: str) -> dict[str, int]:
        """Compare two branches. Returns {ahead_by, behind_by}."""
        ...
