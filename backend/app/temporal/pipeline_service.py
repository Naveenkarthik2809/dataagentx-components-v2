"""
TemporalPipelineService — bridges the FastAPI API layer with Temporal workflows.

Like the ref-project's CDCService:
- start_pipeline_execution(): Creates TransferRun, resolves config, starts workflow, returns immediately
- get_workflow_logs(): Queries running workflow for real-time logs
- get_workflow_progress(): Queries running workflow for progress
- get_workflow_status(): Describes workflow execution state
- cancel_workflow(): Signals workflow to stop
"""

from __future__ import annotations

import logging
import time
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from temporalio.client import WorkflowExecutionStatus

from app.models.data import TransferRun
from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.services.pipelines.code_merger import CodeMergerService
from app.services.pipelines.concurrency import ConcurrencyController
from app.services.runtimes.factory import get_runtime_provider
from app.temporal.client import get_temporal_client
from app.temporal.schemas import ExtractionParams, ExtractionResult
from app.temporal.task_queues import PIPELINE_EXTRACTION_QUEUE
from app.temporal.workflows.pipeline_extraction import PipelineExtractionWorkflow

logger = logging.getLogger(__name__)

STAGE_NAME_TEMPLATE = "pipeline_{pipeline_id}_extract"


class TemporalPipelineService:
    """Service for managing pipeline execution via Temporal workflows."""

    async def start_pipeline_execution(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        actor_id: UUID,
    ) -> dict[str, Any]:
        """
        Full pipeline execution entry point.

        1. Concurrency check
        2. Create TransferRun (status=running)
        3. Resolve pipeline nodes, runtime, source connections
        4. Start Temporal workflow (fire-and-forget)
        5. Return immediately with run_id + workflow_id

        The workflow handles everything else asynchronously.
        """
        # ─── 1. Concurrency check (auto-cleans stale runs) ─────────────────
        concurrency = ConcurrencyController()
        concurrency.check_can_execute(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            force=True,  # Temporal handles idempotency; always allow start
        )

        # ─── 2. Create TransferRun ───────────────────────────────────────
        transfer_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="pipeline",
            runner_id=pipeline_id,
            status="running",
            mode="run",
            triggered_by="manual",
            started_at=datetime.now(timezone.utc),
            metrics={},
            tasks=[],
        )
        db.add(transfer_run)
        db.flush()

        # ─── 3. Resolve pipeline config ──────────────────────────────────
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
            raise HTTPException(status_code=404, detail="Pipeline not found")

        # Resolve runtime
        from app.services.pipelines.execution_orchestrator import ExecutionOrchestrator
        from app.services.pipelines.code_merger import CodeMergerService
        from app.services.runtimes.session_pool import SessionPoolManager

        orchestrator = ExecutionOrchestrator(
            code_merger=CodeMergerService(),
            session_pool=SessionPoolManager(),
            concurrency_controller=concurrency,
        )
        runtime = orchestrator._resolve_runtime(db, pipeline_id, workspace_id)

        # Get active draft and nodes
        active_draft = pipeline.drafts[-1] if pipeline.drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        print(f"[EXEC DEBUG] Pipeline {str(pipeline_id)[:8]}: drafts count={len(pipeline.drafts or [])}, nodes={len(nodes)}, node_types={[(n.get('id','?')[:8], n.get('type','?')) for n in nodes]}")

        # Fetch ALL components for this pipeline (source of truth for execution)
        all_node_ids = [n["id"] for n in nodes if n.get("type") != "start"]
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

        print(f"[EXEC DEBUG] Pipeline {str(pipeline_id)[:8]}: components={len(components)}, comp_node_ids={[c.node_id for c in components]}")

        # Find source nodes: a node is a source if its component has connection_id
        # This is more reliable than checking draft node type (which may be stale)
        source_nodes = []
        sql_nodes = []

        # First: check components directly (most reliable)
        source_node_ids = set()
        for comp in components:
            if comp.config and (comp.config.get("connection_id") or comp.config.get("connectionId")):
                source_node_ids.add(comp.node_id)

        for node in nodes:
            node_type = node.get("type", "")
            if node_type == "start":
                continue
            node_id = node.get("id", "")
            if node_id in source_node_ids:
                source_nodes.append(node)
            elif node_type in ("source", "source-table") or node.get("base_type", "").startswith("source-table"):
                source_nodes.append(node)
                source_node_ids.add(node_id)
            else:
                # Check draft node config as fallback
                node_config = node.get("config", {})
                if node_config.get("connectionId") or node_config.get("connection_id") or node_config.get("connector"):
                    source_nodes.append(node)
                    source_node_ids.add(node_id)
                else:
                    sql_nodes.append(node)

        # If draft has no nodes but components exist, create synthetic nodes from components
        if not source_nodes and source_node_ids:
            for comp in components:
                if comp.node_id in source_node_ids:
                    source_nodes.append({"id": comp.node_id, "type": "source-table", "config": comp.config or {}})

        print(f"[EXEC DEBUG] Pipeline {str(pipeline_id)[:8]}: FINAL source_nodes={len(source_nodes)}, sql_nodes={len(sql_nodes)}, source_ids={list(source_node_ids)}")

        # ─── 4. Build workflow params ─────────────────────────────────────
        # Resolve source connections for source nodes
        source_node_configs = []
        for node in source_nodes:
            component = component_map.get(node["id"])

            # Merge config: draft node config (latest from UI) takes priority
            # over the persisted component config
            draft_node_cfg = node.get("config") or {}
            component_cfg = component.config if (component and component.config) else {}
            cfg = {**component_cfg, **draft_node_cfg}

            if not cfg:
                continue

            # Support both camelCase (frontend) and snake_case keys
            connection_id = cfg.get("connection_id") or cfg.get("connectionId")
            if not connection_id:
                continue

            # Resolve source credentials
            source_config, connector_type = self._resolve_source(
                db, UUID(connection_id), workspace_id
            )

            stage_name = cfg.get(
                "stage_name",
                STAGE_NAME_TEMPLATE.format(pipeline_id=str(pipeline_id)[:8]),
            )

            # Resolve target table: prefer explicit target_table, fall back to
            # building from targetDatabase.targetSchema.targetTable (frontend format)
            target_table = cfg.get("target_table") or cfg.get("targetTable", "")
            target_database = cfg.get("target_database") or cfg.get("targetDatabase", "")
            target_schema = cfg.get("target_schema") or cfg.get("targetSchema", "")
            if target_database and target_schema and target_table and "." not in target_table:
                target_table = f"{target_database}.{target_schema}.{target_table}"

            # Resolve table_name from selectedTables if not directly set
            table_name = cfg.get("table_name")
            if not table_name:
                selected_tables = cfg.get("selectedTables") or cfg.get("selected_tables") or []
                if selected_tables:
                    # selectedTables is like ["public.departments"] — extract table part
                    table_name = selected_tables[0] if isinstance(selected_tables[0], str) else ""
                else:
                    table_name = ""

            # Parse schema_name from table_name if it contains a dot (e.g. "public.departments")
            schema_name = cfg.get("schema_name") or cfg.get("schemaName", "public")
            if table_name and "." in table_name:
                parts = table_name.split(".", 1)
                schema_name = parts[0]
                table_name = parts[1]

            column_mappings = cfg.get("column_mappings") or cfg.get("columnMappings") or []

            source_node_configs.append({
                "node_id": node["id"],
                "connection_id": connection_id,
                "connector_type": connector_type,
                "source_config": source_config,
                "schema_name": schema_name,
                "table_name": table_name,
                "target_table": target_table,
                "batch_size": cfg.get("batch_size") or cfg.get("batchSize") or 250_000,
                "cursor_column": cfg.get("cursor_column") or cfg.get("cursorColumn") or None,
                "file_format": cfg.get("file_format") or cfg.get("fileFormat") or "parquet",
                "max_retries": cfg.get("max_retries") or cfg.get("maxRetries") or 3,
                "stage_name": stage_name,
                "column_mappings": column_mappings,
            })

        # Collect SQL node code
        sql_node_configs = []
        code_merger = CodeMergerService()
        node_ids = [n["id"] for n in nodes if n.get("type") != "start"]
        edges = []
        for conn in connections:
            source = conn.get("source") or conn.get("source_node")
            target = conn.get("target") or conn.get("target_node")
            if source and target:
                edges.append((source, target))
        sorted_node_ids = code_merger._topological_sort(node_ids, edges)

        for node_id in sorted_node_ids:
            component = component_map.get(node_id)
            if not component:
                continue
            # Skip source nodes (handled above)
            node_def = next((n for n in nodes if n["id"] == node_id), {})
            node_type = node_def.get("type", "")
            base_type = node_def.get("base_type", "")
            if node_type in ("source", "source-table") or base_type.startswith("source-table"):
                continue
            if component.code:
                sql_node_configs.append({
                    "node_id": node_id,
                    "code": component.code,
                })

        # ─── 5. Start Temporal workflow ───────────────────────────────────
        workflow_id = f"pipeline-{str(pipeline_id)[:8]}-run-{str(transfer_run.id)}"

        workflow_params = {
            "pipeline_id": str(pipeline_id),
            "workspace_id": str(workspace_id),
            "transfer_run_id": str(transfer_run.id),
            "runtime_type": runtime.runtime_type,
            "runtime_config": runtime.config,
            "source_nodes": source_node_configs,
            "sql_nodes": sql_node_configs,
            "sorted_node_ids": sorted_node_ids,
        }

        client = await get_temporal_client()

        logger.info(
            "Starting pipeline workflow: workflow_id=%s, sources=%d, sql_nodes=%d",
            workflow_id, len(source_node_configs), len(sql_node_configs),
        )

        handle = await client.start_workflow(
            PipelineExtractionWorkflow.run,
            workflow_params,
            id=workflow_id,
            task_queue=PIPELINE_EXTRACTION_QUEUE,
        )

        # ─── 6. Update TransferRun with workflow info ─────────────────────
        transfer_run.metrics = {
            "workflow_id": workflow_id,
            "execution_mode": "temporal",
            "source_nodes": len(source_node_configs),
            "sql_nodes": len(sql_node_configs),
        }
        flag_modified(transfer_run, "metrics")
        db.flush()

        # ─── 7. Return immediately ───────────────────────────────────────
        return {
            "run_id": str(transfer_run.id),
            "workflow_id": workflow_id,
            "status": "running",
            "pipeline_id": str(pipeline_id),
        }

    # ─── Query Methods (for log streaming) ────────────────────────────────

    async def get_workflow_logs(self, workflow_id: str) -> list[dict[str, Any]]:
        """Query the running workflow for its current log entries."""
        client = await get_temporal_client()
        handle = client.get_workflow_handle(workflow_id)

        try:
            logs = await handle.query(PipelineExtractionWorkflow.get_logs)
            return logs
        except Exception as e:
            logger.warning("Failed to query workflow logs for %s: %s", workflow_id, e)
            return []

    async def get_workflow_progress(self, workflow_id: str) -> dict[str, Any]:
        """Query the running workflow for its current progress."""
        client = await get_temporal_client()
        handle = client.get_workflow_handle(workflow_id)

        try:
            progress = await handle.query(PipelineExtractionWorkflow.get_progress)
            return progress
        except Exception as e:
            logger.warning("Failed to query workflow progress for %s: %s", workflow_id, e)
            return {}

    async def get_workflow_status(self, workflow_id: str) -> dict[str, Any]:
        """Get the current status of a workflow execution."""
        client = await get_temporal_client()
        handle = client.get_workflow_handle(workflow_id)

        try:
            desc = await handle.describe()
            return {
                "workflow_id": workflow_id,
                "status": desc.status.name if desc.status else "UNKNOWN",
                "start_time": desc.start_time.isoformat() if desc.start_time else None,
                "close_time": desc.close_time.isoformat() if desc.close_time else None,
                "is_running": desc.status == WorkflowExecutionStatus.RUNNING,
            }
        except Exception as e:
            logger.warning("Failed to describe workflow %s: %s", workflow_id, e)
            return {
                "workflow_id": workflow_id,
                "status": "NOT_FOUND",
                "is_running": False,
                "error": str(e),
            }

    async def cancel_workflow(self, workflow_id: str) -> dict[str, Any]:
        """Send a cancellation signal to the workflow."""
        client = await get_temporal_client()
        handle = client.get_workflow_handle(workflow_id)

        try:
            await handle.signal(PipelineExtractionWorkflow.cancel_extraction)
            return {"status": "cancel_signalled", "workflow_id": workflow_id}
        except Exception as e:
            logger.error("Failed to cancel workflow %s: %s", workflow_id, e)
            return {"status": "cancel_failed", "error": str(e)}

    # ─── Private Helpers ──────────────────────────────────────────────────

    def _resolve_source(
        self, db: Session, connection_id: UUID, workspace_id: UUID
    ) -> tuple[dict, str]:
        """Resolve source auth_config and connector_type."""
        from app.models.data import DataSource

        record = (
            db.query(DataSource)
            .filter(
                DataSource.id == connection_id,
                DataSource.workspace_id == workspace_id,
                DataSource.deleted_at.is_(None),
            )
            .first()
        )

        if record is None:
            raise HTTPException(
                status_code=404,
                detail=f"Data source {connection_id} not found",
            )

        connector_type = getattr(record, "connector_type", None) or "postgres"
        auth_config = record.auth_config or {}

        return auth_config, connector_type
