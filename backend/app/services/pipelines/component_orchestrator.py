"""
ComponentOrchestrator — thin DAG walker that executes pipeline components in order.

All execution logic lives in the components. The orchestrator just:
1. Walks the pipeline DAG (topological sort, supports parallel branches)
2. Instantiates each component via the factory
3. Passes upstream parquet artifacts as input to downstream components
4. Collects results and metrics

This is the ONLY execution path. Every component must implement execute().
"""

from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass, field
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.pipeline.component_context import ComponentExecutionContext, ComponentResult
from app.services.pipelines.components.factory import build_component
from app.services.pipelines.graph import PipelineGraph

logger = logging.getLogger(__name__)


@dataclass
class OrchestrationResult:
    """Final result of a full pipeline orchestration run."""

    status: str  # "success" | "failed"
    node_results: dict[str, ComponentResult] = field(default_factory=dict)
    total_duration_ms: int = 0
    failed_node_id: str = ""
    error: str = ""

    @property
    def is_success(self) -> bool:
        return self.status == "success"


class ComponentOrchestrator:
    """
    Executes pipeline components in DAG order with parquet handoff.

    Every component must implement execute(). There is no fallback.
    """

    async def execute_pipeline(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        run_id: str,
        runtime_type: str,
        runtime_config: dict[str, Any],
        is_dry_run: bool = False,
        dry_run_row_limit: int = 1,
        stage_name: Optional[str] = None,
        on_node_start: Optional[Any] = None,
        on_node_complete: Optional[Any] = None,
    ) -> OrchestrationResult:
        """
        Execute all pipeline components in topological order.
        """
        start_time = time.perf_counter()

        # ── 1. Load pipeline graph ────────────────────────────────────────
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            return OrchestrationResult(status="failed", error="Pipeline not found")

        active_draft = pipeline.drafts[-1] if pipeline.drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        if not nodes:
            return OrchestrationResult(status="failed", error="Pipeline has no nodes")

        # ── 2. Build graph and get execution order ────────────────────────
        graph = PipelineGraph(nodes, connections)
        sorted_node_ids = graph.topological_sort()

        # ── 3. Load component configs ─────────────────────────────────────
        components = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.workspace_id == workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .all()
        )
        component_map = {comp.node_id: comp for comp in components}

        # ── 4. Build base execution context ───────────────────────────────
        base_context = ComponentExecutionContext(
            pipeline_id=str(pipeline_id),
            run_id=run_id,
            workspace_id=str(workspace_id),
            runtime_type=runtime_type,
            runtime_config=runtime_config,
            is_dry_run=is_dry_run,
            dry_run_row_limit=dry_run_row_limit,
            stage_name=stage_name,
            db=db,
        )

        # ── 5. Execute nodes in topological order ─────────────────────────
        artifacts: dict[str, list[str]] = {}
        node_results: dict[str, ComponentResult] = {}

        for node_id in sorted_node_ids:
            node_def = graph.nodes_by_id.get(node_id)
            if not node_def:
                continue

            node_type = node_def.get("type", "")

            # Skip non-executable nodes
            if node_type in ("start",):
                continue

            # ── Resolve component ─────────────────────────────────────────
            # Node types in the draft may be bare (e.g. "source-table") without
            # the connector qualifier. Resolve the fully qualified type using
            # persisted component config or node config.
            persisted = component_map.get(node_id)
            node_cfg = node_def.get("config", {}) or {}
            node_data_cfg = node_def.get("data", {}).get("config", {}) or {}
            comp_cfg = (persisted.config or {}) if persisted else {}
            merged_config = {**comp_cfg, **node_data_cfg, **node_cfg}

            resolved_type = self._resolve_node_type(node_type, merged_config, persisted)

            try:
                component = build_component(resolved_type)
            except ValueError as e:
                total_duration = int((time.perf_counter() - start_time) * 1000)
                error = f"Component '{resolved_type}' not registered: {e}"
                logger.error("[orchestrator] node=%s — %s", node_id[:8], error)
                return OrchestrationResult(
                    status="failed",
                    node_results=node_results,
                    total_duration_ms=total_duration,
                    failed_node_id=node_id,
                    error=error,
                )

            # ── Finalize config ────────────────────────────────────────────
            merged_config["node_id"] = node_id

            # ── Gather input artifacts from upstream ──────────────────────
            upstream_ids = graph.get_upstream_ids(node_id)
            input_artifacts: list[str] = []
            for uid in upstream_ids:
                input_artifacts.extend(artifacts.get(uid, []))

            # ── Build node-specific context ───────────────────────────────
            node_name = self._resolve_node_name(node_def, persisted)
            node_context = ComponentExecutionContext(
                pipeline_id=base_context.pipeline_id,
                run_id=base_context.run_id,
                workspace_id=base_context.workspace_id,
                runtime_type=base_context.runtime_type,
                runtime_config=base_context.runtime_config,
                intermediate_dir=base_context.intermediate_dir,
                input_artifacts=input_artifacts,
                db=db,
                is_dry_run=base_context.is_dry_run,
                dry_run_row_limit=base_context.dry_run_row_limit,
                stage_name=base_context.stage_name,
                node_id=node_id,
                node_name=node_name,
            )

            # ── Execute component ─────────────────────────────────────────
            if on_node_start:
                on_node_start(node_id, node_name)

            logger.info(
                "[orchestrator] Executing node=%s name=%r type=%s inputs=%d",
                node_id[:8], node_name, node_type, len(input_artifacts),
            )

            try:
                result = await component.execute(merged_config, node_context)
            except NotImplementedError:
                result = ComponentResult.failed(
                    f"Component '{node_type}' has not implemented execute(). "
                    f"All components must implement execute() for pipeline execution."
                )
            except Exception as e:
                result = ComponentResult.failed(f"Unexpected error: {e}")
                logger.exception(
                    "[orchestrator] node=%s — execute() raised exception", node_id[:8]
                )

            node_results[node_id] = result

            if on_node_complete:
                on_node_complete(node_id, node_name, result)

            # ── Handle result ─────────────────────────────────────────────
            if result.is_failed:
                logger.error(
                    "[orchestrator] node=%s name=%r FAILED: %s",
                    node_id[:8], node_name, result.error,
                )
                total_duration = int((time.perf_counter() - start_time) * 1000)
                return OrchestrationResult(
                    status="failed",
                    node_results=node_results,
                    total_duration_ms=total_duration,
                    failed_node_id=node_id,
                    error=result.error,
                )

            # Store output artifacts for downstream nodes
            if result.output_artifacts:
                artifacts[node_id] = result.output_artifacts

            logger.info(
                "[orchestrator] node=%s name=%r completed — status=%s outputs=%d metrics=%s",
                node_id[:8], node_name, result.status,
                len(result.output_artifacts), result.metrics,
            )

        # ── 6. All nodes completed successfully ───────────────────────────
        total_duration = int((time.perf_counter() - start_time) * 1000)

        logger.info(
            "[orchestrator] Pipeline %s completed — %d nodes, %dms total",
            str(pipeline_id)[:8], len(node_results), total_duration,
        )

        return OrchestrationResult(
            status="success",
            node_results=node_results,
            total_duration_ms=total_duration,
        )

    async def execute_parallel(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        run_id: str,
        runtime_type: str,
        runtime_config: dict[str, Any],
        execution_tree: dict[str, Any],
        is_dry_run: bool = False,
        dry_run_row_limit: int = 1,
        stage_name: Optional[str] = None,
    ) -> OrchestrationResult:
        """
        Execute pipeline using the execution tree (supports parallel branches).
        """
        start_time = time.perf_counter()

        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            return OrchestrationResult(status="failed", error="Pipeline not found")

        active_draft = pipeline.drafts[-1] if pipeline.drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        graph = PipelineGraph(nodes, connections)

        components = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.workspace_id == workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .all()
        )
        component_map = {comp.node_id: comp for comp in components}

        base_context = ComponentExecutionContext(
            pipeline_id=str(pipeline_id),
            run_id=run_id,
            workspace_id=str(workspace_id),
            runtime_type=runtime_type,
            runtime_config=runtime_config,
            is_dry_run=is_dry_run,
            dry_run_row_limit=dry_run_row_limit,
            stage_name=stage_name,
            db=db,
        )

        artifacts: dict[str, list[str]] = {}
        node_results: dict[str, ComponentResult] = {}

        tree_result = await self._execute_tree_node(
            tree_node=execution_tree,
            graph=graph,
            component_map=component_map,
            base_context=base_context,
            artifacts=artifacts,
            node_results=node_results,
        )

        total_duration = int((time.perf_counter() - start_time) * 1000)

        if tree_result.get("has_failure"):
            return OrchestrationResult(
                status="failed",
                node_results=node_results,
                total_duration_ms=total_duration,
                failed_node_id=tree_result.get("failed_node_id", ""),
                error=tree_result.get("error", ""),
            )

        return OrchestrationResult(
            status="success",
            node_results=node_results,
            total_duration_ms=total_duration,
        )

    async def _execute_tree_node(
        self,
        tree_node: dict[str, Any],
        graph: PipelineGraph,
        component_map: dict[str, PipelineComponent],
        base_context: ComponentExecutionContext,
        artifacts: dict[str, list[str]],
        node_results: dict[str, ComponentResult],
    ) -> dict[str, Any]:
        """Recursively execute a tree node (sequential, parallel, or step)."""

        node_type = tree_node.get("type", "step")

        if node_type == "sequential":
            for child in tree_node.get("children", []):
                result = await self._execute_tree_node(
                    child, graph, component_map, base_context, artifacts, node_results
                )
                if result.get("has_failure"):
                    return result
            return {"has_failure": False}

        elif node_type == "parallel":
            children = tree_node.get("children", [])
            tasks = [
                self._execute_tree_node(
                    child, graph, component_map, base_context, artifacts, node_results
                )
                for child in children
            ]
            results = await asyncio.gather(*tasks, return_exceptions=True)

            for r in results:
                if isinstance(r, Exception):
                    return {"has_failure": True, "error": str(r)}
                if isinstance(r, dict) and r.get("has_failure"):
                    return r
            return {"has_failure": False}

        elif node_type == "step":
            return await self._execute_single_node(
                tree_node, graph, component_map, base_context, artifacts, node_results
            )

        return {"has_failure": False}

    async def _execute_single_node(
        self,
        step: dict[str, Any],
        graph: PipelineGraph,
        component_map: dict[str, PipelineComponent],
        base_context: ComponentExecutionContext,
        artifacts: dict[str, list[str]],
        node_results: dict[str, ComponentResult],
    ) -> dict[str, Any]:
        """Execute a single component node."""

        node_id = step.get("node_id", "")
        node_def = graph.nodes_by_id.get(node_id, {})
        comp_node_type = node_def.get("type", step.get("node_type", ""))

        if not comp_node_type or comp_node_type in ("start",):
            return {"has_failure": False}

        # Merge config first (needed for type resolution)
        persisted = component_map.get(node_id)
        node_cfg = node_def.get("config", {}) or {}
        node_data_cfg = node_def.get("data", {}).get("config", {}) or {}
        comp_cfg = (persisted.config or {}) if persisted else {}
        merged_config = {**comp_cfg, **node_data_cfg, **node_cfg}
        merged_config["node_id"] = node_id

        # Resolve qualified type
        resolved_type = self._resolve_node_type(comp_node_type, merged_config, persisted)

        try:
            component = build_component(resolved_type)
        except ValueError as e:
            node_results[node_id] = ComponentResult.failed(
                f"Component '{resolved_type}' not registered: {e}"
            )
            return {
                "has_failure": True,
                "failed_node_id": node_id,
                "error": f"Component '{resolved_type}' not registered",
            }

        # Gather upstream artifacts
        upstream_ids = graph.get_upstream_ids(node_id)
        input_artifacts: list[str] = []
        for uid in upstream_ids:
            input_artifacts.extend(artifacts.get(uid, []))

        # Build context
        node_context = ComponentExecutionContext(
            pipeline_id=base_context.pipeline_id,
            run_id=base_context.run_id,
            workspace_id=base_context.workspace_id,
            runtime_type=base_context.runtime_type,
            runtime_config=base_context.runtime_config,
            intermediate_dir=base_context.intermediate_dir,
            input_artifacts=input_artifacts,
            db=base_context.db,
            is_dry_run=base_context.is_dry_run,
            dry_run_row_limit=base_context.dry_run_row_limit,
            stage_name=base_context.stage_name,
            node_id=node_id,
            node_name=self._resolve_node_name(node_def, persisted),
        )

        # Execute
        try:
            result = await component.execute(merged_config, node_context)
        except NotImplementedError:
            result = ComponentResult.failed(
                f"Component '{comp_node_type}' has not implemented execute()."
            )
        except Exception as e:
            result = ComponentResult.failed(f"Unexpected error: {e}")

        node_results[node_id] = result

        if result.is_failed:
            return {
                "has_failure": True,
                "failed_node_id": node_id,
                "error": result.error,
            }

        if result.output_artifacts:
            artifacts[node_id] = result.output_artifacts

        return {"has_failure": False}

    @staticmethod
    def _resolve_node_type(
        raw_type: str,
        config: dict[str, Any],
        persisted: Optional[PipelineComponent],
    ) -> str:
        """
        Resolve a bare node type to its fully qualified registry key.

        Draft nodes often have bare types like "source-table" without the
        connector qualifier. This resolves to e.g. "source-table:postgresql"
        using the connector_type/connector from config.

        Resolution rules:
        - "source-table" → "source-table:{connector}" from config
        - "transform-pipeline" → "transform-pipeline:{transformType}" from config
        - "custom" → "custom:{action}" from config
        - "rules" → "rules:{subtype}" from config
        - Already qualified (contains ":") → return as-is
        """
        # Already qualified
        if ":" in raw_type:
            return raw_type

        # Source table: resolve connector qualifier
        if raw_type == "source-table":
            connector = (
                config.get("connector")
                or config.get("connector_type")
                or config.get("connectorType")
                or ""
            )
            if not connector and persisted:
                # Try language field or other hints
                connector = (persisted.config or {}).get("connector", "")
            if connector:
                # Normalize common aliases
                connector = connector.lower()
                if connector in ("postgres", "pg"):
                    connector = "postgresql"
                return f"source-table:{connector}"
            return raw_type

        # Transform pipeline: resolve subtype
        if raw_type == "transform-pipeline":
            subtype = (
                config.get("transformType")
                or config.get("transform_type")
                or config.get("subtype")
                or ""
            )
            if subtype:
                return f"transform-pipeline:{subtype}"
            return raw_type

        # Custom nodes
        if raw_type == "custom":
            action = config.get("action", "")
            if action:
                return f"custom:{action}"
            return "custom:script"

        # Action nodes
        if raw_type == "action":
            action = (
                config.get("action")
                or config.get("subtype")
                or ""
            )
            # Check for transformation pipeline ID as hint
            if not action:
                if config.get("transformationPipelineId") or config.get("transformation_pipeline_id"):
                    action = "run-transformation"
            if action:
                return f"action:{action}"
            return raw_type

        # Rules nodes
        if raw_type == "rules":
            subtype = config.get("subtype") or "business-rule"
            return f"rules:{subtype}"

        # DDL nodes
        if raw_type == "ddl":
            subtype = config.get("subtype") or ""
            if subtype:
                return f"ddl:{subtype}"
            return raw_type

        # Transform pipeline nodes
        if raw_type == "transform":
            subtype = (
                config.get("transformType")
                or config.get("transform_type")
                or config.get("subtype")
                or ""
            )
            if subtype:
                return f"transform:{subtype}"
            return raw_type

        # Domain models
        if raw_type == "domain-model":
            subtype = config.get("subtype", "")
            if subtype:
                return f"domain-model:{subtype}"
            return raw_type

        # Semantic models
        if raw_type == "semantic-model":
            subtype = config.get("subtype", "")
            if subtype:
                return f"semantic-model:{subtype}"
            return raw_type

        return raw_type

    @staticmethod
    def _resolve_node_name(
        node_def: dict[str, Any],
        persisted: Optional[PipelineComponent],
    ) -> str:
        """Resolve a human-readable name for a node."""
        name = (
            node_def.get("label")
            or node_def.get("data", {}).get("label")
            or (persisted.name if persisted and hasattr(persisted, "name") else None)
            or node_def.get("type", "Unknown")
        )
        return str(name)
