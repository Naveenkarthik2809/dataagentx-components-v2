"""
AutoSyncWorkflow — Temporal workflow for debounced auto-sync commits.

Flow:
1. Wait for debounce window (5s)
2. Collect all entity changes from Redis
3. Serialize changed entities
4. Commit to GitHub
5. Update lock file and sync status
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from temporalio import workflow
from temporalio.common import RetryPolicy


@workflow.defn(name="AutoSyncWorkflow")
class AutoSyncWorkflow:
    """Temporal workflow for debounced auto-sync commits."""

    def __init__(self) -> None:
        self._cancelled = False

    @workflow.signal
    def cancel_sync(self) -> None:
        """Signal to cancel the sync operation."""
        self._cancelled = True

    @workflow.run
    async def run(self, params: dict[str, Any]) -> dict[str, Any]:
        """Execute the auto-sync workflow.

        params:
            workspace_id: str (UUID)
            workspace_service_config_id: str (UUID)
        """
        workspace_id = params["workspace_id"]
        config_id = params["workspace_service_config_id"]

        # 1. Wait for debounce window (5 seconds)
        await workflow.sleep(timedelta(seconds=5))

        if self._cancelled:
            return {"success": False, "error_message": "Cancelled"}

        # 2. Collect pending changes from Redis
        changes = await workflow.execute_activity(
            "collect_pending_changes",
            args=[workspace_id],
            start_to_close_timeout=timedelta(seconds=30),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                backoff_coefficient=2.0,
            ),
        )

        if not changes:
            return {"success": True, "commit_sha": None, "files_changed": 0}

        if self._cancelled:
            return {"success": False, "error_message": "Cancelled"}

        # 3. Serialize entities and commit
        try:
            result = await workflow.execute_activity(
                "execute_auto_sync_commit",
                args=[workspace_id, config_id, changes],
                start_to_close_timeout=timedelta(seconds=120),
                retry_policy=RetryPolicy(
                    maximum_attempts=4,
                    initial_interval=timedelta(seconds=1),
                    backoff_coefficient=2.0,
                    maximum_interval=timedelta(seconds=8),
                ),
            )
        except Exception as e:
            # Update sync status to error
            await workflow.execute_activity(
                "update_git_sync_status",
                args=[config_id, "error", str(e)],
                start_to_close_timeout=timedelta(seconds=10),
                retry_policy=RetryPolicy(maximum_attempts=2),
            )
            return {
                "success": False,
                "error_message": str(e),
            }

        # 4. Update status to idle
        await workflow.execute_activity(
            "update_git_sync_status",
            args=[config_id, "idle", None],
            start_to_close_timeout=timedelta(seconds=10),
            retry_policy=RetryPolicy(maximum_attempts=2),
        )

        return {
            "success": True,
            "commit_sha": result.get("commit_sha"),
            "files_changed": result.get("files_changed", 0),
        }
