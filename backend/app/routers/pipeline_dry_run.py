"""
Pipeline Dry-Run Router — starts dry-run via the same Temporal workflow as real execution.

Endpoints:
- POST /pipelines/{id}/dry-run        — full pipeline dry-run
- POST /pipelines/{id}/dry-run/node   — single node dry-run

For "compile" mode: returns results inline (no workflow, no runner).
For "validate"/"sample" modes: creates a TransferRun, starts a Temporal workflow,
and returns a run_id — frontend uses the same runner UI and SSE streaming.
"""

from __future__ import annotations

import logging
from typing import Any, Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context

logger = logging.getLogger(__name__)

router = APIRouter(dependencies=[Depends(get_current_user)])


# ── Request Schemas ───────────────────────────────────────────────────────────


class DryRunRequest(BaseModel):
    """Request body for pipeline dry-run."""

    mode: Literal["compile", "validate", "sample"] = Field(
        default="sample",
        description="compile = SQL only, validate = EXPLAIN, sample = execute with LIMIT",
    )
    row_limit: int = Field(default=10, ge=1, le=1000)


class DryRunNodeRequest(BaseModel):
    """Request body for single-node dry-run."""

    node_id: str = Field(..., description="ID of the node to dry-run")
    mode: Literal["compile", "validate", "sample"] = Field(default="sample")
    row_limit: int = Field(default=10, ge=1, le=1000)


# ── Endpoints ─────────────────────────────────────────────────────────────────


@router.post("/{id}/dry-run", response_model=None)
async def dry_run_pipeline(
    id: str,
    body: DryRunRequest = DryRunRequest(),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """
    Start a pipeline dry-run.

    - compile: Returns generated code inline (no runtime, no workflow).
    - validate/sample: Creates a TransferRun (mode=dry_run), starts a Temporal
      workflow, returns run_id. Use the same /runs/{run_id}/logs/stream SSE
      endpoint to follow progress.
    """
    from app.services.pipelines.dry_run import DryRunService

    pipeline_id = UUID(id)
    service = DryRunService(db=db, workspace_id=ctx.workspace_id, actor_id=ctx.user.user_id)

    result = await service.start(
        pipeline_id=pipeline_id,
        mode=body.mode,
        row_limit=body.row_limit,
    )

    return success_response(data=result)


@router.post("/{id}/dry-run/node", response_model=None)
async def dry_run_node(
    id: str,
    body: DryRunNodeRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """
    Start a single-node dry-run.

    - compile: Returns generated code inline.
    - validate/sample: Executes the node and returns results.
    """
    from app.services.pipelines.dry_run import DryRunService

    pipeline_id = UUID(id)
    service = DryRunService(db=db, workspace_id=ctx.workspace_id, actor_id=ctx.user.user_id)

    result = await service.start_node(
        pipeline_id=pipeline_id,
        node_id=body.node_id,
        mode=body.mode,
        row_limit=body.row_limit,
    )

    return success_response(data=result)
