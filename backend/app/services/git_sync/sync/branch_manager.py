"""
BranchManager — manages branch listing, comparison, and commit history.
"""

from typing import Optional

from app.services.git_sync.clients.github_client import GitHubClient
from app.services.git_sync.models import BranchInfo, CommitInfo


class BranchManager:
    """Manages branch operations for git-sync."""

    def __init__(self, github_client: GitHubClient):
        self.github_client = github_client

    async def list_branches(
        self, environment_bindings: Optional[dict[str, str]] = None
    ) -> list[BranchInfo]:
        """List all branches with environment binding and ahead/behind counts.

        Args:
            environment_bindings: Optional mapping of branch_name -> environment (DEV/STAGING/PROD)

        Returns max 100 branches.
        """
        branches = await self.github_client.list_branches()
        bindings = environment_bindings or {}

        # Enrich with ahead/behind and environment bindings
        # Find main branch for comparison
        main_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                main_branch = b.name
                break

        enriched = []
        for branch in branches[:100]:
            branch.environment_binding = bindings.get(branch.name)
            if branch.name != main_branch:
                comparison = await self.github_client.compare_branches(
                    main_branch, branch.name
                )
                branch.ahead = comparison.get("ahead_by", 0)
                branch.behind = comparison.get("behind_by", 0)
            enriched.append(branch)

        return enriched

    async def get_commit_history(
        self, branch: str, page: int = 1, per_page: int = 50
    ) -> list[CommitInfo]:
        """Get paginated commit history for a branch.

        Returns max 50 commits per page.
        """
        per_page = min(per_page, 50)
        return await self.github_client.get_commit_history(branch, page, per_page)
