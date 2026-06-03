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
    rules: Optional[list[str]] = Field(default=None, description="Rule IDs to run (None = all)")
    severity_filter: Optional[list[str]] = Field(default=None, description="Severity levels to include in results")


class ValidatePipelineRequest(BaseModel):
    """Request body for full pipeline validation."""
    rules: Optional[list[str]] = Field(default=None, description="Rule IDs to run (None = all)")
    severity_filter: Optional[list[str]] = Field(default=None, description="Severity levels to include in results")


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
    body: ValidatePipelineRequest = ValidatePipelineRequest(),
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

    # Build per-node breakdown
    # Group results by node_id
    node_issues: dict[str, list] = {}
    pipeline_issues: list = []
    for r in report.results:
        if r.node_id:
            node_issues.setdefault(r.node_id, []).append(r)
        else:
            pipeline_issues.append(r)

    # Determine which validators ran per node (by type)
    from app.pipeline.validators import get_node_validators, get_pipeline_validators, VALIDATOR_REGISTRY

    selected_rules = set(body.rules) if body.rules else None  # None = all
    severity_filter = set(body.severity_filter) if body.severity_filter else None  # None = all

    # Determine the full set of rule_ids to report on
    all_rule_ids = list(VALIDATOR_REGISTRY.keys())
    requested_rule_ids = list(selected_rules) if selected_rules else all_rule_ids

    # Separate pipeline-scope vs node-scope validators
    from app.pipeline.validators import ValidationScope
    pipeline_scope_ids = {
        rid for rid, cls in VALIDATOR_REGISTRY.items()
        if getattr(cls, "scope", "") in (ValidationScope.PIPELINE, "pipeline")
    }

    # Build nodes array — list ALL requested rules with status per node
    node_results = []
    for node in nodes:
        nid = node.get("id", "")
        ntype = node.get("type", "")
        if ntype == "start":
            continue

        nname = (
            node.get("label", "")
            or node.get("data", {}).get("label", "")
            or node.get("name", "")
            or ntype
        )

        base_type = ntype.split(":")[0] if ":" in ntype else ntype
        applicable_validators = get_node_validators(ntype, base_type)
        applicable_rule_ids = {v.rule_id for v in applicable_validators}

        issues_for_node = node_issues.get(nid, [])

        rules = []
        for rid in requested_rule_ids:
            if rid in pipeline_scope_ids:
                continue

            cls = VALIDATOR_REGISTRY.get(rid)
            if not cls:
                continue

            sev = cls.severity.value if hasattr(cls.severity, "value") else str(cls.severity)

            if rid not in applicable_rule_ids:
                rules.append({
                    "rule_id": rid,
                    "passed": True,
                    "status": "not_applicable",
                    "severity": sev,
                    "message": None,
                    "details": {},
                })
                continue

            failed_results = [i for i in issues_for_node if i.rule_id == rid]
            if failed_results:
                for fr in failed_results:
                    rules.append({
                        "rule_id": rid,
                        "passed": fr.passed,
                        "status": "failed" if not fr.passed else "warning",
                        "severity": fr.severity,
                        "message": fr.message,
                        "details": fr.details,
                    })
            else:
                rules.append({
                    "rule_id": rid,
                    "passed": True,
                    "status": "passed",
                    "severity": sev,
                    "message": None,
                    "details": {},
                })

        if severity_filter:
            rules = [r for r in rules if r["severity"] in severity_filter or r["status"] == "not_applicable"]

        has_error = any(r["status"] == "failed" and r["severity"] == "error" for r in rules)

        node_results.append({
            "node_id": nid,
            "node_name": nname,
            "node_type": ntype,
            "valid": not has_error,
            "error_count": sum(1 for r in rules if r["status"] == "failed" and r["severity"] == "error"),
            "warning_count": sum(1 for r in rules if r["status"] in ("failed", "warning") and r["severity"] == "warning"),
            "info_count": sum(1 for r in rules if r["status"] in ("failed", "warning") and r["severity"] == "info"),
            "rules": rules,
        })

    # Pipeline-level rules
    pipeline_rules = []
    for rid in requested_rule_ids:
        if rid not in pipeline_scope_ids:
            continue

        cls = VALIDATOR_REGISTRY.get(rid)
        if not cls:
            continue

        sev = cls.severity.value if hasattr(cls.severity, "value") else str(cls.severity)
        failed_results = [r for r in pipeline_issues if r.rule_id == rid]

        if failed_results:
            for fr in failed_results:
                pipeline_rules.append({
                    "rule_id": rid,
                    "passed": fr.passed,
                    "status": "failed" if not fr.passed else "warning",
                    "severity": fr.severity,
                    "message": fr.message,
                    "details": fr.details,
                })
        else:
            pipeline_rules.append({
                "rule_id": rid,
                "passed": True,
                "status": "passed",
                "severity": sev,
                "message": None,
                "details": {},
            })

    if severity_filter:
        pipeline_rules = [r for r in pipeline_rules if r["severity"] in severity_filter]

    # Build response
    response_data = {
        "valid": report.valid,
        "error_count": report.error_count,
        "warning_count": report.warning_count,
        "info_count": report.info_count,
        "nodes_validated": report.nodes_validated,
        "nodes": node_results,
        "pipeline_rules": pipeline_rules,
        "results": [
            ValidationResultItem(
                passed=r.passed,
                rule_id=r.rule_id,
                severity=r.severity,
                message=r.message,
                node_id=r.node_id,
                node_name=r.node_name,
                node_type=r.node_type,
                details=r.details,
            ).model_dump()
            for r in report.results
        ],
    }

    return success_response(data=response_data)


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
            .filter(SystemRuntime.id == system_runtime_id)
            .first()
        )
        if runtime:
            runtime_type = runtime.runtime_type or "snowflake"
            runtime_config = runtime.config or {}

    return runtime_type, runtime_config
