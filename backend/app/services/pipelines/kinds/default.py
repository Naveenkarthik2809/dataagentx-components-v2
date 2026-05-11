"""
Default pipeline service implementation.

Moved from the original flat services/pipelines.py.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.data import TransferRun
from app.models.pipelines import Pipeline
from ..base import PipelineServiceBase
from ..factory import register_pipeline_service


@register_pipeline_service("default")
class DefaultPipelineService(PipelineServiceBase):
    """
    Implementation of pipeline-specific operations.

    Note: Actual pipeline execution logic will be implemented later.
    These create the appropriate records and return them.
    """

    def publish(
        self,
        db: Session,
        pipeline_id: uuid.UUID,
        workspace_id: uuid.UUID,
        actor_id: uuid.UUID,
    ) -> Pipeline:
        """
        Publish a pipeline by updating the latest draft status to 'published'.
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
        if pipeline is None:
            raise HTTPException(status_code=404, detail="Resource not found")

        # Update the latest draft status to 'published'
        drafts = pipeline.drafts or []
        if drafts:
            drafts[-1]["status"] = "published"
            pipeline.drafts = drafts

        pipeline.status = "active"
        pipeline.updated_by = actor_id
        pipeline.updated_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(pipeline)

        return pipeline

    def execute(
        self,
        db: Session,
        pipeline_id: uuid.UUID,
        workspace_id: uuid.UUID,
        triggered_by: str,
        actor_id: uuid.UUID,
    ) -> TransferRun:
        """
        Execute a pipeline by creating a TransferRun with runner_type='pipeline'.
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
        if pipeline is None:
            raise HTTPException(status_code=404, detail="Resource not found")

        transfer_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="pipeline",
            runner_id=pipeline_id,
            status="running",
            mode="run",
            phase="initialization",
            triggered_by=triggered_by,
            started_at=datetime.now(timezone.utc),
            metrics={},
            tasks=[],
            created_by=actor_id,
        )
        db.add(transfer_run)
        db.commit()
        db.refresh(transfer_run)

        return transfer_run
