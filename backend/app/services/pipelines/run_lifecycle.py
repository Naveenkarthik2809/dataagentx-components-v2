"""
RunLifecycle — DB lifecycle management for pipeline execution runs.

Extracted from TemporalPipelineService.start_pipeline_execution so that
stale-run cleanup, concurrency checking, TransferRun creation, and
post-dispatch finalisation live in one place.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable
from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.data import TransferRun
from app.services.pipelines.concurrency import ConcurrencyController

logger = logging.getLogger(__name__)


class RunLifecycle:
    """Manages TransferRun creation, stale-run cleanup, and post-dispatch update."""

    async def prepare(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        get_workflow_status: Callable[[str], Awaitable[dict[str, Any]]],
        mode: str = "run",
        force: bool = False,
        initial_metrics: dict[str, Any] | None = None,
    ) -> TransferRun:
        """
        1. Find any stale "running" TransferRun whose Temporal workflow is dead → mark failed.
        2. ConcurrencyController: reject if another run is already active.
        3. Create a new TransferRun (status="running") and flush.
        4. Return the new TransferRun.
        """
        stale_run = (
            db.query(TransferRun)
            .filter(
                TransferRun.runner_type == "pipeline",
                TransferRun.runner_id == pipeline_id,
                TransferRun.workspace_id == workspace_id,
                TransferRun.status == "running",
                TransferRun.deleted_at.is_(None),
            )
            .first()
        )
        if stale_run:
            wf_id = (stale_run.metrics or {}).get("workflow_id")
            if wf_id:
                try:
                    status_info = await get_workflow_status(wf_id)
                    if not status_info.get("is_running", True):
                        stale_run.status = "failed"
                        stale_run.error = (
                            f"Workflow terminated externally "
                            f"({status_info.get('status', 'UNKNOWN')})"
                        )
                        stale_run.completed_at = datetime.now(timezone.utc)
                        db.flush()
                        logger.info(
                            "Cleaned up stale TransferRun %s (workflow %s is %s)",
                            stale_run.id, wf_id, status_info.get("status"),
                        )
                        # Clear execution_status since stale run is now dead
                        from app.services.pipelines.execution_status import set_execution_idle
                        set_execution_idle(db, pipeline_id=pipeline_id, workspace_id=workspace_id)
                except Exception as e:
                    logger.warning("Failed to verify workflow %s status: %s", wf_id, e)

        ConcurrencyController().check_can_execute(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            force=force,
        )

        transfer_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="pipeline",
            runner_id=pipeline_id,
            status="running",
            mode=mode,
            triggered_by="manual",
            started_at=datetime.now(timezone.utc),
            metrics=initial_metrics or {},
            tasks=[],
        )
        db.add(transfer_run)
        db.flush()

        # Update PipelineProject.execution_status → running
        from app.services.pipelines.execution_status import set_execution_running
        set_execution_running(
            db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            run_id=transfer_run.id,
            mode=mode,
            triggered_by="manual",
        )

        return transfer_run

    def finalize(
        self,
        db: Session,
        transfer_run: TransferRun,
        workflow_id: str,
        source_node_count: int,
        sql_node_count: int,
    ) -> None:
        """Update TransferRun.metrics with workflow info and flush."""
        transfer_run.metrics = {
            "workflow_id": workflow_id,
            "execution_mode": "temporal",
            "source_nodes": source_node_count,
            "sql_nodes": sql_node_count,
        }
        flag_modified(transfer_run, "metrics")
        db.flush()
