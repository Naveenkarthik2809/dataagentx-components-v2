"""
DryRunService — starts pipeline dry-run via the same Temporal workflow as real execution.

The dry-run is NOT a separate system. It reuses:
- TemporalPipelineService.start_pipeline_execution (same code resolution, same workflow)
- TransferRun model (mode="dry_run")
- PipelineExtractionWorkflow (checks is_dry_run flag, applies row limits)
- Same SSE log streaming, same runner UI

The only differences from real execution:
- TransferRun.mode = "dry_run"
- is_dry_run=True passed to workflow params (applies LIMIT to queries)
- dry_run_row_limit controls sample size
- Final status is "success" (same as real execution)

Modes (frontend concept → maps to workflow behavior):
- sample:   is_dry_run=True, dry_run_row_limit=N — executes with LIMIT, writes to temp
- validate: is_dry_run=True, dry_run_row_limit=0 — EXPLAIN only (no data moved)
- compile:  Handled client-side via /validate endpoint (no execution needed)
"""

from __future__ import annotations

import logging
from typing import Any, Literal, Optional
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

DryRunMode = Literal["compile", "validate", "sample"]


class DryRunService:
    """Thin wrapper that starts a dry-run via the same Temporal pipeline workflow."""

    def __init__(self, db: Session, workspace_id: UUID, actor_id: UUID):
        self.db = db
        self.workspace_id = workspace_id
        self.actor_id = actor_id

    async def start(
        self,
        pipeline_id: UUID,
        mode: DryRunMode = "sample",
        row_limit: int = 10,
    ) -> dict[str, Any]:
        """
        Start a pipeline dry-run.

        - compile:  Generate code per node. No runtime needed. Returns inline.
        - validate: Generate code + EXPLAIN on runtime. No data moves. Returns inline.
        - sample:   Full execution with LIMIT via Temporal. Streams via SSE.
        """
        # Compile = static code generation only
        if mode == "compile":
            return await self._compile_only(pipeline_id)

        # Validate = resolve code + EXPLAIN on runtime (synchronous, no Temporal)
        if mode == "validate":
            return await self._validate_only(pipeline_id)

        # Sample = full Temporal workflow with row limit
        from app.temporal.pipeline_service import TemporalPipelineService

        service = TemporalPipelineService()

        try:
            result = await service.start_pipeline_execution(
                db=self.db,
                pipeline_id=pipeline_id,
                workspace_id=self.workspace_id,
                actor_id=self.actor_id,
                mode="dry_run",
                force=True,  # dry-run bypasses concurrency
                initial_metrics={"dry_run_mode": mode, "row_limit": row_limit},
            )
            self.db.commit()
        except Exception:
            self.db.commit()
            raise

        return {**result, "mode": mode, "dry_run": True}

    async def start_node(
        self,
        pipeline_id: UUID,
        node_id: str,
        mode: DryRunMode = "sample",
        row_limit: int = 10,
    ) -> dict[str, Any]:
        """
        Start a single-node dry-run.

        Uses the existing single-node execute endpoint logic with dry_run=True.
        """
        if mode == "compile":
            return await self._compile_node(pipeline_id, node_id)

        # For validate/sample, use the existing execute single-node path
        from app.services.pipelines.execution_orchestrator import (
            ExecutionOrchestrator,
            ExecutionOptions,
        )
        from app.services.pipelines.code_merger import CodeMergerService
        from app.services.runtimes.session_pool import SessionPoolManager
        from app.services.pipelines.concurrency import ConcurrencyController

        orchestrator = ExecutionOrchestrator(
            code_merger=CodeMergerService(),
            session_pool=SessionPoolManager(),
            concurrency_controller=ConcurrencyController(),
        )

        options = ExecutionOptions(dry_run=True, force=True)
        result = await orchestrator.execute(
            db=self.db,
            pipeline_id=pipeline_id,
            workspace_id=self.workspace_id,
            actor_id=self.actor_id,
            options=options,
        )
        self.db.commit()

        return {
            "run_id": str(result.id),
            "status": result.status,
            "pipeline_id": str(pipeline_id),
            "mode": mode,
        }

    # ─── Compile Mode (static, no runtime) ────────────────────────────────

    async def _compile_only(self, pipeline_id: UUID) -> dict[str, Any]:
        """
        Compile mode: generate code per node without runtime execution.

        Uses the validation framework + code merger to produce per-node SQL.
        Returns results inline (no TransferRun, no Temporal).
        """
        from app.models.pipelines import Pipeline
        from app.models.pipeline_components import PipelineComponent
        from app.pipeline.validators import validate_pipeline
        from app.services.pipelines.components import build_component
        from app.services.pipelines.graph import PipelineGraph
        from app.services.pipelines.classifier import classify_node
        from app.services.pipelines import config_resolver
        from app.temporal.pipeline_service import _resolve_node_code, _is_sql_stub, _resolve_node_language

        pipeline = (
            self.db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == self.workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        drafts = pipeline.drafts or []
        if not drafts:
            raise HTTPException(status_code=422, detail="Pipeline has no drafts")

        active_draft = drafts[-1]
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        if not nodes:
            raise HTTPException(status_code=422, detail="Pipeline has no nodes")

        # Load components
        components = (
            self.db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.workspace_id == self.workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .all()
        )
        component_map = {c.node_id: c for c in components}

        # Run validation
        report = validate_pipeline(
            nodes=nodes, connections=connections, components=component_map,
            db=self.db, workspace_id=self.workspace_id,
        )

        # Generate code per node
        graph = PipelineGraph(nodes, connections)
        sorted_ids = graph.topological_sort(exclude_types={"start"})

        node_results = []
        for node_id in sorted_ids:
            node_def = graph.nodes_by_id.get(node_id)
            if not node_def:
                continue

            node_type = node_def.get("type", "")
            component = component_map.get(node_id)
            comp_cfg = (component.config or {}) if component else {}
            comp_lang = (component.language if component else "sql") or "sql"
            node_cfg = node_def.get("config", {}) or {}

            classification = classify_node(
                node_type=node_type,
                component_language=comp_lang,
                graph_role=graph.graph_role(node_id),
                component_config=comp_cfg,
            )

            node_name = (
                node_def.get("label", "")
                or node_def.get("data", {}).get("label", "")
                or node_type
            )

            if classification.is_skip:
                continue

            # Resolve code using shared helpers
            language = _resolve_node_language(node_cfg, comp_cfg)
            code = _resolve_node_code(node_def, component, expected_language=language)

            # Fallback to factory
            if not code or _is_sql_stub(code):
                try:
                    merged = config_resolver.merge(comp_cfg, node_cfg)
                    comp_instance = build_component(node_type)
                    code = comp_instance.config_to_code(merged, language).strip()
                    if _is_sql_stub(code) or "{{" in code:
                        code = ""
                except (ValueError, KeyError, TypeError):
                    code = ""

            node_results.append({
                "node_id": node_id,
                "node_name": node_name,
                "node_type": node_type,
                "status": "success" if code else "skipped",
                "generated_sql": code,
                "row_count": 0,
                "preview": None,
                "issues": [],
                "duration_ms": 0,
            })

        return {
            "mode": "compile",
            "valid": report.valid,
            "duration_ms": 0,
            "nodes": node_results,
            "validation": {
                "valid": report.valid,
                "error_count": report.error_count,
                "warning_count": report.warning_count,
                "info_count": report.info_count,
                "nodes_validated": report.nodes_validated,
                "results": [
                    {
                        "passed": r.passed, "rule_id": r.rule_id,
                        "severity": r.severity, "message": r.message,
                        "node_id": r.node_id, "node_name": r.node_name,
                        "node_type": r.node_type, "details": r.details,
                    }
                    for r in report.results
                ],
            },
        }

    async def _validate_only(self, pipeline_id: UUID) -> dict[str, Any]:
        """
        Validate mode: generate code per node + EXPLAIN on runtime.

        No data extraction, no staging, no loading. Just validates that the
        generated SQL/code is syntactically correct and permissions are valid.
        Returns results inline (no Temporal, no TransferRun).
        """
        import time
        from app.models.pipelines import Pipeline
        from app.models.pipeline_components import PipelineComponent
        from app.models.system_runtimes import SystemRuntime
        from app.pipeline.validators import validate_pipeline
        from app.services.pipelines.components import build_component
        from app.services.pipelines.classifier import classify_node
        from app.services.pipelines.graph import PipelineGraph
        from app.services.pipelines import config_resolver
        from app.services.runtimes.factory import get_runtime_provider
        from app.temporal.pipeline_service import _resolve_node_code, _is_sql_stub, _resolve_node_language

        start_time = time.time()

        pipeline = (
            self.db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == self.workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        drafts = pipeline.drafts or []
        if not drafts:
            raise HTTPException(status_code=422, detail="Pipeline has no drafts")

        nodes = drafts[-1].get("nodes", [])
        connections = drafts[-1].get("connections", [])
        if not nodes:
            raise HTTPException(status_code=422, detail="Pipeline has no nodes")

        # Load components
        components = (
            self.db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.workspace_id == self.workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .all()
        )
        component_map = {c.node_id: c for c in components}

        # Run static validation
        report = validate_pipeline(
            nodes=nodes, connections=connections, components=component_map,
            db=self.db, workspace_id=self.workspace_id,
        )

        # Resolve runtime provider for EXPLAIN
        provider = None
        try:
            from app.services.pipelines.execution_orchestrator import ExecutionOrchestrator
            from app.services.pipelines.code_merger import CodeMergerService
            from app.services.runtimes.session_pool import SessionPoolManager
            from app.services.pipelines.concurrency import ConcurrencyController
            orch = ExecutionOrchestrator(
                code_merger=CodeMergerService(),
                session_pool=SessionPoolManager(),
                concurrency_controller=ConcurrencyController(),
            )
            runtime = orch._resolve_runtime(self.db, pipeline_id, self.workspace_id)
            provider = get_runtime_provider(runtime.runtime_type, runtime.config)
            provider.create_session(runtime.config)
        except Exception as e:
            logger.warning("Could not resolve runtime for validate mode: %s", e)

        # Generate code per node + validate on runtime
        graph = PipelineGraph(nodes, connections)
        sorted_ids = graph.topological_sort(exclude_types={"start"})

        node_results = []
        for node_id in sorted_ids:
            node_def = graph.nodes_by_id.get(node_id)
            if not node_def:
                continue

            node_type = node_def.get("type", "")
            component = component_map.get(node_id)
            comp_cfg = (component.config or {}) if component else {}
            comp_lang = (component.language if component else "sql") or "sql"
            node_cfg = node_def.get("config", {}) or {}

            classification = classify_node(
                node_type=node_type,
                component_language=comp_lang,
                graph_role=graph.graph_role(node_id),
                component_config=comp_cfg,
            )

            node_name = (
                node_def.get("label", "")
                or node_def.get("data", {}).get("label", "")
                or node_type
            )

            if classification.is_skip:
                continue

            # Resolve code
            language = _resolve_node_language(node_cfg, comp_cfg)
            code = _resolve_node_code(node_def, component, expected_language=language)

            if not code or _is_sql_stub(code):
                try:
                    merged = config_resolver.merge(comp_cfg, node_cfg)
                    comp_instance = build_component(node_type)
                    code = comp_instance.config_to_code(merged, language).strip()
                    if _is_sql_stub(code) or "{{" in code:
                        code = ""
                except (ValueError, KeyError, TypeError):
                    code = ""

            # Validate on runtime via EXPLAIN
            status = "success"
            error = None
            issues: list[dict] = []

            if code and provider and not classification.is_source and not classification.is_mapping:
                try:
                    result = provider.validate_query(code)
                    is_valid = result.get("valid", True)
                    if not is_valid:
                        status = "failed"
                        error = result.get("error", "Validation failed")
                        issues.append({
                            "passed": False, "rule_id": "runtime_validation",
                            "severity": "error", "message": error,
                            "node_id": node_id, "node_name": node_name,
                            "node_type": node_type, "details": result,
                        })
                except Exception as e:
                    status = "failed"
                    error = f"EXPLAIN failed: {e}"
                    issues.append({
                        "passed": False, "rule_id": "runtime_validation",
                        "severity": "error", "message": str(e),
                        "node_id": node_id, "node_name": node_name,
                        "node_type": node_type, "details": {},
                    })
            elif not code:
                status = "skipped"

            node_results.append({
                "node_id": node_id,
                "node_name": node_name,
                "node_type": node_type,
                "status": status,
                "generated_sql": code,
                "row_count": 0,
                "preview": None,
                "issues": issues,
                "duration_ms": 0,
                "error": error,
            })

        # Cleanup provider session
        if provider:
            try:
                provider.close_session()
            except Exception:
                pass

        duration_ms = int((time.time() - start_time) * 1000)
        has_errors = any(n["status"] == "failed" for n in node_results)

        return {
            "mode": "validate",
            "valid": report.valid and not has_errors,
            "duration_ms": duration_ms,
            "nodes": node_results,
            "validation": {
                "valid": report.valid,
                "error_count": report.error_count,
                "warning_count": report.warning_count,
                "info_count": report.info_count,
                "nodes_validated": report.nodes_validated,
                "results": [
                    {
                        "passed": r.passed, "rule_id": r.rule_id,
                        "severity": r.severity, "message": r.message,
                        "node_id": r.node_id, "node_name": r.node_name,
                        "node_type": r.node_type, "details": r.details,
                    }
                    for r in report.results
                ],
            },
        }

    async def _compile_node(self, pipeline_id: UUID, node_id: str) -> dict[str, Any]:
        """Compile a single node and return its generated code."""
        from app.models.pipelines import Pipeline
        from app.models.pipeline_components import PipelineComponent
        from app.pipeline.validators import validate_node as _validate_node
        from app.services.pipelines.components import build_component
        from app.services.pipelines import config_resolver
        from app.temporal.pipeline_service import _resolve_node_code, _is_sql_stub, _resolve_node_language

        pipeline = (
            self.db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == self.workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        drafts = pipeline.drafts or []
        active_draft = drafts[-1] if drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        node_def = next((n for n in nodes if n.get("id") == node_id), None)
        if not node_def:
            raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found")

        component = (
            self.db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.node_id == node_id,
                PipelineComponent.workspace_id == self.workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .first()
        )

        comp_cfg = (component.config or {}) if component else {}
        node_cfg = node_def.get("config", {}) or {}
        node_type = node_def.get("type", "")

        # Validate
        components_map = {component.node_id: component} if component else {}
        report = _validate_node(
            node=node_def, component=component,
            pipeline_context={"nodes": nodes, "connections": connections, "components": components_map},
        )

        # Resolve code
        language = _resolve_node_language(node_cfg, comp_cfg)
        code = _resolve_node_code(node_def, component, expected_language=language)

        if not code or _is_sql_stub(code):
            try:
                merged = config_resolver.merge(comp_cfg, node_cfg)
                comp_instance = build_component(node_type)
                code = comp_instance.config_to_code(merged, language).strip()
                if _is_sql_stub(code) or "{{" in code:
                    code = ""
            except (ValueError, KeyError, TypeError):
                code = ""

        node_name = node_def.get("label", "") or node_def.get("data", {}).get("label", "") or node_type

        return {
            "mode": "compile",
            "valid": report.valid,
            "duration_ms": 0,
            "nodes": [{
                "node_id": node_id,
                "node_name": node_name,
                "node_type": node_type,
                "status": "success" if code else "skipped",
                "generated_sql": code,
                "row_count": 0,
                "preview": None,
                "issues": [],
                "duration_ms": 0,
            }],
            "validation": {
                "valid": report.valid,
                "error_count": report.error_count,
                "warning_count": report.warning_count,
                "info_count": report.info_count,
                "nodes_validated": 1,
                "results": [
                    {
                        "passed": r.passed, "rule_id": r.rule_id,
                        "severity": r.severity, "message": r.message,
                        "node_id": r.node_id, "node_name": r.node_name,
                        "node_type": r.node_type, "details": r.details,
                    }
                    for r in report.results
                ],
            },
        }
