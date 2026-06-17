"""
ConflictResolver — applies resolution strategies to detected conflicts.

Strategies:
- platform_wins: Keep platform version, overwrite git on next sync
- git_wins: Import git version, overwrite platform entity
- manual: User submits merged content, validated against schema
- skip: Leave unresolved, re-present on next sync
"""

import difflib
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from app.services.git_sync.models import ConflictInfo


class ConflictResolutionError(Exception):
    """Raised when conflict resolution fails."""

    pass


class ConflictResolver:
    """Resolves conflicts using the specified strategy."""

    def resolve_platform_wins(
        self, conflict: ConflictInfo
    ) -> dict[str, Any]:
        """Platform wins — mark as resolved, git will be overwritten on next sync.

        Returns resolution metadata.
        """
        return {
            "entity_id": str(conflict.entity_id),
            "strategy": "platform_wins",
            "resolved_at": datetime.now(timezone.utc).isoformat(),
            "action": "platform_version_retained",
        }

    def resolve_git_wins(
        self, conflict: ConflictInfo, git_entity_data: dict
    ) -> dict[str, Any]:
        """Git wins — return the git version to be applied to the platform.

        Returns resolution metadata + entity data to apply.
        """
        return {
            "entity_id": str(conflict.entity_id),
            "strategy": "git_wins",
            "resolved_at": datetime.now(timezone.utc).isoformat(),
            "action": "git_version_applied",
            "entity_data": git_entity_data,
        }

    def resolve_manual(
        self,
        conflict: ConflictInfo,
        merged_content: dict,
        validator: Optional[Any] = None,
    ) -> dict[str, Any]:
        """Manual merge — validate and apply user-submitted content.

        Args:
            conflict: The conflict being resolved
            merged_content: User-submitted merged data
            validator: Optional Pydantic model class for schema validation

        Returns resolution metadata + validated entity data.
        Raises ConflictResolutionError if validation fails.
        """
        if validator:
            try:
                validator.model_validate(merged_content)
            except Exception as e:
                raise ConflictResolutionError(
                    f"Manual merge validation failed: {e}"
                )

        return {
            "entity_id": str(conflict.entity_id),
            "strategy": "manual",
            "resolved_at": datetime.now(timezone.utc).isoformat(),
            "action": "manual_merge_applied",
            "entity_data": merged_content,
        }

    def resolve_skip(self, conflict: ConflictInfo) -> dict[str, Any]:
        """Skip — leave unresolved for now.

        Returns metadata indicating the conflict was skipped.
        """
        return {
            "entity_id": str(conflict.entity_id),
            "strategy": "skip",
            "action": "conflict_skipped",
        }

    def generate_diff(
        self, platform_content: str, git_content: str
    ) -> str:
        """Generate a unified diff between platform and git versions."""
        platform_lines = platform_content.splitlines(keepends=True)
        git_lines = git_content.splitlines(keepends=True)

        diff = difflib.unified_diff(
            platform_lines,
            git_lines,
            fromfile="platform",
            tofile="git",
            lineterm="",
        )
        return "".join(diff)
