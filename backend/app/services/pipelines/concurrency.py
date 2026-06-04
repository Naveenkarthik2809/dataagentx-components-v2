"""
ConcurrencyController — prevents resource conflicts from concurrent executions.

Checks per-pipeline active runs, enforces workspace-level execution limits,
and detects/cleans up zombie runs that have exceeded the stale threshold.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.data import TransferRun


class ConcurrencyController:
    """Prevents resource conflicts from concurrent executions."""

    def __init__(
        self,
        max_concurrent_per_workspace: int = 5,
        stale_threshold_ms: int = 7_200_000,  # 2 hours — matches workflow execution_timeout
    ):
        self.max_concurrent_per_workspace = max_concurrent_per_workspace
        self.stale_threshold_ms = stale_threshold_ms

    def check_can_execute(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        force: bool = False,
    ) -> None:
        """
        Check whether a new execution is allowed for the given pipeline.

        Raises:
            HTTPException(409): If the pipeline already has an active running
                TransferRun (unless force=True).
            HTTPException(429): If the workspace has reached the maximum number
                of concurrent executions.

        Side effects:
            - Zombie runs (running longer than stale_threshold_ms) are updated
              to status='failed' with an appropriate error message.
        """
        now = datetime.now(timezone.utc)
        stale_cutoff = now - timedelta(milliseconds=self.stale_threshold_ms)

        # --- Step 1: Detect and clean up zombie runs for this pipeline ---
        # A zombie run is one with status='running' and started_at older than
        # the stale threshold.
        zombie_runs = (
            db.query(TransferRun)
            .filter(
                TransferRun.runner_type == "pipeline",
                TransferRun.runner_id == pipeline_id,
                TransferRun.workspace_id == workspace_id,
                TransferRun.status == "running",
                TransferRun.started_at < stale_cutoff,
                TransferRun.deleted_at.is_(None),
            )
            .all()
        )

        for zombie in zombie_runs:
            zombie.status = "failed"
            zombie.error = "Stale execution timeout: run exceeded the configured stale threshold and was marked as failed."
            zombie.completed_at = now

        if zombie_runs:
            # Clear execution_status for any zombie runs
            from app.services.pipelines.execution_status import set_execution_idle
            set_execution_idle(db, pipeline_id=pipeline_id, workspace_id=workspace_id)
            db.flush()

        # --- Step 2: Check per-pipeline concurrency ---
        # Query for active (non-zombie) runs of the same pipeline
        active_pipeline_run = (
            db.query(TransferRun)
            .filter(
                TransferRun.runner_type == "pipeline",
                TransferRun.runner_id == pipeline_id,
                TransferRun.workspace_id == workspace_id,
                TransferRun.status == "running",
                TransferRun.started_at >= stale_cutoff,
                TransferRun.deleted_at.is_(None),
            )
            .first()
        )

        if active_pipeline_run is not None and not force:
            raise HTTPException(
                status_code=409,
                detail=f"Pipeline already has an active execution. Active run ID: {active_pipeline_run.id}",
            )

        # --- Step 3: Check workspace-wide execution limit ---
        workspace_running_count = (
            db.query(TransferRun)
            .filter(
                TransferRun.runner_type == "pipeline",
                TransferRun.workspace_id == workspace_id,
                TransferRun.status == "running",
                TransferRun.started_at >= stale_cutoff,
                TransferRun.deleted_at.is_(None),
            )
            .count()
        )

        if workspace_running_count >= self.max_concurrent_per_workspace:
            raise HTTPException(
                status_code=429,
                detail=(
                    f"Workspace execution limit reached. "
                    f"Currently running: {workspace_running_count}, "
                    f"maximum allowed: {self.max_concurrent_per_workspace}."
                ),
            )
