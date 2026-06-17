"""
PromotionService — creates GitHub pull requests for environment promotion.
"""

from typing import Optional

from app.services.git_sync.clients.github_client import GitHubClient, GitHubAPIError
from app.services.git_sync.models import EntityChange, PromotionResult


class PromotionError(Exception):
    """Raised when a promotion operation fails."""
    pass


class PromotionService:
    """Creates pull requests for environment promotion."""

    def __init__(self, github_client: GitHubClient, commit_prefix: str = "[dataagentx]"):
        self.github_client = github_client
        self.commit_prefix = commit_prefix

    async def promote(
        self,
        head_branch: str,
        target_branch: str,
        changes: Optional[list[EntityChange]] = None,
    ) -> PromotionResult:
        """Create a PR from workspace branch to target branch.

        Args:
            head_branch: Source branch (workspace's current branch)
            target_branch: Destination branch (e.g. staging, main)
            changes: Optional list of entity changes for PR body checklist

        Returns:
            PromotionResult with PR URL and metadata.

        Raises:
            PromotionError if no diff exists or API fails.
        """
        # Check if there are differences
        comparison = await self.github_client.compare_branches(
            target_branch, head_branch
        )
        if comparison.get("ahead_by", 0) == 0:
            raise PromotionError(
                "No changes available to promote — branches are identical"
            )

        # Build PR title and body
        title = f"{self.commit_prefix} Promote {head_branch} → {target_branch}"
        body = self._build_pr_body(changes)

        # Create the PR
        try:
            result = await self.github_client.create_pull_request(
                head=head_branch,
                base=target_branch,
                title=title,
                body=body,
            )
            return result
        except GitHubAPIError as e:
            if e.status_code == 422 and "no changes" in str(e).lower():
                raise PromotionError(
                    "No changes available to promote — branches are identical"
                )
            raise PromotionError(f"Failed to create pull request: {e}")

    def _build_pr_body(self, changes: Optional[list[EntityChange]] = None) -> str:
        """Generate markdown checklist for PR body."""
        lines = ["## Changes\n"]

        if not changes:
            lines.append("_No detailed change list available._\n")
            return "\n".join(lines)

        for change in changes:
            action = change.action.value.capitalize()
            entity_type = change.entity_type.replace("_", " ").title()
            lines.append(
                f"- [x] {action} {entity_type}: {change.entity_name}"
            )

        lines.append("")
        lines.append(f"**Total: {len(changes)} changes**")

        return "\n".join(lines)
