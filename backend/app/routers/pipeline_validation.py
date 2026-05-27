"""
Pipeline Validation Router — pre-run static validation endpoints.

Provides two endpoints:
- POST /pipelines/{id}/validate — validate entire pipeline (all nodes + graph)
- POST /pipelines/{id}/validate/node — validate a single node

These are called BEFORE execution to catch configuration errors early.
The frontend can call these on save, before run, or on-demand.
"""
from __future__ import annotations

import logging
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime

logger = logging.getLogger(__name__)

router = APIRouter(dependencies=[Depends(get_current_user)])


# ── Request/Response Schemas ──────────────────────────────────────────────────

class ValidateNodeRequest(BaseModel):
    """Request body for single-node validation."""
    node_id: str = Field(..., description="ID of the node to validate")


class ValidationResultItem(BaseModel):
    """A single validation result."""
    passed: bool
    rule_id: str
    severity: str  # "error" | "warning" | "info"
    message: str
    node_id: Optional[str] = None
    node_name: Optional[str] = None
    node_type: Optional[str] = None
    details: dict = Field(default_factory=dict)


class ValidationResponse(BaseModel):
    """Response for validation endpoints."""
    valid: bool  # True if no errors (warnings allowed)
    error_count: int = 0
    warning_count: int = 0
    info_count: int = 0
    nodes_validated: int = 0
    results: list[ValidationResultItem] = Field(default_factory=list)


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/{id}/validate", response_model=None)
async def validate_pipeline_endpoint(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """
    Validate an entire pipeline — all nodes + graph structure.

    Runs all registered static validators:
    - Config completeness (required fields)
    - SQL syntax (balanced parens, unclosed strings, unresolved placeholders)
    - Graph structure (cycles, disconnected nodes, missing output)
    - Connection validity (connection_id exists in DB)

    Returns a ValidationResponse with all issues found.
    Does NOT execute any code — purely static analysis.
    """
    from app.pipeline.validators import validate_pipeline

    pipeline_id = UUID(id)

    # Load pipeline
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == ctx.workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    # Get latest draft
    draft = pipeline.drafts[-1] if pipeline.drafts else {}
    nodes = draft.get("nodes", [])
    connections = draft.get("connections", [])

    if not nodes:
        raise HTTPException(status_code=422, detail="Pipeline has no nodes")

    # Load components
    components_raw = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.pipeline_id == pipeline_id,
            PipelineComponent.workspace_id == ctx.workspace_id,
            PipelineComponent.deleted_at.is_(None),
        )
        .all()
    )
    components = {c.node_id: c for c in components_raw}

    # Resolve runtime type
    runtime_type, runtime_config = _resolve_runtime(db, pipeline, ctx.workspace_id)

    # Run validation
    report = validate_pipeline(
        nodes=nodes,
        connections=connections,
        components=components,
        runtime_type=runtime_type,
        runtime_config=runtime_config,
        db=db,
        workspace_id=ctx.workspace_id,
    )

    # Build response
    response = ValidationResponse(
        valid=report.valid,
        error_count=report.error_count,
        warning_count=report.warning_count,
        info_count=report.info_count,
        nodes_validated=report.nodes_validated,
        results=[
            ValidationResultItem(
                passed=r.passed,
                rule_id=r.rule_id,
                severity=r.severity,
                message=r.message,
                node_id=r.node_id,
                node_name=r.node_name,
                node_type=r.node_type,
                details=r.details,
            )
            for r in report.results
        ],
    )

    return success_response(data=response.model_dump())


@router.post("/{id}/validate/node", response_model=None)
async def validate_node_endpoint(
    id: str,
    body: ValidateNodeRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """
    Validate a single node within a pipeline.

    Runs all node-scope validators applicable to the node's type.
    Useful for real-time validation as the user configures a node.
    """
    from app.pipeline.validators import validate_node

    pipeline_id = UUID(id)

    # Load pipeline
    pipeline = (
        db.query(Pipeline)
        .filter(
            Pipeline.id == pipeline_id,
            Pipeline.workspace_id == ctx.workspace_id,
            Pipeline.deleted_at.is_(None),
        )
        .first()
    )
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    # Get latest draft
    draft = pipeline.drafts[-1] if pipeline.drafts else {}
    nodes = draft.get("nodes", [])
    connections = draft.get("connections", [])

    # Find the target node
    target_node = next((n for n in nodes if n.get("id") == body.node_id), None)
    if not target_node:
        raise HTTPException(status_code=404, detail=f"Node '{body.node_id}' not found in pipeline")

    # Load component for this node
    component = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.pipeline_id == pipeline_id,
            PipelineComponent.node_id == body.node_id,
            PipelineComponent.workspace_id == ctx.workspace_id,
            PipelineComponent.deleted_at.is_(None),
        )
        .first()
    )

    # Load all components for context
    components_raw = (
        db.query(PipelineComponent)
        .filter(
            PipelineComponent.pipeline_id == pipeline_id,
            PipelineComponent.workspace_id == ctx.workspace_id,
            PipelineComponent.deleted_at.is_(None),
        )
        .all()
    )
    components = {c.node_id: c for c in components_raw}

    # Resolve runtime
    runtime_type, runtime_config = _resolve_runtime(db, pipeline, ctx.workspace_id)

    # Run validation
    report = validate_node(
        node=target_node,
        component=component,
        pipeline_context={
            "nodes": nodes,
            "connections": connections,
            "components": components,
            "runtime_type": runtime_type,
            "runtime_config": runtime_config,
            "db": db,
            "workspace_id": ctx.workspace_id,
        },
    )

    response = ValidationResponse(
        valid=report.valid,
        error_count=report.error_count,
        warning_count=report.warning_count,
        info_count=report.info_count,
        nodes_validated=1,
        results=[
            ValidationResultItem(
                passed=r.passed,
                rule_id=r.rule_id,
                severity=r.severity,
                message=r.message,
                node_id=r.node_id,
                node_name=r.node_name,
                node_type=r.node_type,
                details=r.details,
            )
            for r in report.results
        ],
    )

    return success_response(data=response.model_dump())


# ── Helpers ───────────────────────────────────────────────────────────────────

def _resolve_runtime(db: Session, pipeline: Any, workspace_id: UUID) -> tuple[str, dict]:
    """Resolve runtime type and config for a pipeline."""
    runtime_type = "snowflake"
    runtime_config: dict = {}

    system_runtime_id = pipeline.system_runtime_id
    if system_runtime_id:
        runtime = (
            db.query(SystemRuntime)
            .filter(
                SystemRuntime.id == system_runtime_id,
                SystemRuntime.workspace_id == workspace_id,
                SystemRuntime.deleted_at.is_(None),
            )
            .first()
        )
        if runtime:
            runtime_type = runtime.runtime_type or "snowflake"
            runtime_config = runtime.config or {}

    return runtime_type, runtime_config
