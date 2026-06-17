"""
Git Sync Audit Logger — logs all sync operations to git_sync_history table.
"""

from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.git_sync import GitSyncHistory


class GitSyncAuditLogger:
    """Logs all sync operations for audit trail."""

    def __init__(self, db: Session):
        self.db = db

    def log_operation(
        self,
        workspace_id: UUID,
        actor_id: Optional[UUID],
        action_type: str,
        branch: str,
        commit_sha: Optional[str] = None,
        entities_affected: Optional[list[str]] = None,
        result: str = "success",
        error_message: Optional[str] = None,
        started_at: Optional[datetime] = None,
    ) -> GitSyncHistory:
        """Log a sync operation to the audit table.

        Args:
            workspace_id: Workspace UUID
            actor_id: User who triggered the operation (None for auto-sync)
            action_type: One of 'export', 'import', 'auto_sync', 'promote', 'pull'
            branch: Target branch
            commit_sha: Resulting commit SHA (if successful)
            entities_affected: List of entity ID strings
            result: One of 'success', 'partial_failure', 'failure'
            error_message: Error description (if failed)
            started_at: When the operation started

        Returns:
            The created GitSyncHistory record.
        """
        entry = GitSyncHistory(
            workspace_id=workspace_id,
            actor_id=actor_id,
            action_type=action_type,
            branch=branch,
            commit_sha=commit_sha,
            entities_affected=entities_affected or [],
            result=result,
            error_message=error_message,
            started_at=started_at or datetime.now(timezone.utc),
            completed_at=datetime.now(timezone.utc),
        )
        self.db.add(entry)
        self.db.commit()
        self.db.refresh(entry)
        return entry

    def get_history(
        self,
        workspace_id: UUID,
        limit: int = 50,
        action_type: Optional[str] = None,
    ) -> list[GitSyncHistory]:
        """Get sync history for a workspace."""
        query = self.db.query(GitSyncHistory).filter(
            GitSyncHistory.workspace_id == workspace_id,
        )
        if action_type:
            query = query.filter(GitSyncHistory.action_type == action_type)
        return query.order_by(GitSyncHistory.started_at.desc()).limit(limit).all()
