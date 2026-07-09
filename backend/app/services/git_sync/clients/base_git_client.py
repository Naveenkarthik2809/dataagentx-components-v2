"""
BaseGitClient — abstract base class that all Git provider clients must inherit.

Both GitHubClient and GitLabClient inherit from this class, allowing the rest of
the git-sync system to be provider-agnostic.

Conflict detection is delegated to the git provider — each client implements
`detect_conflicts()` using the provider's compare/diff API.
"""

from abc import ABC, abstractmethod

from app.services.git_sync.models import BranchInfo, CommitInfo, PromotionResult


class BaseGitClient(ABC):
    """Abstract base class for Git provider clients.

    All provider clients (GitHub, GitLab, etc.) must implement these methods.
    """

    # ─── Authentication ───────────────────────────────────────────────────

    @abstractmethod
    async def validate_write_access(self) -> bool:
        """Check if the authenticated user has push/write access."""
        ...

    # ─── File Operations ──────────────────────────────────────────────────

    @abstractmethod
    async def get_file_tree(self, branch: str, path_prefix: str = "") -> list[dict]:
        """Retrieve the file tree for a branch/path.

        Returns list of {path, type, sha, size} dicts.
        """
        ...

    @abstractmethod
    async def get_file_content(self, branch: str, path: str) -> str:
        """Read a single file's content from the repository."""
        ...

    @abstractmethod
    async def create_commit(self, branch: str, files: list, message: str) -> str:
        """Create a single commit with multiple file changes.

        Returns the commit SHA.
        """
        ...

    @abstractmethod
    async def create_initial_commit(self, branch: str, files: list, message: str) -> str:
        """Create the first commit on an empty repository (no existing branch).

        Creates blobs, tree, commit (no parents), and the branch ref.
        Returns the commit SHA.
        """
        ...

    # ─── Pull/Merge Requests ──────────────────────────────────────────────

    @abstractmethod
    async def create_pull_request(
        self, head: str, base: str, title: str, body: str
    ) -> PromotionResult:
        """Create a pull/merge request."""
        ...

    # ─── Branch Operations ────────────────────────────────────────────────

    @abstractmethod
    async def list_branches(self) -> list[BranchInfo]:
        """List repository branches (max 100)."""
        ...

    @abstractmethod
    async def get_commit_history(
        self, branch: str, page: int = 1, per_page: int = 50
    ) -> list[CommitInfo]:
        """Get commit history for a branch (paginated)."""
        ...

    @abstractmethod
    async def compare_branches(self, base: str, head: str) -> dict[str, int]:
        """Compare two branches. Returns {ahead_by, behind_by}."""
        ...

    # ─── Conflict Detection (delegated to git provider) ──────────────────

    @abstractmethod
    async def detect_conflicts(
        self, branch: str, base_branch: str, path_prefix: str = ""
    ) -> list[dict]:
        """Detect file-level conflicts between two branches using the provider's API.

        Each provider implements this differently:
        - GitHub: uses the merge/compare API to find conflicting files
        - GitLab: uses the merge request diff API

        Returns a list of conflicting file paths with metadata:
        [
            {
                "path": "pipelines/etl-daily/metadata.yaml",
                "conflict_type": "both_modified",  # or "deleted_on_one_side"
                "base_sha": "abc123",
                "head_sha": "def456",
            },
            ...
        ]

        Empty list means no conflicts (fast-forward merge possible).
        """
        ...

    @abstractmethod
    async def get_merge_conflicts(
        self, head: str, base: str
    ) -> list[dict]:
        """Check if merging head into base would produce conflicts.

        Returns list of files with merge conflicts. Empty = clean merge possible.
        Each dict: {"path": str, "message": str}
        """
        ...

    # ─── Repository Management ────────────────────────────────────────────

    @abstractmethod
    async def create_repository(
        self, name: str, description: str = "", private: bool = True
    ) -> dict:
        """Create a new repository on the Git provider.

        Returns {"url": str, "default_branch": str, "full_name": str}.
        """
        ...

    @abstractmethod
    async def check_repo_exists(self, name: str) -> bool:
        """Check if a repository with the given name exists under the configured owner.

        Returns True if the repository exists, False otherwise.
        """
        ...

    @abstractmethod
    async def list_repositories(self) -> list[dict]:
        """List repositories for the authenticated user/org.

        Returns list of dicts with keys:
        {name, full_name, default_branch, private, description}.
        """
        ...

    # ─── Branch Creation ──────────────────────────────────────────────────

    @abstractmethod
    async def create_branch(self, source_branch: str, new_branch: str) -> dict:
        """Create a new branch from the source branch on the remote.

        Returns {"name": str, "sha": str}.
        """
        ...

    # ─── Diff ─────────────────────────────────────────────────────────────

    @abstractmethod
    async def get_diff(self, base: str, head: str) -> dict:
        """Get diff between two refs (branches or commits).

        Returns {"files": [{"path": str, "status": str, "additions": int,
        "deletions": int, "patch": str}]}.
        """
        ...

    # ─── Pull Request URL ─────────────────────────────────────────────────

    @abstractmethod
    async def get_pull_request_url(
        self, source_branch: str, target_branch: str
    ) -> dict:
        """Get the URL to create or view a pull request for the given branch.

        Checks if an open PR/MR already exists for the source branch.
        If yes, returns the view URL. If no, returns the create URL.

        Returns:
            {
                "has_pr": bool,
                "url": str,
                "action": "view" | "create",
            }
        """
        ...
