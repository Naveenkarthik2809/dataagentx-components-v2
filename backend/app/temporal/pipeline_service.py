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

            # If target_table is still empty, try to resolve from upstream
            # Create Table node in the pipeline (common in orchestration flows:
            # Start → Create Table → Connector → Mapping)
            if not target_table:
                target_table = self._resolve_target_from_upstream(
                    node_id=node["id"],
                    nodes=nodes,
                    connections=connections,
                    component_map=component_map,
                    runtime_config=runtime.config,
                )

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

            # ── Build extraction query from Configure fields ──
            mode = cfg.get("mode", "basic")
            load_type = cfg.get("loadType", "full_load")

            if mode == "advanced":
                # Advanced mode: use raw SQL query directly
                custom_query = cfg.get("sqlQuery", "")
            else:
                # Basic mode: build SELECT from configured fields
                data_selection = cfg.get("dataSelection", "")
                data_source_filter = cfg.get("dataSourceFilter", "")
                combine_filters = cfg.get("combineFilters", "and")
                row_limit = cfg.get("rowLimit", "")

                # SELECT clause
                select_cols = data_selection if data_selection else "*"

                # FROM clause (already resolved as schema_name.table_name)
                from_table = f"{schema_name}.{table_name}" if schema_name and table_name else table_name

                # WHERE clause
                where_clause = ""
                if data_source_filter:
                    where_clause = f" WHERE {data_source_filter}"

                # LIMIT clause
                limit_clause = ""
                if row_limit:
                    limit_clause = f" LIMIT {row_limit}"

                custom_query = f"SELECT {select_cols} FROM {from_table}{where_clause}{limit_clause}"

            # For incremental loads, cursor handling is done by the extraction activity
            # The custom_query provides the base query; cursor conditions are appended at runtime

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
                "custom_query": custom_query,
                "load_type": load_type,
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
            # Skip mapping nodes — they need special handling after source
            # extraction completes (they need the stage_name from the source result)
            node_data = node_def.get("data", {})
            node_type_from_data = node_data.get("node_type", "") or node_type
            if node_type_from_data in ("mapping",):
                continue
            # Also skip nodes that have mappingConfig in their component config
            # (these are mapping nodes regardless of their draft node type)
            if component and component.config and component.config.get("mappingConfig"):
                continue
            if component.code:
                sql_node_configs.append({
                    "node_id": node_id,
                    "code": component.code,
                })

        # Collect mapping node configs (need stage_name from source extraction)
        mapping_node_configs = []
        for node_id in sorted_node_ids:
            node_def = next((n for n in nodes if n["id"] == node_id), {})
            node_data = node_def.get("data", {})
            node_type_from_data = node_data.get("node_type", "") or node_def.get("type", "")

            # Detect mapping nodes by: explicit node_type OR component has mappingConfig
            component = component_map.get(node_id)
            is_mapping = node_type_from_data == "mapping"
            if not is_mapping and component and component.config:
                is_mapping = bool(component.config.get("mappingConfig"))

            if is_mapping:
                component = component_map.get(node_id)
                # Get mapping config from component or node data
                cfg = {}
                if component and component.config:
                    cfg = component.config
                node_cfg = node_def.get("config", {}) or node_data.get("config", {})
                cfg = {**cfg, **node_cfg}

                target_database = cfg.get("targetDatabase", "") or cfg.get("target_database", "")
                target_schema = cfg.get("targetSchema", "") or cfg.get("target_schema", "")
                target_table_name = cfg.get("targetTable", "") or cfg.get("target_table", "")

                # Build fully qualified target table
                if target_database and target_schema and target_table_name:
                    full_target = f"{target_database}.{target_schema}.{target_table_name}"
                elif target_schema and target_table_name:
                    full_target = f"{target_schema}.{target_table_name}"
                else:
                    full_target = target_table_name

                mapping_config = cfg.get("mappingConfig", {}) or {}
                mappings = mapping_config.get("mappings", [])

                # Resolve source table from node config fields
                # The mapping node stores sourceSchemaName + sourceTableName flat on config
                source_schema_name = cfg.get("sourceSchemaName", "") or cfg.get("sourceSchema", "") or mapping_config.get("sourceSchema", "")
                source_table_name = cfg.get("sourceTableName", "") or cfg.get("sourceTable", "")
                source_database = cfg.get("sourceDatabase", "") or cfg.get("source_database", "")

                # If no explicit source database, use the runtime's database
                if not source_database and runtime and runtime.config:
                    source_database = runtime.config.get("database", "")

                # Helper: quote identifier if it contains spaces or special chars
                def _quote_id(name: str) -> str:
                    if not name:
                        return name
                    if " " in name or any(c in name for c in ".-!@#$%"):
                        return f'"{name}"'
                    return name

                # Build fully qualified source table with proper quoting
                quoted_schema = _quote_id(source_schema_name)
                quoted_table = _quote_id(source_table_name)
                if source_database and source_schema_name and source_table_name:
                    full_source = f"{source_database}.{quoted_schema}.{quoted_table}"
                elif source_schema_name and source_table_name:
                    full_source = f"{quoted_schema}.{quoted_table}"
                elif source_table_name:
                    full_source = quoted_table
                else:
                    # Fallback: look for upstream table-input node's table reference
                    full_source = ""
                    for conn in connections:
                        conn_target = conn.get("target") or conn.get("target_node") or conn.get("targetNodeId", "")
                        conn_source = conn.get("source") or conn.get("source_node") or conn.get("sourceNodeId", "")
                        if conn_target == node_id and conn_source:
                            upstream_node = next((n for n in nodes if n["id"] == conn_source), {})
                            upstream_type = upstream_node.get("type", "")
                            if upstream_type in ("table-input", "multi-table-input"):
                                upstream_cfg = upstream_node.get("config", {})
                                upstream_comp = component_map.get(conn_source)
                                if upstream_comp and upstream_comp.config:
                                    upstream_cfg = {**upstream_comp.config, **upstream_cfg}
                                u_db = upstream_cfg.get("database", "")
                                u_schema = upstream_cfg.get("schema", "")
                                u_table = upstream_cfg.get("table", "")
                                if u_db and u_schema and u_table:
                                    full_source = f"{u_db}.{u_schema}.{u_table}"
                                elif u_schema and u_table:
                                    full_source = f"{u_schema}.{u_table}"
                                elif u_table:
                                    full_source = u_table
                            break

                logger.info(
                    "Mapping node %s: source_table=%s, target_table=%s, mappings=%d",
                    node_id[:8], full_source, full_target, len(mappings),
                )

                mapping_node_configs.append({
                    "node_id": node_id,
                    "target_table": full_target,
                    "source_table": full_source,
                    "column_mappings": mappings,
                })

        # Collect run-transformation node configs — load the referenced
        # transformation pipeline's components and add them as SQL nodes
        # to execute after the mapping step
        transformation_sql_nodes = []
        for node_id in sorted_node_ids:
            node_def = next((n for n in nodes if n["id"] == node_id), {})
            node_data = node_def.get("data", {})
            node_type_from_data = node_data.get("node_type", "") or node_def.get("type", "")

            # Detect run-transformation nodes
            component = component_map.get(node_id)
            is_run_transform = node_type_from_data == "run-transformation"
            if not is_run_transform and component and component.config:
                is_run_transform = bool(component.config.get("transformationPipelineId"))

            if is_run_transform:
                # Get the referenced transformation pipeline ID
                cfg = {}
                if component and component.config:
                    cfg = component.config
                node_cfg = node_def.get("config", {}) or node_data.get("config", {})
                cfg = {**cfg, **node_cfg}

                transform_pipeline_id = cfg.get("transformationPipelineId", "")
                if not transform_pipeline_id:
                    continue

                # Load the referenced transformation pipeline and its components
                try:
                    transform_pipeline = (
                        db.query(Pipeline)
                        .filter(
                            Pipeline.id == UUID(transform_pipeline_id),
                            Pipeline.workspace_id == workspace_id,
                            Pipeline.deleted_at.is_(None),
                        )
                        .first()
                    )
                    if not transform_pipeline:
                        logger.warning(
                            "Run Transformation: referenced pipeline %s not found",
                            transform_pipeline_id,
                        )
                        continue

                    # Get the transformation pipeline's components
                    transform_components = (
                        db.query(PipelineComponent)
                        .filter(
                            PipelineComponent.pipeline_id == transform_pipeline.id,
                            PipelineComponent.workspace_id == workspace_id,
                            PipelineComponent.deleted_at.is_(None),
                        )
                        .all()
                    )

                    # Get the transformation pipeline's draft for topological ordering
                    transform_draft = transform_pipeline.drafts[-1] if transform_pipeline.drafts else {}
                    transform_nodes = transform_draft.get("nodes", [])
                    transform_connections = transform_draft.get("connections", [])

                    # Build topological order for the transformation pipeline
                    transform_node_ids = [n["id"] for n in transform_nodes if n.get("type") != "start"]
                    transform_edges = []
                    for conn in transform_connections:
                        src = conn.get("source") or conn.get("source_node")
                        tgt = conn.get("target") or conn.get("target_node")
                        if src and tgt:
                            transform_edges.append((src, tgt))

                    transform_sorted = code_merger._topological_sort(transform_node_ids, transform_edges)
                    transform_comp_map = {c.node_id: c for c in transform_components}

                    # Helper: quote identifier if it contains spaces or special chars
                    def _quote_transform_id(name: str) -> str:
                        if not name:
                            return name
                        if " " in name or any(c in name for c in ".-!@#$%"):
                            return f'"{name}"'
                        return name

                    # Identify bridge node types in the transformation pipeline
                    BRIDGE_INPUT_TYPES = ("table-input", "multi-table-input")
                    BRIDGE_OUTPUT_TYPES = ("table-output", "rewrite-table", "table-update")
                    BRIDGE_TYPES = BRIDGE_INPUT_TYPES + BRIDGE_OUTPUT_TYPES

                    # Build a type lookup for transformation pipeline nodes
                    transform_node_type_map = {
                        n["id"]: n.get("type", "") for n in transform_nodes
                    }

                    # ── 1. Resolve source table from Table Input bridge node ──
                    source_table_ref = ""
                    for t_node in transform_nodes:
                        t_type = t_node.get("type", "")
                        if t_type in BRIDGE_INPUT_TYPES:
                            t_cfg = t_node.get("config", {})
                            # Also check the component config for this node
                            t_comp_cfg = transform_comp_map.get(t_node["id"])
                            if t_comp_cfg and t_comp_cfg.config:
                                t_cfg = {**t_comp_cfg.config, **t_cfg}
                            t_db = t_cfg.get("database", "")
                            t_schema = t_cfg.get("schema", "")
                            t_table = t_cfg.get("table", "")
                            # Quote identifiers with spaces
                            t_schema_q = _quote_transform_id(t_schema)
                            t_table_q = _quote_transform_id(t_table)
                            if t_db and t_schema and t_table:
                                source_table_ref = f"{t_db}.{t_schema_q}.{t_table_q}"
                            elif t_schema and t_table:
                                source_table_ref = f"{t_schema_q}.{t_table_q}"
                            elif t_table:
                                source_table_ref = t_table_q
                            break

                    # ── 2. Resolve target table from Table Output bridge node ──
                    target_table_ref = ""
                    output_write_mode = "append"
                    output_node_type = ""
                    for t_node in transform_nodes:
                        t_type = t_node.get("type", "")
                        if t_type in BRIDGE_OUTPUT_TYPES:
                            output_node_type = t_type
                            t_cfg = t_node.get("config", {})
                            t_comp_cfg = transform_comp_map.get(t_node["id"])
                            if t_comp_cfg and t_comp_cfg.config:
                                t_cfg = {**t_comp_cfg.config, **t_cfg}
                            t_db = t_cfg.get("database", "")
                            t_schema = t_cfg.get("schema", "")
                            t_table = t_cfg.get("table", "")
                            output_write_mode = t_cfg.get("writeMode", "append")
                            # Quote identifiers with spaces
                            t_schema_q = _quote_transform_id(t_schema)
                            t_table_q = _quote_transform_id(t_table)
                            if t_db and t_schema and t_table:
                                target_table_ref = f"{t_db}.{t_schema_q}.{t_table_q}"
                            elif t_schema and t_table:
                                target_table_ref = f"{t_schema_q}.{t_table_q}"
                            elif t_table:
                                target_table_ref = t_table_q
                            break

                    # ── 3. Add transform SQL nodes (skip bridge & start nodes) ──
                    SKIP_TYPES = BRIDGE_TYPES + ("start", "mapping")
                    for t_node_id in transform_sorted:
                        # Skip bridge nodes — they are metadata only
                        t_node_type = transform_node_type_map.get(t_node_id, "")
                        if t_node_type in SKIP_TYPES:
                            continue

                        # Also skip mapping nodes identified by component config
                        t_comp_check = transform_comp_map.get(t_node_id)
                        if t_comp_check and t_comp_check.config and t_comp_check.config.get("mappingConfig"):
                            continue

                        t_comp = transform_comp_map.get(t_node_id)
                        if not t_comp or not t_comp.code:
                            continue
                        # Skip nodes with unresolved template placeholders
                        if "{{" in t_comp.code:
                            continue

                        # Resolve `source_data` references: replace with the actual
                        # table from the Table Input node in the transformation pipeline
                        resolved_code = t_comp.code
                        if "source_data" in resolved_code and source_table_ref:
                            resolved_code = resolved_code.replace("source_data", source_table_ref)

                        transformation_sql_nodes.append({
                            "node_id": f"{node_id}::{t_node_id}",
                            "code": resolved_code,
                        })

                    # ── 4. Generate final SQL for Table Output node ──
                    if target_table_ref and source_table_ref:
                        if output_node_type == "rewrite-table":
                            # Single statement — CREATE OR REPLACE TABLE AS SELECT
                            transformation_sql_nodes.append({
                                "node_id": f"{node_id}::table-output",
                                "code": (
                                    f"CREATE OR REPLACE TABLE {target_table_ref} "
                                    f"AS SELECT * FROM {source_table_ref};"
                                ),
                            })
                        else:
                            # table-output or table-update: two separate statements
                            # Step 1: Create target table if it doesn't exist
                            transformation_sql_nodes.append({
                                "node_id": f"{node_id}::table-output-create",
                                "code": (
                                    f"CREATE TABLE IF NOT EXISTS {target_table_ref} "
                                    f"AS SELECT * FROM {source_table_ref} WHERE 1=0;"
                                ),
                            })
                            # Step 2: Insert data into target table
                            transformation_sql_nodes.append({
                                "node_id": f"{node_id}::table-output-insert",
                                "code": (
                                    f"INSERT INTO {target_table_ref} "
                                    f"SELECT * FROM {source_table_ref};"
                                ),
                            })

                    logger.info(
                        "Run Transformation: loaded %d SQL nodes from pipeline %s",
                        len(transformation_sql_nodes),
                        transform_pipeline_id[:8],
                    )
                except Exception as e:
                    logger.error(
                        "Run Transformation: failed to load pipeline %s: %s",
                        transform_pipeline_id,
                        str(e),
                    )

        # Append transformation SQL nodes after the main SQL nodes
        sql_node_configs.extend(transformation_sql_nodes)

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
            "mapping_nodes": mapping_node_configs,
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

    def _resolve_target_from_upstream(
        self,
        node_id: str,
        nodes: list[dict],
        connections: list[dict],
        component_map: dict,
        runtime_config: dict,
    ) -> str:
        """Resolve target_table from upstream Create Table node in the pipeline.

        In orchestration pipelines, the flow is typically:
        Start → Create Table → Connector → Mapping

        The Create Table node defines the target table that the connector should
        load data into. This method walks upstream connections to find a
        create-table node and extracts the target table reference from its config.

        Falls back to building a default target from the runtime config if no
        upstream Create Table node is found.

        Args:
            node_id: The current source node's ID.
            nodes: All nodes from the pipeline draft.
            connections: All connections from the pipeline draft.
            component_map: Map of node_id → PipelineComponent.
            runtime_config: Workspace runtime configuration dict.

        Returns:
            Fully qualified target table reference, or empty string if unresolvable.
        """
        # Build a reverse adjacency map: node_id → list of upstream node_ids
        upstream_map: dict[str, list[str]] = {}
        for conn in connections:
            source = conn.get("source") or conn.get("source_node", "")
            target = conn.get("target") or conn.get("target_node", "")
            if source and target:
                upstream_map.setdefault(target, []).append(source)

        # Build node lookup
        nodes_by_id = {n["id"]: n for n in nodes}

        # Walk upstream from the current node to find a create-table node
        visited = set()
        queue = upstream_map.get(node_id, [])

        while queue:
            upstream_id = queue.pop(0)
            if upstream_id in visited:
                continue
            visited.add(upstream_id)

            upstream_node = nodes_by_id.get(upstream_id, {})
            upstream_type = upstream_node.get("type", "")
            upstream_data = upstream_node.get("data", {})
            upstream_node_type = upstream_data.get("node_type", "") or upstream_type

            if upstream_node_type in ("create-table", "createTable"):
                # Found a Create Table node — extract target table from its config
                upstream_cfg = upstream_node.get("config", {}) or upstream_data.get("config", {})

                # Also check the component config
                upstream_comp = component_map.get(upstream_id)
                if upstream_comp and upstream_comp.config:
                    upstream_cfg = {**upstream_comp.config, **upstream_cfg}

                table_name = (
                    upstream_cfg.get("table") or
                    upstream_cfg.get("tableName") or
                    upstream_cfg.get("target_table") or
                    upstream_cfg.get("targetTable") or
                    ""
                )
                database = (
                    upstream_cfg.get("database") or
                    upstream_cfg.get("targetDatabase") or
                    runtime_config.get("database", "")
                )
                schema = (
                    upstream_cfg.get("schema") or
                    upstream_cfg.get("targetSchema") or
                    runtime_config.get("schema", "PUBLIC")
                )

                if table_name:
                    if "." in table_name:
                        return table_name  # Already fully qualified
                    if database and schema:
                        return f"{database}.{schema}.{table_name}"
                    elif schema:
                        return f"{schema}.{table_name}"
                    return table_name

            # Continue walking upstream
            queue.extend(upstream_map.get(upstream_id, []))

        return ""
