"""
execution_status — Helper to update PipelineProject.execution_status JSONB.

This provides a persistent, pipeline-switch-safe way for the frontend to know
whether a pipeline project currently has an active run.

JSONB shape when running:
{
    "status": "running",
    "run_id": "<transfer_run uuid>",
    "pipeline_id": "<pipeline uuid>",
    "pipeline_name": "<pipeline name>",
    "mode": "run" | "dry_run",
    "started_at": "ISO8601",
    "triggered_by": "manual" | "schedule" | "api" | "pipeline",
    "run_log_id": "<transfer_run uuid (same as run_id, kept for clarity)>",
    "sse_stream_id": "<pipeline_id>/<run_id> — the path the frontend uses for SSE>"
}

JSONB shape when idle:
{
    "status": "idle"
}
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.pipeline_projects import PipelineProject
from app.models.pipelines import Pipeline

logger = logging.getLogger(__name__)


def set_execution_running(
    db: Session,
    *,
    pipeline_id: UUID,
    workspace_id: UUID,
    run_id: UUID,
    mode: str = "run",
    triggered_by: str = "manual",
    pipeline_name: Optional[str] = None,
) -> None:
    """Mark the pipeline's parent project as having an active execution."""
    # Resolve pipeline to get project_id and name
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )
    if not pipeline or not pipeline.pipeline_project_id:
        logger.debug(
            "set_execution_running: pipeline %s has no project — skipping", pipeline_id
        )
        return

    project = (
        db.query(PipelineProject)
        .filter(
            PipelineProject.id == pipeline.pipeline_project_id,
            PipelineProject.deleted_at.is_(None),
        )
        .first()
    )
    if not project:
        return

    name = pipeline_name or pipeline.name or ""

    project.execution_status = {
        "status": "running",
        "run_id": str(run_id),
        "pipeline_id": str(pipeline_id),
        "pipeline_name": name,
        "mode": mode,
        "started_at": datetime.now(timezone.utc).isoformat(),
        "triggered_by": triggered_by,
        "run_log_id": str(run_id),
        "sse_stream_id": f"{pipeline_id}/{run_id}",
    }
    flag_modified(project, "execution_status")
    db.flush()
    logger.info(
        "execution_status → running: project=%s pipeline=%s run=%s",
        project.id, pipeline_id, run_id,
    )


def set_execution_idle(
    db: Session,
    *,
    pipeline_id: UUID,
    workspace_id: UUID,
    terminal_status: str = "idle",
) -> None:
    """Update execution_status when a run reaches a terminal state.

    Args:
        terminal_status: The final status — "completed", "failed", "cancelled", or "idle".
    """
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )
    if not pipeline or not pipeline.pipeline_project_id:
        return

    project = (
        db.query(PipelineProject)
        .filter(
            PipelineProject.id == pipeline.pipeline_project_id,
            PipelineProject.deleted_at.is_(None),
        )
        .first()
    )
    if not project:
        return

    # Preserve run metadata for the dashboard to show last run info
    existing = project.execution_status or {}
    project.execution_status = {
        "status": terminal_status,
        "pipeline_id": existing.get("pipeline_id", str(pipeline_id)),
        "pipeline_name": existing.get("pipeline_name", pipeline.name or ""),
        "run_id": existing.get("run_id", ""),
        "completed_at": datetime.now(timezone.utc).isoformat(),
    }
    flag_modified(project, "execution_status")
    db.flush()
    logger.info(
        "execution_status → %s: project=%s pipeline=%s",
        terminal_status, project.id, pipeline_id,
    )
