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

        # ── 5. Execute nodes with parallel branch support ───────────────
        # Instead of flat sequential execution, group nodes into levels.
        # Nodes at the same level have no dependencies between them → run in parallel.
        artifacts: dict[str, list[str]] = {}
        node_results: dict[str, ComponentResult] = {}

        execution_levels = self._build_execution_levels(sorted_node_ids, graph)

        for level_nodes in execution_levels:
            # Filter out non-executable nodes
            executable = [nid for nid in level_nodes if graph.nodes_by_id.get(nid, {}).get("type", "") not in ("start",)]

            if not executable:
                continue

            if len(executable) == 1:
                # Single node — execute sequentially (no overhead)
                node_id = executable[0]
                result = await self._execute_node(
                    node_id, graph, component_map, base_context, artifacts, node_results,
                    on_node_start, on_node_complete,
                )
                if result and result.is_failed:
                    total_duration = int((time.perf_counter() - start_time) * 1000)
                    return OrchestrationResult(
                        status="failed",
                        node_results=node_results,
                        total_duration_ms=total_duration,
                        failed_node_id=node_id,
                        error=result.error,
                    )
            else:
                # Multiple nodes at same level — run in parallel
                logger.info(
                    "[orchestrator] Executing %d nodes in parallel: %s",
                    len(executable), [nid[:8] for nid in executable],
                )

                tasks = [
                    self._execute_node(
                        nid, graph, component_map, base_context, artifacts, node_results,
                        on_node_start, on_node_complete,
                    )
                    for nid in executable
                ]
                results = await asyncio.gather(*tasks, return_exceptions=True)

                # Check for failures
                for i, r in enumerate(results):
                    if isinstance(r, Exception):
                        node_id = executable[i]
                        node_results[node_id] = ComponentResult.failed(f"Unexpected error: {r}")
                        total_duration = int((time.perf_counter() - start_time) * 1000)
                        return OrchestrationResult(
                            status="failed",
                            node_results=node_results,
                            total_duration_ms=total_duration,
                            failed_node_id=node_id,
                            error=str(r),
                        )
                    if r and r.is_failed:
                        total_duration = int((time.perf_counter() - start_time) * 1000)
                        return OrchestrationResult(
                            status="failed",
                            node_results=node_results,
                            total_duration_ms=total_duration,
                            failed_node_id=executable[i],
                            error=r.error,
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

        # Gather upstream artifacts (branch-aware for reroute nodes)
        input_artifacts = self._gather_input_artifacts(
            node_id, graph, artifacts, node_results
        )

        # Resolve pre_filter from upstream reroute pass-through nodes
        pre_filter = self._resolve_pre_filter(node_id, graph, node_results)

        # Apply pre_filter: materialize filtered input before execution
        # This ensures ALL downstream components automatically get filtered data
        # without needing individual changes.
        if pre_filter and input_artifacts:
            input_artifacts = self._apply_pre_filter_to_artifacts(
                input_artifacts, pre_filter, node_id, base_context
            )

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
            pre_filter=pre_filter,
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

    async def _execute_node(
        self,
        node_id: str,
        graph: PipelineGraph,
        component_map: dict[str, PipelineComponent],
        base_context: ComponentExecutionContext,
        artifacts: dict[str, list[str]],
        node_results: dict[str, ComponentResult],
        on_node_start: Optional[Any] = None,
        on_node_complete: Optional[Any] = None,
    ) -> ComponentResult:
        """Execute a single node. Used by both sequential and parallel paths."""
        node_def = graph.nodes_by_id.get(node_id, {})
        node_type = node_def.get("type", "")

        # Resolve component
        persisted = component_map.get(node_id)
        node_cfg = node_def.get("config", {}) or {}
        node_data_cfg = node_def.get("data", {}).get("config", {}) or {}
        comp_cfg = (persisted.config or {}) if persisted else {}
        merged_config = {**comp_cfg, **node_data_cfg, **node_cfg}

        resolved_type = self._resolve_node_type(node_type, merged_config, persisted)

        try:
            component = build_component(resolved_type)
        except ValueError as e:
            result = ComponentResult.failed(f"Component '{resolved_type}' not registered: {e}")
            node_results[node_id] = result
            return result

        merged_config["node_id"] = node_id

        # Gather input artifacts from upstream (branch-aware for reroute nodes)
        input_artifacts = self._gather_input_artifacts(
            node_id, graph, artifacts, node_results
        )

        # Resolve pre_filter from upstream reroute pass-through nodes
        pre_filter = self._resolve_pre_filter(node_id, graph, node_results)

        # Apply pre_filter: materialize filtered input before execution
        if pre_filter and input_artifacts:
            input_artifacts = self._apply_pre_filter_to_artifacts(
                input_artifacts, pre_filter, node_id, base_context
            )

        # Build context
        node_name = self._resolve_node_name(node_def, persisted)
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
            node_name=node_name,
            pre_filter=pre_filter,
        )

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
                f"Component '{resolved_type}' has not implemented execute()."
            )
        except Exception as e:
            result = ComponentResult.failed(f"Unexpected error: {e}")
            logger.exception("[orchestrator] node=%s — execute() raised", node_id[:8])

        node_results[node_id] = result

        if on_node_complete:
            on_node_complete(node_id, node_name, result)

        if result.is_failed:
            logger.error("[orchestrator] node=%s FAILED: %s", node_id[:8], result.error)
        else:
            if result.output_artifacts:
                artifacts[node_id] = result.output_artifacts
            logger.info(
                "[orchestrator] node=%s completed — outputs=%d",
                node_id[:8], len(result.output_artifacts),
            )

        return result

    @staticmethod
    def _gather_input_artifacts(
        node_id: str,
        graph: PipelineGraph,
        artifacts: dict[str, list[str]],
        node_results: dict[str, ComponentResult],
    ) -> list[str]:
        """
        Gather input artifacts for a node, respecting reroute pass-through routing.

        For standard upstream nodes, all output artifacts are passed through.
        For reroute (pass-through) upstream nodes, the same upstream artifact is
        passed to all downstream nodes — the condition filtering is handled via
        pre_filter on the execution context, not via separate artifacts.

        Legacy support: For old-style reroute nodes with branch_artifacts metadata,
        falls back to branch-specific artifact routing via sourceHandle.
        """
        input_artifacts: list[str] = []
        incoming_connections = graph.get_incoming_connections(node_id)

        if not incoming_connections:
            # Fallback: use simple upstream ID lookup (for nodes with no connections info)
            upstream_ids = graph.get_upstream_ids(node_id)
            for uid in upstream_ids:
                input_artifacts.extend(artifacts.get(uid, []))
            return input_artifacts

        for conn in incoming_connections:
            src_id = (
                conn.get("source")
                or conn.get("source_node")
                or conn.get("sourceNodeId", "")
            )
            if not src_id:
                continue

            source_handle = (
                conn.get("sourceHandle")
                or conn.get("source_handle")
                or "right"
            )

            # Check if the upstream node has routing metadata
            upstream_result = node_results.get(src_id)
            branch_artifacts = None
            is_reroute_passthrough = False

            if upstream_result and upstream_result.metadata:
                branch_artifacts = upstream_result.metadata.get("branch_artifacts")
                is_reroute_passthrough = upstream_result.metadata.get("is_reroute_passthrough", False)

            logger.debug(
                "[gather_input] node=%s <- src=%s source_handle=%s is_passthrough=%s artifacts_keys=%s",
                node_id[:8], src_id[:8], source_handle,
                is_reroute_passthrough,
                list(artifacts.keys())[:5],
            )

            if is_reroute_passthrough:
                # New pass-through reroute: pass the same artifact to all downstream nodes
                # (the orchestrator will attach pre_filter separately)
                input_artifacts.extend(artifacts.get(src_id, []))
            elif branch_artifacts and source_handle != "right":
                # Legacy branch-aware connection (old-style reroute with per-branch files)
                branch_artifact = branch_artifacts.get(source_handle)
                if branch_artifact:
                    input_artifacts.append(branch_artifact)
                else:
                    logger.warning(
                        "[orchestrator] node=%s: upstream %s has no artifact for "
                        "branch handle '%s', skipping",
                        node_id[:8], src_id[:8], source_handle,
                    )
            else:
                # Standard connection — pass all artifacts from upstream node
                input_artifacts.extend(artifacts.get(src_id, []))

        return input_artifacts

    @staticmethod
    def _resolve_pre_filter(
        node_id: str,
        graph: PipelineGraph,
        node_results: dict[str, ComponentResult],
    ) -> dict[str, Any] | None:
        """
        Check if this node is downstream of a reroute pass-through node and
        resolve the pre_filter condition that should be applied.

        Returns the pre_filter dict or None if no reroute upstream applies.
        """
        from app.services.pipelines.components.kinds.logic.reroute import RerouteComponent

        incoming_connections = graph.get_incoming_connections(node_id)
        if not incoming_connections:
            return None

        for conn in incoming_connections:
            src_id = (
                conn.get("source")
                or conn.get("source_node")
                or conn.get("sourceNodeId", "")
            )
            if not src_id:
                continue

            upstream_result = node_results.get(src_id)
            if not upstream_result or not upstream_result.metadata:
                continue

            if not upstream_result.metadata.get("is_reroute_passthrough"):
                continue

            # This upstream is a reroute pass-through node
            branch_conditions = upstream_result.metadata.get("branch_conditions", {})
            branch_config = branch_conditions.get(node_id)

            logger.info(
                "[resolve_pre_filter] node=%s upstream_reroute=%s "
                "branch_conditions_keys=%s looking_for=%s found=%s",
                node_id[:8], src_id[:8],
                list(branch_conditions.keys()),
                node_id,
                branch_config is not None,
            )

            if not branch_config:
                # This downstream node has no condition assigned — pass all data
                continue

            conditions = branch_config.get("conditions", [])
            combinator = branch_config.get("combinator", "and")
            is_else = branch_config.get("is_else", False)
            negate_branches = branch_config.get("negate_branches", [])

            # Build SQL WHERE clause
            if is_else and negate_branches:
                sql_where = RerouteComponent.build_else_sql_where(negate_branches)
            elif conditions:
                sql_where = RerouteComponent.build_sql_where(conditions, combinator)
            else:
                sql_where = ""

            if sql_where:
                return {
                    "conditions": conditions,
                    "combinator": combinator,
                    "sql_where": sql_where,
                    "is_else": is_else,
                    "negate_branches": negate_branches,
                    "branch_label": branch_config.get("branch_label", ""),
                }

        return None

    @staticmethod
    def _apply_pre_filter_to_artifacts(
        input_artifacts: list[str],
        pre_filter: dict[str, Any],
        node_id: str,
        base_context: "ComponentExecutionContext",
    ) -> list[str]:
        """
        Apply the reroute pre_filter to input artifacts before execution.

        For parquet files: reads, filters, writes a new filtered parquet file.
        For table_ref:: artifacts: wraps the reference in a subquery with WHERE clause.

        This ensures ALL downstream components automatically receive filtered data
        without needing individual component modifications.
        """
        from app.pipeline.pre_filter import apply_pre_filter_parquet, apply_pre_filter_sql

        filtered_artifacts = []
        logger.info(
            "[orchestrator] _apply_pre_filter: node=%s artifacts=%d pre_filter_keys=%s sql_where=%s",
            node_id[:8], len(input_artifacts),
            list(pre_filter.keys()) if pre_filter else None,
            (pre_filter.get("sql_where", ""))[:80] if pre_filter else "",
        )
        for artifact in input_artifacts:
            if artifact.startswith("table_ref::"):
                # SQL path: wrap the table reference with a WHERE subquery
                source_ref = artifact.replace("table_ref::", "")
                filtered_ref = apply_pre_filter_sql(source_ref, pre_filter)
                filtered_artifacts.append(f"table_ref::{filtered_ref}")
            else:
                # Parquet path: read, filter, write a new file
                import os
                if not os.path.exists(artifact):
                    filtered_artifacts.append(artifact)
                    continue

                try:
                    import polars as pl
                    df = pl.read_parquet(artifact)
                    filtered_df = apply_pre_filter_parquet(df, pre_filter)

                    # Write filtered data to a new file
                    safe_node = node_id.replace("-", "_")[:20]
                    run_prefix = (base_context.run_id or "run").replace("-", "")[:8]
                    filtered_path = os.path.join(
                        base_context.intermediate_dir,
                        f"{run_prefix}_{safe_node}_prefiltered.parquet",
                    )
                    filtered_df.write_parquet(filtered_path, compression="snappy")
                    filtered_artifacts.append(filtered_path)

                    logger.info(
                        "[orchestrator] pre_filter applied for node=%s: %d → %d rows",
                        node_id[:8], len(df), len(filtered_df),
                    )
                except Exception as e:
                    logger.warning(
                        "[orchestrator] Failed to apply pre_filter for node=%s, "
                        "passing unfiltered: %s",
                        node_id[:8], e,
                    )
                    filtered_artifacts.append(artifact)

        return filtered_artifacts

    @staticmethod
    def _build_execution_levels(
        sorted_node_ids: list[str],
        graph: PipelineGraph,
    ) -> list[list[str]]:
        """
        Group topologically sorted nodes into execution levels.

        Nodes at the same level have all their upstream dependencies in previous levels,
        meaning they can execute in parallel.

        Returns list of levels, each level is a list of node_ids that can run concurrently.
        """
        node_to_level: dict[str, int] = {}
        levels: list[list[str]] = []

        for node_id in sorted_node_ids:
            upstream_ids = graph.get_upstream_ids(node_id)

            if not upstream_ids:
                # No dependencies — level 0
                level = 0
            else:
                # Level = max(upstream levels) + 1
                max_upstream_level = 0
                for uid in upstream_ids:
                    if uid in node_to_level:
                        max_upstream_level = max(max_upstream_level, node_to_level[uid])
                level = max_upstream_level + 1

            node_to_level[node_id] = level

            # Ensure levels list is long enough
            while len(levels) <= level:
                levels.append([])
            levels[level].append(node_id)

        return levels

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

        # Custom nodes — check action first, then subtype as fallback
        if raw_type == "custom":
            action = (
                config.get("action")
                or config.get("subtype")
                or ""
            )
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

        # Logic nodes — resolve bare type to "logic:{type}" prefix
        if raw_type in ("reroute", "retry", "state-table-iterator"):
            return f"logic:{raw_type}"

        # Logic category nodes — resolve subtype
        if raw_type == "logic":
            subtype = config.get("subtype") or ""
            if subtype:
                return f"logic:{subtype}"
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
