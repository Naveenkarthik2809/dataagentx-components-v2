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
from datetime import datetime, timedelta, timezone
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
from app.pipeline.node_handlers._registry import NodeHandlerRegistry  # noqa: F401
from app.pipeline.context import PipelineContext as NewPipelineContext

logger = logging.getLogger(__name__)

STAGE_NAME_TEMPLATE = "pipeline_{pipeline_id}_extract"

# ── SQL stub patterns that must never be executed ─────────────────────────────
_SQL_STUB_MARKERS = frozenset({
    "SELECT 1",
    "-- custom node",
    "-- ddl node",
    "-- sql node",
    "-- transform-pipeline node",
    "-- run-transformation node",
    "transform_pipeline",
})

# ── Snowpark Python call patterns ─────────────────────────────────────────────
_SNOWPARK_CALL_PATTERNS = (
    "df.with_column(", "df.filter(", "df.select(", "df.drop(",
    "df.sort(", "df.join(", "df.agg(", "df.write.",
    "session.table(", "session.sql(", "session.create_dataframe(",
    ".save_as_table(", ".to_pandas()", ".collect()",
    "result = df.", "result=df.",
)


def _is_sql_stub(code: str) -> bool:
    """Return True if `code` is an auto-generated placeholder that should not execute."""
    if not code or not code.strip():
        return True
    return any(marker in code for marker in _SQL_STUB_MARKERS)


def _resolve_node_language(node_cfg: dict, comp_cfg: dict) -> str:
    """
    Return the authoritative code language ('sql' | 'python') for a node.

    Priority: node draft config > component config > default 'sql'.
    Normalises common aliases (Python, py → python; SQL, sql → sql).
    """
    raw = (
        node_cfg.get("codeLanguage") or node_cfg.get("language")
        or comp_cfg.get("codeLanguage") or comp_cfg.get("language")
        or "sql"
    ).lower().strip()
    return "python" if raw in ("python", "py") else "sql"


def _resolve_node_code(
    node_def: dict,
    component: Any,
    expected_language: str = "sql",
) -> str:
    """
    Resolve the executable code for a node with full fallback chain.

    Priority (highest first):
      1. component.config["code"]  — user-typed code saved via the sidebar
      2. node draft config["code"] / config["sql"]
      3. component.code            — auto-generated or file-editor code
                                     (rejected if it's a known SQL stub AND
                                      expected_language is 'python')

    Returns an empty string when no usable code is found.
    """
    node_cfg  = node_def.get("config", {}) if node_def else {}
    comp_cfg  = (component.config or {}) if component else {}

    # 1. User-typed code in component.config (highest fidelity)
    code = (comp_cfg.get("code") or "").strip()
    if code and not _is_sql_stub(code):
        return code

    # 2. Draft node config inline code
    code = (node_cfg.get("code") or node_cfg.get("sql") or "").strip()
    if code and not _is_sql_stub(code):
        return code

    # 3. component.code (files view / auto-generated)
    comp_code = (getattr(component, "code", None) or "").strip()
    if comp_code:
        # Reject SQL stubs when the node is expected to contain Python
        if expected_language == "python" and _is_sql_stub(comp_code):
            return ""
        if not _is_sql_stub(comp_code):
            return comp_code

    return ""


def _is_python_node(node_def: dict, component: Any) -> bool:
    """
    Return True when a node should execute as Python/Snowpark rather than SQL.

    Detects Python by:
      1. Explicit codeLanguage / language field set to 'python'
      2. Saved code contains Snowpark API patterns (df.with_column, etc.)
    """
    node_cfg = node_def.get("config", {}) if node_def else {}
    comp_cfg = (component.config or {}) if component else {}

    if _resolve_node_language(node_cfg, comp_cfg) == "python":
        return True

    # Heuristic: detect Snowpark patterns in any saved code
    for source in (
        comp_cfg.get("code", ""),
        node_cfg.get("code", ""),
        getattr(component, "code", "") or "",
    ):
        if source and any(pat in source for pat in _SNOWPARK_CALL_PATTERNS):
            return True

    return False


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
        # First, verify any "running" TransferRun actually has a live Temporal workflow.
        # If the workflow was terminated externally, clean up the DB record.
        stale_run = (
            db.query(TransferRun)
            .filter(
                TransferRun.runner_type == "pipeline",
                TransferRun.runner_id == pipeline_id,
                TransferRun.workspace_id == workspace_id,
                TransferRun.status == "running",
                TransferRun.deleted_at.is_(None),
            )
            .first()
        )
        if stale_run:
            wf_id = (stale_run.metrics or {}).get("workflow_id")
            if wf_id:
                try:
                    status_info = await self.get_workflow_status(wf_id)
                    if not status_info.get("is_running", True):
                        # Workflow is no longer running — mark DB record as failed
                        stale_run.status = "failed"
                        stale_run.error = f"Workflow terminated externally ({status_info.get('status', 'UNKNOWN')})"
                        stale_run.completed_at = datetime.now(timezone.utc)
                        db.flush()
                        logger.info(
                            "Cleaned up stale TransferRun %s (workflow %s is %s)",
                            stale_run.id, wf_id, status_info.get("status"),
                        )
                except Exception as e:
                    logger.warning("Failed to verify workflow %s status: %s", wf_id, e)

        concurrency = ConcurrencyController()
        concurrency.check_can_execute(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            force=False,  # Prevent duplicate runs — reject if already running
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

        is_dry_run = (transfer_run.mode == "dry_run")
        dry_run_row_limit = 1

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
            # Each field is read with both camelCase (from draft node config) and
            # snake_case (from component config set by the frontend store).
            def _pick(camel: str, snake: str, default: str = "") -> str:
                v = cfg.get(camel) or cfg.get(snake) or default
                return str(v).strip() if v is not None else default

            mode = _pick("mode", "mode", "basic")
            load_type = _pick("loadType", "load_type", "full_load")

            # Always resolve these so they're available as fallback fields
            data_selection     = _pick("dataSelection",    "data_selection")
            data_source_filter = _pick("dataSourceFilter", "data_source_filter")
            row_limit          = _pick("rowLimit",         "row_limit")

            if mode == "advanced":
                custom_query = _pick("sqlQuery", "sql_query")
            else:
                select_cols  = data_selection if data_selection else "*"
                from_table   = f"{schema_name}.{table_name}" if schema_name and table_name else table_name
                where_clause = f" WHERE {data_source_filter}" if data_source_filter else ""
                limit_clause = f" LIMIT {row_limit}" if row_limit else ""
                custom_query = f"SELECT {select_cols} FROM {from_table}{where_clause}{limit_clause}"

            if is_dry_run:
                custom_query = f"SELECT * FROM ({custom_query}) AS __dry_run_limit LIMIT {dry_run_row_limit}"

            logger.info(
                "Source node %s: mode=%s data_source_filter=%r row_limit=%r custom_query=%r",
                str(node.get("id", ""))[:8], mode, data_source_filter, row_limit, custom_query,
            )

            # For incremental loads, cursor handling is done by the extraction activity
            # The custom_query provides the base query; cursor conditions are appended at runtime

            source_node_configs.append({
                "node_id": node["id"],
                "node_name": self._resolve_node_name(node, node.get("type", ""), component),
                "connection_id": connection_id,
                "connector_type": connector_type,
                "source_config": source_config,
                "schema_name": schema_name,
                "table_name": table_name,
                "target_table": target_table,
                "batch_size": cfg.get("batch_size") or cfg.get("batchSize") or 1_000_000,
                "cursor_column": cfg.get("cursor_column") or cfg.get("cursorColumn") or None,
                "file_format": cfg.get("file_format") or cfg.get("fileFormat") or "parquet",
                "max_retries": cfg.get("max_retries") or cfg.get("maxRetries") or 3,
                "stage_name": stage_name,
                "column_mappings": column_mappings,
                "custom_query": custom_query,
                "load_type": load_type,
                # Individual configure fields passed as fallback for the activity
                "data_selection": data_selection,
                "data_source_filter": data_source_filter,
                "row_limit": row_limit,
                "is_dry_run": is_dry_run,
                "dry_run_row_limit": dry_run_row_limit,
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

        # Bridge node types — they are data-flow descriptors, not standalone SQL.
        # Their SQL is only meaningful when chained into a final CTE-based write.
        BRIDGE_INPUT_TYPES = ("table-input", "multi-table-input")
        BRIDGE_OUTPUT_TYPES = ("table-output", "rewrite-table", "table-update")
        BRIDGE_TYPES = BRIDGE_INPUT_TYPES + BRIDGE_OUTPUT_TYPES

        # Track bridge nodes found at the top level of this pipeline
        direct_bridge_input: dict = {}   # {node_id: node_def}
        direct_bridge_output: dict = {}  # {node_id: (node_def, component)}
        # Track run-transformation nodes inlined into the bridge CTE so the
        # run-transformation handler below doesn't execute them a second time
        bridge_inlined_run_transforms: set = set()

        def _quote(name: str) -> str:
            """Quote an identifier to preserve case and handle reserved words.
            Snowflake (and most SQL databases) uppercase unquoted identifiers,
            so we always quote to preserve the configured casing exactly.
            """
            if not name:
                return name
            # Already quoted
            if name.startswith('"') and name.endswith('"'):
                return name
            return f'"{name}"'

        for node_id in sorted_node_ids:
            # Resolve node metadata first — bridge nodes don't need a component record
            node_def = next((n for n in nodes if n["id"] == node_id), {})
            node_type = node_def.get("type", "")
            base_type = node_def.get("base_type", "")
            node_data = node_def.get("data", {})
            node_type_from_data = node_data.get("node_type", "") or node_type

            # Bridge input nodes: register from draft config; component is optional
            if node_type in BRIDGE_INPUT_TYPES:
                direct_bridge_input[node_id] = node_def
                continue

            # Bridge output nodes: register from draft config; component is optional
            if node_type in BRIDGE_OUTPUT_TYPES:
                component = component_map.get(node_id)
                direct_bridge_output[node_id] = (node_def, component)
                continue

            # All remaining nodes require a component record
            component = component_map.get(node_id)
            if not component:
                continue

            # Skip source nodes (handled above)
            if node_type in ("source", "source-table") or base_type.startswith("source-table"):
                continue
            # Skip mapping nodes — they need the stage_name from the source result
            if node_type_from_data in ("mapping",):
                continue
            # Also skip nodes that have mappingConfig in their component config
            if component.config and component.config.get("mappingConfig"):
                continue

            # Detect transform-pipeline / run-transformation nodes — their stub
            # code ("SELECT 1") must NOT be used directly in the bridge CTE;
            # instead inline the sub-pipeline's actual SQL or generate directly.
            is_run_transform = node_type_from_data in ("run-transformation", "transform-pipeline")
            _nd_cfg = {**node_def.get("config", {}), **node_data.get("config", {})}
            if not is_run_transform:
                # Also detect "custom" nodes with action="run-transformation"
                is_run_transform = (
                    node_type_from_data == "custom"
                    and _nd_cfg.get("action") == "run-transformation"
                )
            if not is_run_transform:
                _comp_cfg = component.config if component else {}
                is_run_transform = bool(
                    _nd_cfg.get("transformationPipelineId")
                    or (_comp_cfg or {}).get("transformationPipelineId")
                )

            logger.info(
                "[transform-detect] node=%s type=%r is_run_transform=%s "
                "config_keys=%s comp_code_len=%d",
                node_id[:8], node_type_from_data, is_run_transform,
                list(_nd_cfg.keys()),
                len((component.code or "") if component else ""),
            )

            if is_run_transform:
                cfg = {**(component.config or {}), **_nd_cfg}
                transform_pipeline_id = (
                    cfg.get("transformationPipelineId")
                    or cfg.get("pipelineId")
                    or ""
                )
                logger.info(
                    "[transform-detect] node=%s transform_pipeline_id=%r transform_type=%r",
                    node_id[:8], transform_pipeline_id, cfg.get("transformType"),
                )

                # ── A. No sub-pipeline ID → direct transform node (PII, filter, etc.)
                # Generate SQL directly from the node's own type + config.
                if not transform_pipeline_id:
                    logger.info(
                        "[transform-direct] node=%s type=%r has no sub-pipeline id — "
                        "generating SQL directly from config (transform_type=%r)",
                        node_id[:8], node_type_from_data, cfg.get("transformType"),
                    )
                    try:
                        from app.services.pipelines.code_generator import generate_code as _gen_direct
                        from app.schemas.code_generation import CodeGenerationRequest as _CRDirect
                        _d_label = node_def.get("label", "") or node_type_from_data
                        _d_req   = _CRDirect(
                            node_type=node_type_from_data,
                            node_label=_d_label,
                            config=cfg,
                        )
                        _d_gen  = _gen_direct(_d_req, db)
                        _d_sql  = (_d_gen.get("sql") or "").strip()
                        logger.info(
                            "[transform-direct] node=%s generated SQL len=%d preview=%r",
                            node_id[:8], len(_d_sql), _d_sql[:120],
                        )
                        if _d_sql and "No template" not in _d_sql and "{{" not in _d_sql and "SELECT 1" not in _d_sql:
                            sql_node_configs.append({
                                "node_id": node_id,
                                "node_name": self._resolve_node_name(node_def, node_type_from_data, component),
                                "code": _d_sql,
                                "post_processing": {},
                            })
                            logger.info("[transform-direct] node=%s — SQL inlined ✓", node_id[:8])
                        else:
                            logger.warning(
                                "[transform-direct] node=%s — generated SQL rejected "
                                "(empty/stub/template): %r",
                                node_id[:8], _d_sql[:80],
                            )
                    except Exception as _d_err:
                        logger.warning("[transform-direct] node=%s — code generation failed: %s", node_id[:8], _d_err)
                    bridge_inlined_run_transforms.add(node_id)
                    continue

                # ── B. Has sub-pipeline ID → load referenced pipeline and inline its SQL
                if transform_pipeline_id:
                    try:
                        t_pipeline = (
                            db.query(Pipeline)
                            .filter(
                                Pipeline.id == UUID(transform_pipeline_id),
                                Pipeline.workspace_id == workspace_id,
                                Pipeline.deleted_at.is_(None),
                            )
                            .first()
                        )
                        if not t_pipeline:
                            logger.warning("transform-pipeline %s: sub-pipeline %s not found",
                                           node_id, transform_pipeline_id)
                        else:
                            t_comps = (
                                db.query(PipelineComponent)
                                .filter(
                                    PipelineComponent.pipeline_id == t_pipeline.id,
                                    PipelineComponent.workspace_id == workspace_id,
                                    PipelineComponent.deleted_at.is_(None),
                                )
                                .all()
                            )
                            t_draft = t_pipeline.drafts[-1] if t_pipeline.drafts else {}
                            t_nodes = t_draft.get("nodes", [])
                            t_conns = t_draft.get("connections", [])
                            t_ids = [n["id"] for n in t_nodes if n.get("type") != "start"]
                            t_edges = [
                                (c.get("source") or c.get("source_node"),
                                 c.get("target") or c.get("target_node"))
                                for c in t_conns
                                if (c.get("source") or c.get("source_node"))
                                and (c.get("target") or c.get("target_node"))
                            ]
                            t_sorted = code_merger._topological_sort(t_ids, t_edges)
                            # Build lookup by node_id; fall back to draft node config.code
                            t_comp_map = {c.node_id: c for c in t_comps}
                            logger.info(
                                "transform-pipeline %s: sub-pipeline %s has %d nodes, %d components",
                                node_id, transform_pipeline_id, len(t_nodes), len(t_comps),
                            )
                            _BRIDGE_SKIP = (
                                "table-input", "multi-table-input",
                                "table-output", "rewrite-table", "table-update",
                                "start", "mapping",
                            )
                            for t_nid in t_sorted:
                                t_node = next((n for n in t_nodes if n["id"] == t_nid), {})
                                t_type = t_node.get("type", "")
                                t_label = t_node.get("label", t_type)

                                if t_type in _BRIDGE_SKIP:
                                    logger.info(
                                        "[transform-inline] sub-node %s (type=%r label=%r) — SKIPPED (bridge type)",
                                        t_nid[:8], t_type, t_label,
                                    )
                                    continue

                                t_comp = t_comp_map.get(t_nid)
                                t_comp_cfg = (t_comp.config or {}) if t_comp else {}

                                # Merge node config from all sources
                                t_node_data = t_node.get("data", {})
                                t_merged_cfg = {
                                    **t_node_data.get("config", {}),
                                    **t_node.get("config", {}),
                                    **t_comp_cfg,
                                }

                                logger.info(
                                    "[transform-inline] sub-node %s (type=%r label=%r) "
                                    "has_component=%s comp_code_len=%d config_keys=%s",
                                    t_nid[:8], t_type, t_label,
                                    bool(t_comp),
                                    len((t_comp.code or "") if t_comp else ""),
                                    list(t_merged_cfg.keys()),
                                )

                                # 1. Primary: saved component code
                                # Reject stub codes AND stale unquoted-column code.
                                # Stale detection: if the saved code references pii columns
                                # WITHOUT double-quote wrapping (e.g. LENGTH(name) instead of
                                # LENGTH("name")), treat it as stale so the code generator
                                # regenerates it with proper quoting.
                                _raw_comp_code = (t_comp.code or "").strip() if t_comp else ""
                                _pii_cols = list(t_merged_cfg.get("columns") or
                                                 ([t_merged_cfg.get("column")] if t_merged_cfg.get("column") else []))
                                _has_unquoted_pii = any(
                                    f"LENGTH({c})" in _raw_comp_code or
                                    f"MD5({c})" in _raw_comp_code or
                                    f"LEFT({c}" in _raw_comp_code
                                    for c in _pii_cols if c and not c.startswith('"')
                                )
                                # Also treat old "AS name_masked" pattern as stale (pre-REPLACE fix)
                                _has_old_masked_alias = "_masked" in _raw_comp_code and "* REPLACE" not in _raw_comp_code
                                _up = _raw_comp_code.upper().lstrip()
                                _is_stub = (
                                    not _raw_comp_code
                                    or _has_unquoted_pii
                                    or _has_old_masked_alias
                                    or "SELECT 1" in _raw_comp_code
                                    or "transform-pipeline node" in _raw_comp_code
                                    or "run-transformation node" in _raw_comp_code
                                    # Reject non-SELECT SQL (cannot go in a CTE)
                                    or _up.startswith("COPY INTO")
                                    or _up.startswith("INSERT INTO")
                                    or _up.startswith("CREATE ")
                                    or _up.startswith("DROP ")
                                    or _up.startswith("TRUNCATE")
                                    # Reject Python code
                                    or "df[" in _raw_comp_code
                                    or "import pandas" in _raw_comp_code
                                )
                                t_code = "" if _is_stub else _raw_comp_code

                                if _is_stub and _raw_comp_code:
                                    logger.info(
                                        "[transform-inline] sub-node %s — component code is a stub (%r), "
                                        "will try fallbacks",
                                        t_nid[:8], _raw_comp_code[:60],
                                    )

                                # 2. Fallback: inline code field in config
                                if not t_code:
                                    t_code = (t_merged_cfg.get("code") or t_merged_cfg.get("sql") or "").strip()
                                    if t_code:
                                        logger.info(
                                            "[transform-inline] sub-node %s — using config.code (len=%d)",
                                            t_nid[:8], len(t_code),
                                        )

                                # 3. Generic fallback: generate SQL from node config,
                                #    then persist it so the component is populated for future runs.
                                if not t_code or "{{" in t_code or "SELECT 1" in t_code:
                                    logger.info(
                                        "[transform-inline] sub-node %s (type=%r) — "
                                        "invoking code generator (transform_type=%r)",
                                        t_nid[:8], t_type, t_merged_cfg.get("transformType"),
                                    )
                                if not t_code or "{{" in t_code:
                                    try:
                                        from app.services.pipelines.code_generator import generate_code as _gen_code
                                        from app.schemas.code_generation import CodeGenerationRequest
                                        _label = t_node.get("label", "") or t_type
                                        _req = CodeGenerationRequest(
                                            node_type=t_type,
                                            node_label=_label,
                                            config=t_merged_cfg,
                                        )
                                        _gen = _gen_code(_req, db)
                                        _generated = (_gen.get("sql") or "").strip()
                                        logger.info(
                                            "[transform-inline] sub-node %s — generator output len=%d preview=%r",
                                            t_nid[:8], len(_generated), _generated[:120],
                                        )
                                        _gen_ok = (
                                            bool(_generated)
                                            and "No template" not in _generated
                                            and "{{" not in _generated
                                            and "SELECT 1" not in _generated
                                            and "transform-pipeline node" not in _generated
                                        )
                                        if _gen_ok:
                                            t_code = _generated
                                            logger.info(
                                                "[transform-inline] sub-node %s (type=%r) — "
                                                "generated SQL accepted ✓ (len=%d)",
                                                t_nid[:8], t_type, len(t_code),
                                            )
                                        else:
                                            logger.warning(
                                                "[transform-inline] sub-node %s — generated SQL "
                                                "REJECTED (stub/template/empty): %r",
                                                t_nid[:8], _generated[:80],
                                            )
                                            # Persist the generated code to pipeline_component so
                                            # the FILES view shows it and future runs use it directly.
                                            try:
                                                if t_comp:
                                                    t_comp.code = t_code
                                                    db.add(t_comp)
                                                else:
                                                    new_comp = PipelineComponent(
                                                        pipeline_id=t_pipeline.id,
                                                        node_id=t_nid,
                                                        code=t_code,
                                                        language="sql",
                                                        config=t_merged_cfg,
                                                        workspace_id=workspace_id,
                                                        created_by=None,
                                                        updated_by=None,
                                                    )
                                                    db.add(new_comp)
                                                db.commit()
                                                logger.info(
                                                    "transform-pipeline: persisted generated code for sub-node %s",
                                                    t_nid,
                                                )
                                            except Exception as _save_err:
                                                db.rollback()
                                                logger.warning(
                                                    "transform-pipeline: failed to persist generated code for %s: %s",
                                                    t_nid, _save_err,
                                                )
                                    except Exception as _gen_err:
                                        logger.warning(
                                            "transform-pipeline: code generation fallback failed for %s: %s",
                                            t_nid, _gen_err,
                                        )

                                _final_unusable = (
                                    not t_code
                                    or "{{" in t_code
                                    or "SELECT 1" in t_code
                                    or "transform-pipeline node" in t_code
                                )
                                if _final_unusable:
                                    logger.warning(
                                        "[transform-inline] sub-node %s (type=%r) — "
                                        "NO USABLE CODE after all fallbacks. "
                                        "final_code=%r  transform skipped!",
                                        t_nid[:8], t_type, (t_code or "")[:80],
                                    )
                                    continue

                                sql_node_configs.append({
                                    "node_id": f"{node_id}::{t_nid}",
                                    "node_name": self._resolve_node_name(node_def, node_type_from_data, component),
                                    "code": t_code,
                                    "post_processing": {},
                                })
                                logger.info(
                                    "[transform-inline] sub-node %s (type=%r) — "
                                    "INLINED ✓ sql_node_configs now has %d entry(ies). preview=%r",
                                    t_nid[:8], t_type, len(sql_node_configs), t_code[:80],
                                    t_nid, t_type, len(t_code),
                                )
                    except Exception as e:
                        logger.warning("Failed to inline run-transformation %s: %s", transform_pipeline_id, e)
                bridge_inlined_run_transforms.add(node_id)
                continue  # never use the stub code

            node_cfg = node_def.get("config", {})
            comp_cfg = (component.config or {}) if component else {}

            # ── Route Python/Snowpark nodes out of the SQL path ────────────────
            if _is_python_node(node_def, component):
                _py_code = _resolve_node_code(node_def, component, expected_language="python")
                if not _py_code:
                    logger.warning(
                        "[python-snowpark] node=%s detected as Python but has no usable code — skipping",
                        node_id[:8],
                    )
                    continue
                sql_node_configs.append({
                    "node_id":        node_id,
                    "node_name":      self._resolve_node_name(node_def, node_type, component),
                    "code":           _py_code,
                    "step_type":      "python_snowpark",
                    "source_table":   "",   # bridge assembler fills from source_table_ref
                    "target_table":   "",
                    "write_mode":     "overwrite",
                    "post_processing": comp_cfg.get("postProcessing") or node_cfg.get("postProcessing") or {},
                })
                logger.info("[python-snowpark] node=%s queued (len=%d) preview=%r",
                            node_id[:8], len(_py_code), _py_code[:80])
                continue

            # ── Resolve node code via canonical helpers ────────────────────────
            # _is_python_node / _resolve_node_code are defined at module level.
            # They check: codeLanguage field, Snowpark call patterns, and all
            # three code sources (component.config.code, node.config.code, component.code).
            if _is_python_node(node_def, component):
                _py_code = _resolve_node_code(node_def, component, expected_language="python")
                if not _py_code:
                    logger.warning(
                        "[python-snowpark] node=%s has Python language but no usable code — skipping",
                        node_id[:8],
                    )
                    continue
                # Use a synthetic node_id so this entry is NOT found in sorted_node_ids
                # during execution-plan building. The bridge assembler will patch
                # source_table / target_table and the fallback loop appends it AFTER
                # the bridge SQL write step (correct execution order).
                _py_synthetic_id = f"bridge_py::{node_id}"
                sql_node_configs.append({
                    "node_id":        _py_synthetic_id,
                    "node_name":      self._resolve_node_name(node_def, node_type, component),
                    "code":           _py_code,
                    "step_type":      "python_snowpark",
                    "source_table":   "",   # bridge assembler fills from source_table_ref
                    "target_table":   "",
                    "write_mode":     "overwrite",
                    "post_processing": comp_cfg.get("postProcessing") or node_cfg.get("postProcessing") or {},
                })
                logger.info("[python-snowpark] node=%s queued as %r preview=%r",
                            node_id[:8], _py_synthetic_id[:30], _py_code[:80])
                continue

            # ── S3 Load nodes: resolve credentials and generate final SQL ──
            if node_type == "s3-load" or node_type_from_data == "s3-load":
                try:
                    from app.services.pipelines.code_generator import generate_code as _s3_gc
                    from app.schemas.code_generation import CodeGenerationRequest as _S3Req
                    from app.models.cloud_credentials import CloudCredential
                    from app.services.encryption_service import EncryptionService

                    # Merge all config sources: component config, node config, node.data.config
                    _s3_cfg = {
                        **comp_cfg,
                        **node_cfg,
                        **node_def.get("config", {}),
                        **(node_data.get("config", {}) or {}),
                    }

                    # If targetTable/database are not explicitly set on the S3 Load node,
                    # resolve them from the downstream Mapping node (which holds the
                    # user-selected target table: database, schema, table).
                    # NOTE: Only check the explicit "targetTable"/"targetDatabase" keys.
                    # The generic "table"/"database" keys may hold stage metadata
                    # (set by column inference) and do NOT represent the COPY INTO target.
                    _has_target = (
                        _s3_cfg.get("targetTable") and
                        _s3_cfg.get("targetDatabase")
                    )
                    if not _has_target:
                        for _conn in connections:
                            _csrc = _conn.get("source") or _conn.get("source_node") or _conn.get("sourceNodeId", "")
                            _ctgt = _conn.get("target") or _conn.get("target_node") or _conn.get("targetNodeId", "")
                            if _csrc != node_id:
                                continue
                            _dn = next((n for n in nodes if n["id"] == _ctgt), {})
                            _dn_data = _dn.get("data", {})
                            _dn_type = _dn_data.get("node_type", "") or _dn.get("type", "")
                            _dn_comp = component_map.get(_ctgt)
                            # Detect mapping nodes by type name OR by mappingConfig presence
                            _is_mapping_node = (
                                _dn_type == "mapping" or
                                (_dn_comp and _dn_comp.config and _dn_comp.config.get("mappingConfig"))
                            )
                            if not _is_mapping_node:
                                continue
                            _dc = {}
                            if _dn_comp and _dn_comp.config:
                                _dc = dict(_dn_comp.config)
                            _dc.update(_dn.get("config", {}) or _dn_data.get("config", {}) or {})

                            _d_db = _dc.get("targetDatabase") or _dc.get("target_database") or ""
                            _d_schema = _dc.get("targetSchema") or _dc.get("target_schema") or ""
                            _d_table = _dc.get("targetTable") or _dc.get("target_table") or ""

                            logger.info(
                                "[s3-load] node=%s downstream node=%s type=%r is_mapping=%s dc_keys=%s",
                                node_id[:8], _ctgt[:8], _dn_type, _is_mapping_node, list(_dc.keys())[:10],
                            )

                            if _d_table:
                                _s3_cfg.setdefault("targetTable", _d_table)
                                _s3_cfg.setdefault("targetDatabase", _d_db)
                                _s3_cfg.setdefault("database", _d_db)
                                _s3_cfg.setdefault("targetSchema", _d_schema)
                                _s3_cfg.setdefault("schema", _d_schema)
                                logger.info(
                                    "[s3-load] node=%s target resolved from downstream mapping node %s: %s.%s.%s",
                                    node_id[:8], _ctgt[:8], _d_db, _d_schema, _d_table,
                                )
                            break

                    _s3_req = _S3Req(
                        node_type="s3-load",
                        node_label=node_def.get("label", "") or "S3 Load",
                        config=_s3_cfg,
                    )
                    logger.info("[s3-load] node=%s generating SQL from config: stageName=%s, targetTable=%s, credentialId=%s",
                                node_id[:8], _s3_cfg.get("stageName"), _s3_cfg.get("targetTable"), _s3_cfg.get("credentialId"))

                    # Check if this S3 Load has a downstream Mapping node.
                    # If so, skip the S3 Load SQL step — the Mapping node will
                    # generate the COPY INTO with column mappings instead.
                    _has_downstream_mapping = False
                    for _conn in connections:
                        _csrc = _conn.get("source") or _conn.get("source_node") or _conn.get("sourceNodeId", "")
                        _ctgt = _conn.get("target") or _conn.get("target_node") or _conn.get("targetNodeId", "")
                        if _csrc != node_id:
                            continue
                        _dn = next((n for n in nodes if n["id"] == _ctgt), {})
                        _dn_data = _dn.get("data", {})
                        _dn_type = _dn_data.get("node_type", "") or _dn.get("type", "")
                        _dn_comp = component_map.get(_ctgt)
                        if _dn_type == "mapping" or (_dn_comp and _dn_comp.config and _dn_comp.config.get("mappingConfig")):
                            _has_downstream_mapping = True
                            break

                    if _has_downstream_mapping:
                        # Don't run COPY INTO here — the Mapping node will handle it
                        # with proper column mappings. Store stage info for the mapping node.
                        logger.info("[s3-load] node=%s has downstream mapping node — skipping SQL, deferring to mapping", node_id[:8])
                        continue

                    _s3_gen = _s3_gc(_s3_req, db)
                    _s3_sql = (_s3_gen.get("sql") or "").strip()

                    if _s3_sql:
                        # Resolve credential and inject real values
                        credential_id = _s3_cfg.get("credentialId") or _s3_cfg.get("credential_id") or ""
                        if credential_id and "{{AWS_KEY_ID}}" in _s3_sql:
                            cred = (
                                db.query(CloudCredential)
                                .filter(
                                    CloudCredential.id == UUID(credential_id),
                                    CloudCredential.deleted_at.is_(None),
                                )
                                .first()
                            )
                            if cred:
                                enc_svc = EncryptionService()
                                secret_key = enc_svc.decrypt(cred.encrypted_aws_secret_access_key)
                                _s3_sql = _s3_sql.replace("{{AWS_KEY_ID}}", cred.aws_access_key_id)
                                _s3_sql = _s3_sql.replace("{{AWS_SECRET_KEY}}", secret_key)
                                logger.info("[s3-load] node=%s credentials resolved ✓", node_id[:8])
                            else:
                                logger.warning("[s3-load] node=%s credential %s not found", node_id[:8], credential_id)
                        elif "{{AWS_KEY_ID}}" in _s3_sql:
                            logger.warning("[s3-load] node=%s has credential placeholders but no credentialId configured", node_id[:8])

                        # Remove any remaining template placeholders
                        if "{{" not in _s3_sql:
                            sql_node_configs.append({
                                "node_id": node_id,
                                "node_name": self._resolve_node_name(node_def, node_type, component),
                                "code": _s3_sql,
                                "post_processing": {},
                            })
                            logger.info("[s3-load] node=%s SQL queued (len=%d)", node_id[:8], len(_s3_sql))
                        else:
                            logger.warning("[s3-load] node=%s SQL still has unresolved placeholders", node_id[:8])
                    else:
                        logger.warning("[s3-load] node=%s code generation returned empty SQL", node_id[:8])
                except Exception as _s3_err:
                    logger.error("[s3-load] node=%s failed: %s", node_id[:8], _s3_err)
                continue

            node_sql_code = _resolve_node_code(node_def, component, expected_language="sql")
            # Also invalidate stale PII alias format (pre * REPLACE fix)
            if "_masked" in node_sql_code and "* REPLACE" not in node_sql_code:
                node_sql_code = ""

            # Determine target language for this node based on runtime
            _node_language = _resolve_node_language(node_cfg, comp_cfg)

            # If target language is not SQL and we have config, re-compile from config
            if _node_language != "sql" and (comp_cfg or node_cfg):
                try:
                    from app.services.pipelines.code_generator import generate_code_for_language
                    _merged = {**comp_cfg, **node_cfg}
                    _recompiled = generate_code_for_language(
                        node_type=node_type,
                        config=_merged,
                        language=_node_language,
                        db=db,
                        node_label=node_def.get("label", "") or node_type,
                    )
                    if _recompiled and "No template" not in _recompiled:
                        node_sql_code = _recompiled
                        logger.info(
                            "[sql-node] re-compiled for language=%s node=%s (len=%d)",
                            _node_language, node_id[:8], len(node_sql_code),
                        )
                except Exception as _rc_err:
                    logger.warning(
                        "[sql-node] re-compilation failed for %s (lang=%s): %s",
                        node_id[:8], _node_language, _rc_err,
                    )

            if not node_sql_code or "{{" in node_sql_code:
                try:
                    from app.services.pipelines.code_generator import generate_code as _gc
                    from app.schemas.code_generation import CodeGenerationRequest as _CRq
                    _merged = {**comp_cfg, **node_cfg}
                    _req = _CRq(
                        node_type=node_type,
                        node_label=node_def.get("label", "") or node_type,
                        config=_merged,
                    )
                    _gen = _gc(_req, db)
                    _generated = (_gen.get("sql") or "").strip()
                    if (
                        _generated
                        and "No template" not in _generated
                        and "{{" not in _generated
                        and "SELECT 1" not in _generated
                    ):
                        node_sql_code = _generated
                        logger.info(
                            "[sql-node] generated SQL for %s (type=%s, len=%d): %r",
                            node_id[:8], node_type, len(node_sql_code), node_sql_code[:80],
                        )
                        # Persist so next run uses the fast path
                        try:
                            if component:
                                component.code = node_sql_code
                                db.add(component)
                            else:
                                new_c = PipelineComponent(
                                    pipeline_id=pipeline_id,
                                    node_id=node_id,
                                    code=node_sql_code,
                                    language="sql",
                                    config=_merged,
                                    workspace_id=workspace_id,
                                    created_by=None,
                                    updated_by=None,
                                )
                                db.add(new_c)
                            db.commit()
                        except Exception as _se:
                            db.rollback()
                            logger.warning("[sql-node] failed to persist code for %s: %s", node_id[:8], _se)
                except Exception as _ge:
                    logger.warning("[sql-node] code generation failed for %s (type=%s): %s", node_id[:8], node_type, _ge)

            if node_sql_code and "{{" not in node_sql_code:
                post_proc = node_cfg.get("postProcessing") or comp_cfg.get("postProcessing") or {}
                sql_node_configs.append({
                    "node_id": node_id,
                    "node_name": self._resolve_node_name(node_def, node_type, component),
                    "code": node_sql_code,
                    "post_processing": post_proc,
                })
            else:
                logger.info(
                    "[sql-node] skipping node %s (type=%s) — no usable SQL after all fallbacks",
                    node_id[:8], node_type,
                )

        # ── Direct-pipeline bridge chain ──────────────────────────────────
        # Determine runtime type for generating runtime-appropriate write SQL
        bridge_runtime_type = (runtime.runtime_type if runtime else "snowflake").lower()

        # Resolve runtime provider for write SQL generation (if available)
        _bridge_runtime_provider = None
        if runtime:
            try:
                from app.services.runtimes.factory import get_runtime_provider as _get_rp
                _bridge_runtime_provider = _get_rp(runtime.runtime_type, runtime.config)
            except Exception:
                pass  # fall back to string-based branching

        def _bridge_write_sql(
            runtime_type: str,
            output_type: str,
            write_mode: str,
            target: str,
            select_sql: str,
            order_by: str = "",
        ) -> list[dict]:
            """
            Generate write statement(s) for the bridge output node.
            Delegates to runtime_provider.build_table_write_sql() when available.
            Falls back to base class default logic otherwise.
            """
            # Prefer provider method
            if _bridge_runtime_provider is not None:
                try:
                    return _bridge_runtime_provider.build_table_write_sql(
                        output_type=output_type,
                        write_mode=write_mode,
                        target_table=target,
                        select_sql=select_sql,
                        order_by=order_by,
                    )
                except NotImplementedError:
                    pass  # fall through to base default

            # Fallback: use base class default
            from app.services.runtimes.base import RuntimeProviderBase
            _base = RuntimeProviderBase.__new__(RuntimeProviderBase)
            return _base.build_table_write_sql(
                output_type=output_type,
                write_mode=write_mode,
                target_table=target,
                select_sql=select_sql,
                order_by=order_by,
            )

        # ── Summary before bridge assembly ────────────────────────────────────
        logger.info(
            "[bridge-assembly] direct_bridge_input=%d direct_bridge_output=%d "
            "sql_node_configs=%d bridge_inlined=%s",
            len(direct_bridge_input),
            len(direct_bridge_output),
            len(sql_node_configs),
            list(bridge_inlined_run_transforms),
        )
        for i, sc in enumerate(sql_node_configs):
            logger.info(
                "[bridge-assembly] sql_node_configs[%d] id=%r name=%r code_preview=%r",
                i, sc.get("node_id", "?")[:16], sc.get("node_name", "?"),
                (sc.get("code") or "")[:80],
            )

        # When bridge input/output nodes appear directly in the top-level
        # pipeline (not nested inside a run-transformation), we build a single
        # CTE-chained SQL that reads from the source, applies all transforms,
        # and writes to the target — replacing the individual SQL stubs.
        if direct_bridge_input and direct_bridge_output:
            # 1. Resolve source table ref from the first bridge input node
            source_table_ref = ""
            for bi_id, bi_node in direct_bridge_input.items():
                bi_cfg = bi_node.get("config", {})
                bi_comp = component_map.get(bi_id)
                if bi_comp and bi_comp.config:
                    bi_cfg = {**bi_comp.config, **bi_cfg}
                bi_db     = _quote(bi_cfg.get("database", ""))
                bi_schema = _quote(bi_cfg.get("schema", ""))
                bi_table  = _quote(bi_cfg.get("table", ""))
                if bi_db and bi_schema and bi_table:
                    source_table_ref = f"{bi_db}.{bi_schema}.{bi_table}"
                elif bi_schema and bi_table:
                    source_table_ref = f"{bi_schema}.{bi_table}"
                elif bi_table:
                    source_table_ref = bi_table
                break

            # 2. Resolve target table ref and write config from the first bridge output node
            target_table_ref = ""
            output_node_type = ""
            output_write_mode = "append"
            output_order_by = ""
            output_col_mapping: list[dict] = []
            output_node_name = ""
            for bo_id, (bo_node, bo_comp) in direct_bridge_output.items():
                output_node_type = bo_node.get("type", "")
                bo_cfg = bo_node.get("config", {})
                if bo_comp and bo_comp.config:
                    bo_cfg = {**bo_comp.config, **bo_cfg}
                bo_db     = _quote(bo_cfg.get("database", ""))
                bo_schema = _quote(bo_cfg.get("schema", ""))
                bo_table  = _quote(bo_cfg.get("table", ""))
                # Fall back to runtime database if node config doesn't specify one
                if not bo_db and runtime and runtime.config:
                    bo_db = _quote(runtime.config.get("database", ""))
                output_write_mode = bo_cfg.get("write_mode") or bo_cfg.get("writeMode") or "append"
                output_order_by   = bo_cfg.get("order_by") or bo_cfg.get("orderBy") or ""
                raw_pairs = bo_cfg.get("column_mapping_pairs") or bo_cfg.get("columnMappingPairs") or []
                output_col_mapping = raw_pairs if isinstance(raw_pairs, list) else []
                output_node_name = self._resolve_node_name(bo_node, output_node_type, bo_comp)
                if bo_db and bo_schema and bo_table:
                    target_table_ref = f"{bo_db}.{bo_schema}.{bo_table}"
                elif bo_schema and bo_table:
                    target_table_ref = f"{bo_schema}.{bo_table}"
                elif bo_table:
                    target_table_ref = bo_table
                break

            bi_node_cfg = next(iter(direct_bridge_input.values()), {}).get("config", {})
            logger.info(
                "[bridge] source=%r  target=%r  transforms=%d  "
                "table-input db=%r schema=%r table=%r",
                source_table_ref, target_table_ref, len(sql_node_configs),
                bi_node_cfg.get("database"), bi_node_cfg.get("schema"), bi_node_cfg.get("table"),
            )
            if sql_node_configs:
                logger.info("[bridge] transform SQL[0] (before replace):\n%s", sql_node_configs[0]["code"][:400])

            if source_table_ref and target_table_ref:
                # 3a. Separate Python/Snowpark nodes from SQL nodes before CTE assembly
                _bridge_py_nodes: list[dict] = []
                _pure_sql_nodes:  list[dict] = []
                for _cfg in sql_node_configs:
                    if _cfg.get("step_type") == "python_snowpark":
                        # Patch source/target now that we know both refs
                        _bridge_py_nodes.append({
                            **_cfg,
                            "source_table": source_table_ref,
                            "target_table": target_table_ref,
                        })
                        logger.info(
                            "[bridge-assembly] Python node %r queued for Snowpark "
                            "(source=%r target=%r)",
                            _cfg.get("node_id", "?")[:16], source_table_ref, target_table_ref,
                        )
                    else:
                        _pure_sql_nodes.append(_cfg)

                # Replace sql_node_configs with SQL-only nodes for CTE building
                sql_node_configs[:] = _pure_sql_nodes

                # 3b. Replace 'source_data' placeholders in SQL transforms
                for cfg_entry in sql_node_configs:
                    if "source_data" in cfg_entry["code"] and source_table_ref:
                        cfg_entry["code"] = cfg_entry["code"].replace("source_data", source_table_ref)

                # 4. Build SELECT clause (column mapping if configured, else *)
                if output_col_mapping:
                    select_cols = ", ".join(
                        f'{p["source"]} AS {p["target"]}'
                        for p in output_col_mapping
                        if p.get("source") and p.get("target")
                    ) or "*"
                else:
                    select_cols = "*"
                # 5. Wrap SQL transform nodes into a CTE chain
                raw_transform_nodes = list(sql_node_configs)
                sql_node_configs.clear()

                if raw_transform_nodes:
                    cte_parts = []
                    for i, t in enumerate(raw_transform_nodes):
                        sql = t["code"].rstrip(";").strip()
                        cte_name = f"__step_{i}"
                        if i > 0:
                            sql = sql.replace(source_table_ref, f"__step_{i - 1}")
                        cte_parts.append(f"{cte_name} AS (\n  {sql}\n)")
                    last_step = f"__step_{len(cte_parts) - 1}"
                    cte_block = "WITH " + ",\n".join(cte_parts)
                    final_sel = f"SELECT {select_cols} FROM {last_step}"
                else:
                    cte_block = ""
                    final_sel = f"SELECT {select_cols} FROM {source_table_ref}"

                if is_dry_run:
                    # For rewrite-table, the LIMIT goes inside the CTE select, not on CREATE TABLE
                    final_sel += f" LIMIT {dry_run_row_limit}"

                def _write_sql(where: str = "") -> str:
                    base = f"{cte_block}\n{final_sel}" if cte_block else final_sel
                    return f"{base}{' ' + where if where else ''}"

                # Collect postProcessing config from the bridge output node
                bo_post_proc: dict = {}
                for bo_id_pp, (bo_node_pp, bo_comp_pp) in direct_bridge_output.items():
                    bo_nd_cfg = bo_node_pp.get("config", {})
                    bo_cp_cfg = (bo_comp_pp.config or {}) if bo_comp_pp else {}
                    bo_post_proc = bo_nd_cfg.get("postProcessing") or bo_cp_cfg.get("postProcessing") or {}
                    break

                # 6. Collect names of inlined transform nodes for display in live logs
                transform_names = [t["node_name"] for t in raw_transform_nodes if t.get("node_name")]
                source_node_name = next(
                    (self._resolve_node_name(n, n.get("type", ""), component_map.get(n["id"]))
                     for n in direct_bridge_input.values()),
                    "Table Input",
                )

                # 7. Generate runtime-appropriate write statement(s)
                write_stmts = _bridge_write_sql(
                    runtime_type=bridge_runtime_type,
                    output_type=output_node_type,
                    write_mode=output_write_mode,
                    target=target_table_ref,
                    select_sql=_write_sql(),
                    order_by=output_order_by,
                )
                for i, ws in enumerate(write_stmts):
                    sql_node_configs.append({
                        "node_id": ws["id"],
                        "node_name": output_node_name,
                        "code": ws["code"],
                        "target_table": target_table_ref,
                        # Only last statement gets post_processing (variable capture)
                        "post_processing": bo_post_proc if i == len(write_stmts) - 1 else {},
                        # Metadata for live-log display — not used in execution
                        "bridge_steps": [
                            {"role": "source", "name": source_node_name, "ref": source_table_ref},
                            *[{"role": "transform", "name": n} for n in transform_names],
                            {"role": "sink", "name": output_node_name, "ref": target_table_ref},
                        ] if i == 0 else [],
                    })

                # 8. Append Python/Snowpark nodes AFTER the SQL write step.
                # IMPORTANT: use a synthetic node_id prefixed with "bridge_py::" so
                # these nodes are NOT found in sorted_node_ids (which would place them
                # before bridge::rewrite in the execution plan topological sort).
                # The execution plan fallback loop appends them in sql_node_configs order,
                # so they naturally come after bridge::rewrite.
                for _py_i, _py in enumerate(_bridge_py_nodes):
                    _py_synthetic_id = f"bridge_py::{_py_i}::{_py['node_id']}"
                    sql_node_configs.append({
                        **_py,
                        "node_id":      _py_synthetic_id,   # not in sorted_node_ids
                        "step_type":    "python_snowpark",
                        "source_table": target_table_ref,   # reads from freshly-written target
                        "target_table": target_table_ref,   # overwrites same table
                    })
                    logger.info(
                        "[bridge] Python/Snowpark node %r appended after SQL write "
                        "(source=target=%r)",
                        _py.get("node_id", "?")[:16], target_table_ref,
                    )

                final_sql = sql_node_configs[0]["code"] if sql_node_configs else ""
                logger.info("[bridge] Final SQL:\n%s", final_sql[:800])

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
                    # Fallback: look for upstream table-input or s3-load node
                    full_source = ""
                    for conn in connections:
                        conn_target = conn.get("target") or conn.get("target_node") or conn.get("targetNodeId", "")
                        conn_source = conn.get("source") or conn.get("source_node") or conn.get("sourceNodeId", "")
                        if conn_target == node_id and conn_source:
                            upstream_node = next((n for n in nodes if n["id"] == conn_source), {})
                            upstream_type = upstream_node.get("type", "") or upstream_node.get("data", {}).get("node_type", "")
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

                # Resolve S3 Load upstream: if the upstream node is s3-load,
                # pass stage info so the mapping execution can generate COPY INTO
                # with column mappings.
                s3_stage_name = ""
                s3_credential_id = ""
                s3_file_format = "parquet"
                s3_stage_database = ""
                s3_stage_schema = ""
                s3_prefix = ""
                for conn in connections:
                    conn_target = conn.get("target") or conn.get("target_node") or conn.get("targetNodeId", "")
                    conn_source = conn.get("source") or conn.get("source_node") or conn.get("sourceNodeId", "")
                    if conn_target == node_id and conn_source:
                        upstream_node = next((n for n in nodes if n["id"] == conn_source), {})
                        upstream_type = upstream_node.get("type", "") or upstream_node.get("data", {}).get("node_type", "")
                        if upstream_type == "s3-load":
                            upstream_cfg = upstream_node.get("config", {})
                            upstream_comp = component_map.get(conn_source)
                            if upstream_comp and upstream_comp.config:
                                upstream_cfg = {**upstream_comp.config, **upstream_cfg}
                            s3_stage_name = upstream_cfg.get("stageName", "")
                            s3_credential_id = upstream_cfg.get("credentialId", "") or upstream_cfg.get("credential_id", "")
                            s3_file_format = (upstream_cfg.get("fileType", "") or "parquet").lower()
                            s3_stage_database = upstream_cfg.get("stageDatabase", "") or upstream_cfg.get("database", "") or upstream_cfg.get("targetDatabase", "")
                            # Fallback to runtime database if stage database is not configured
                            if not s3_stage_database and runtime and runtime.config:
                                s3_stage_database = runtime.config.get("database", "")
                            s3_stage_schema = upstream_cfg.get("stageSchema", "") or upstream_cfg.get("schema", "")
                            # Filter out "STAGE" — this was incorrectly set by old column inference code
                            # and is not a real Snowflake schema name
                            if s3_stage_schema.upper() == "STAGE":
                                s3_stage_schema = ""
                            # Fallback to runtime schema if stage schema is not configured
                            if not s3_stage_schema and runtime and runtime.config:
                                s3_stage_schema = runtime.config.get("schema", "PUBLIC")
                            s3_prefix = upstream_cfg.get("s3Prefix", "")
                            logger.info(
                                "Mapping node %s: upstream s3-load detected, stage=%s, db=%s, schema=%s, credential=%s",
                                node_id[:8], s3_stage_name, s3_stage_database, s3_stage_schema,
                                s3_credential_id[:8] if s3_credential_id else "none",
                            )
                            break

                logger.info(
                    "Mapping node %s: source_table=%s, target_table=%s, mappings=%d, s3_stage=%s",
                    node_id[:8], full_source, full_target, len(mappings), s3_stage_name or "none",
                )

                mapping_entry = {
                    "node_id": node_id,
                    "node_name": self._resolve_node_name(node_def, node_type_from_data),
                    "target_table": full_target,
                    "source_table": full_source,
                    "column_mappings": mappings,
                }

                # If upstream is S3 Load, include stage info for COPY INTO generation
                if s3_stage_name:
                    mapping_entry["s3_stage_name"] = s3_stage_name
                    mapping_entry["s3_credential_id"] = s3_credential_id
                    mapping_entry["s3_file_format"] = s3_file_format
                    mapping_entry["s3_stage_database"] = s3_stage_database
                    mapping_entry["s3_stage_schema"] = s3_stage_schema
                    mapping_entry["s3_prefix"] = s3_prefix

                mapping_node_configs.append(mapping_entry)

        # ── Non-bridge pipeline: undo premature transform inlining ───────────────
        # When a run-transformation node is in a source→mapping→transform pipeline
        # (NOT a bridge chain), the bridge chain loop incorrectly pre-inlines its
        # sub-pipeline SQL into sql_node_configs as a bare SELECT with `source_data`
        # unreplaced.  We need to:
        #   1. Remove those premature entries (identified by "outer::inner" node_id)
        #   2. Unmark from bridge_inlined_run_transforms so the handler below runs
        #   3. For any remaining standalone transforms, replace source_data with the
        #      mapping's target table (or source node's target table as fallback)
        if not (direct_bridge_input and direct_bridge_output) and bridge_inlined_run_transforms:
            _inlined_prefixes = {f"{nid}::" for nid in bridge_inlined_run_transforms}
            _kept, _removed = [], 0
            for _sc in sql_node_configs:
                _nid = _sc.get("node_id", "")
                if any(_nid.startswith(_p) for _p in _inlined_prefixes):
                    _removed += 1
                else:
                    _kept.append(_sc)
            if _removed:
                sql_node_configs.clear()
                sql_node_configs.extend(_kept)
            # Always clear so the second handler (transformation_sql_nodes) can
            # re-process these nodes properly, even if nothing was inlined.
            bridge_inlined_run_transforms.clear()
            if _removed:
                logger.info(
                    "[non-bridge] Undid %d premature sub-pipeline inlines → "
                    "transformation_sql_nodes handler will run them properly.",
                    _removed,
                )

        # Resolve any remaining `source_data` in standalone sql_node_configs.
        # Applies to filter, dedup, aggregate, custom nodes NOT in a bridge chain.
        # Resolution order:
        #   1. Last mapping node's target_table  (source → mapping → filter)
        #   2. Last source node's target_table   (source → filter, no mapping)
        #   3. Walk connection graph to find the upstream node's table
        if not (direct_bridge_input and direct_bridge_output):
            # Build a fast "node_id → output_table" lookup for all resolved nodes
            _table_by_node: dict = {}
            for _mc in mapping_node_configs:
                _table_by_node[_mc["node_id"]] = _mc.get("target_table", "")
            for _sc2 in source_node_configs:
                _table_by_node[_sc2["node_id"]] = _sc2.get("target_table", "")

            for _sc in sql_node_configs:
                if "source_data" not in (_sc.get("code") or ""):
                    continue
                _sql_nid = _sc.get("node_id", "")
                # Try upstream via connection graph
                _upstream_table = ""
                for _conn in connections:
                    _ct = _conn.get("target") or _conn.get("target_node") or ""
                    _cs = _conn.get("source") or _conn.get("source_node") or ""
                    if _ct == _sql_nid and _cs:
                        _upstream_table = _table_by_node.get(_cs, "")
                        if _upstream_table:
                            break
                # Fallback: last mapping target or last source target
                if not _upstream_table:
                    _upstream_table = (
                        (mapping_node_configs[-1].get("target_table") if mapping_node_configs else "")
                        or (source_node_configs[-1].get("target_table") if source_node_configs else "")
                    )
                if _upstream_table:
                    _sc["code"] = _sc["code"].replace("source_data", _upstream_table)
                    logger.info(
                        "[source_data-resolve] node=%r  source_data → %r",
                        _sql_nid[:16], _upstream_table,
                    )
                else:
                    logger.warning(
                        "[source_data-resolve] node=%r still has source_data "
                        "but no upstream table found — will fail at runtime. "
                        "mapping_nodes=%d source_nodes=%d",
                        _sql_nid[:16],
                        len(mapping_node_configs), len(source_node_configs),
                    )

        # Collect run-transformation node configs — load the referenced
        # transformation pipeline's components and add them as SQL nodes
        # to execute after the mapping step
        transformation_sql_nodes = []
        for node_id in sorted_node_ids:
            node_def = next((n for n in nodes if n["id"] == node_id), {})
            node_data = node_def.get("data", {})
            node_type_from_data = node_data.get("node_type", "") or node_def.get("type", "")

            # Detect transform-pipeline / run-transformation nodes
            component = component_map.get(node_id)
            is_run_transform = node_type_from_data in ("run-transformation", "transform-pipeline")
            _nd_cfg2 = {**node_def.get("config", {}), **node_data.get("config", {})}
            if not is_run_transform:
                # Also detect "custom" nodes with action="run-transformation"
                is_run_transform = (
                    node_type_from_data == "custom"
                    and _nd_cfg2.get("action") == "run-transformation"
                )
            if not is_run_transform:
                _comp_cfg2 = component.config if component else {}
                is_run_transform = bool(
                    _nd_cfg2.get("transformationPipelineId")
                    or (_comp_cfg2 or {}).get("transformationPipelineId")
                )

            # Log all non-start, non-bridge nodes for debugging
            if node_type_from_data not in ("start", "table-input", "multi-table-input", "table-output", "rewrite-table", "table-update", "mapping", "s3-load"):
                logger.info(
                    "[transform-scan] node=%s type=%r is_run_transform=%s has_component=%s "
                    "config_keys=%s bridge_inlined=%s",
                    node_id[:8], node_type_from_data, is_run_transform,
                    component is not None, list(_nd_cfg2.keys())[:10],
                    node_id in bridge_inlined_run_transforms,
                )

            if is_run_transform:
                # Skip nodes already inlined into the direct bridge chain CTE
                if node_id in bridge_inlined_run_transforms:
                    continue

                # Get the referenced transformation pipeline ID
                cfg = {**(component.config if component else {}), **_nd_cfg2}

                transform_pipeline_id = (
                    cfg.get("transformationPipelineId")
                    or cfg.get("pipelineId")
                    or ""
                )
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
                        """Always quote to preserve mixed-case identifiers.
                        Snowflake uppercases unquoted names — "Pipeline" must
                        stay "Pipeline", not become PIPELINE.
                        """
                        if not name:
                            return name
                        if name.startswith('"') and name.endswith('"'):
                            return name  # already quoted
                        return f'"{name}"'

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
                            t_db     = _quote_transform_id(t_cfg.get("database", ""))
                            t_schema = _quote_transform_id(t_cfg.get("schema", ""))
                            t_table  = _quote_transform_id(t_cfg.get("table", ""))
                            if t_db and t_schema and t_table:
                                source_table_ref = f"{t_db}.{t_schema}.{t_table}"
                            elif t_schema and t_table:
                                source_table_ref = f"{t_schema}.{t_table}"
                            elif t_table:
                                source_table_ref = t_table
                            break

                    # ── 2. Resolve target table from Table Output bridge node ──
                    target_table_ref = ""
                    output_write_mode = "append"
                    output_order_by = ""
                    output_col_mapping: list[dict] = []
                    output_node_type = ""
                    for t_node in transform_nodes:
                        t_type = t_node.get("type", "")
                        if t_type in BRIDGE_OUTPUT_TYPES:
                            output_node_type = t_type
                            t_cfg = t_node.get("config", {})
                            t_comp_cfg = transform_comp_map.get(t_node["id"])
                            if t_comp_cfg and t_comp_cfg.config:
                                t_cfg = {**t_comp_cfg.config, **t_cfg}
                            t_db     = _quote_transform_id(t_cfg.get("database", ""))
                            t_schema = _quote_transform_id(t_cfg.get("schema", ""))
                            t_table  = _quote_transform_id(t_cfg.get("table", ""))
                            # Fall back to runtime database if node config doesn't specify one
                            if not t_db and runtime and runtime.config:
                                t_db = _quote_transform_id(runtime.config.get("database", ""))
                            output_write_mode = t_cfg.get("write_mode") or t_cfg.get("writeMode") or "append"
                            output_order_by   = t_cfg.get("order_by")   or t_cfg.get("orderBy")   or ""
                            raw_pairs = t_cfg.get("column_mapping_pairs") or t_cfg.get("columnMappingPairs") or []
                            output_col_mapping = raw_pairs if isinstance(raw_pairs, list) else []
                            if t_db and t_schema and t_table:
                                target_table_ref = f"{t_db}.{t_schema}.{t_table}"
                            elif t_schema and t_table:
                                target_table_ref = f"{t_schema}.{t_table}"
                            elif t_table:
                                target_table_ref = t_table
                            break

                    # ── 3. Add transform SQL nodes (skip bridge & start nodes) ──
                    # Python Script nodes collected here — executed as Snowpark AFTER SQL CTE.
                    _sub_py_nodes: list[dict] = []

                    # Also skip source-type nodes (they generate COPY INTO / non-SELECT SQL
                    # which is invalid inside a CTE), s3-load, and python-execution nodes.
                    SKIP_TYPES = BRIDGE_TYPES + (
                        "start", "mapping",
                        "source", "source-table",        # source connectors → not SELECT
                        "s3-load",                        # generates COPY INTO → not SELECT
                        "python-execution",               # generates Python, not SQL
                        "logic",                          # control-flow only
                    )
                    for t_node_id in transform_sorted:
                        # Skip bridge nodes — they are metadata only
                        t_node_type = transform_node_type_map.get(t_node_id, "")
                        if t_node_type in SKIP_TYPES:
                            continue

                        # Also skip mapping nodes identified by component config
                        t_comp_check = transform_comp_map.get(t_node_id)
                        if t_comp_check and t_comp_check.config and t_comp_check.config.get("mappingConfig"):
                            continue

                        # Skip nodes with connection_id (source connectors dressed as SQL nodes)
                        _t_cfg_check = t_comp_check.config if t_comp_check else {}
                        if _t_cfg_check.get("connection_id") or _t_cfg_check.get("connectionId"):
                            continue

                        t_comp     = transform_comp_map.get(t_node_id)
                        t_comp_cfg = (t_comp.config or {}) if t_comp else {}
                        t_node_data_i = next((n for n in transform_nodes if n["id"] == t_node_id), {})
                        t_merged_cfg  = {
                            **t_node_data_i.get("data", {}).get("config", {}),
                            **t_node_data_i.get("config", {}),
                            **t_comp_cfg,
                        }

                        # 1. Saved component code (reject stubs and non-SELECT SQL)
                        _raw = (t_comp.code or "").strip() if t_comp else ""

                        # Python node detection — route to execute_python_snowpark AFTER SQL CTE
                        _node_lang = (
                            t_merged_cfg.get("codeLanguage") or t_merged_cfg.get("language") or ""
                        ).lower()
                        _py_code = (_raw or t_merged_cfg.get("code") or "").strip()
                        _is_python = _node_lang == "python" or (
                            _py_code and any(
                                p in _py_code for p in (
                                    "df.with_column(", "df.filter(", "df.select(",
                                    "df.drop(", "df.sort(", "df.join(", "df.agg(",
                                    "session.table(", "session.sql(",
                                    ".save_as_table(", ".collect()",
                                    "result = df.", "result=df.",
                                )
                            )
                        )
                        if _is_python and _py_code:
                            # Collect Python nodes — they run AFTER the SQL CTE writes to target.
                            # source_table / target_table patched in after SQL CTE is built.
                            _sub_py_nodes.append({
                                "node_id":   f"{node_id}::py::{t_node_id}",
                                "node_name": self._resolve_node_name(node_def, node_type_from_data),
                                "code":      _py_code,
                            })
                            logger.info(
                                "transformation_sql_nodes: Python node %s queued for Snowpark",
                                t_node_id[:8],
                            )
                            continue

                        def _is_unusable_for_cte(code: str) -> bool:
                            """Return True if `code` cannot be used as a SQL CTE body."""
                            if not code:
                                return True
                            # Reject known stubs
                            if "SELECT 1" in code:
                                return True
                            if "transform-pipeline node" in code or "run-transformation node" in code:
                                return True
                            if "_masked" in code and "* REPLACE" not in code:
                                return True  # old PII format

                            upper = code.upper().lstrip()

                            # Reject DDL/DML that cannot appear in a CTE
                            for bad_prefix in (
                                "COPY INTO", "INSERT INTO", "CREATE ", "DROP ",
                                "TRUNCATE", "MERGE INTO", "UPDATE ", "DELETE ",
                            ):
                                if upper.startswith(bad_prefix):
                                    return True

                            # ── Python code detection ─────────────────────────
                            # Classic Python indicators
                            if "df[" in code or "pandas" in code or "import " in code:
                                return True
                            # Snowpark DataFrame method calls
                            snowpark_patterns = (
                                "df.with_column(",
                                "df.filter(",
                                "df.select(",
                                "df.drop(",
                                "df.rename(",
                                "df.sort(",
                                "df.limit(",
                                "df.join(",
                                "df.union(",
                                "df.distinct(",
                                "df.group_by(",
                                "df.agg(",
                                "df.write.",
                                "session.table(",
                                "session.sql(",
                                "session.create_dataframe(",
                                ".collect()",
                                ".to_pandas()",
                                ".write.mode(",
                                ".save_as_table(",
                                "lit(",     # Snowpark lit() used standalone
                                "col(",     # col() used standalone as function call
                            )
                            for pat in snowpark_patterns:
                                if pat in code:
                                    return True
                            # Detect Python assignment expressions (not SQL)
                            # e.g. "result = df...." or "x = something"
                            import re as _re
                            # A line like `result = df.with_column(...)` — Python assignment
                            if _re.search(r"^\s*\w+\s*=\s*\w+\.", code, _re.MULTILINE):
                                return True
                            # Pure comment stubs
                            lines = [ln.strip() for ln in code.splitlines() if ln.strip()]
                            non_comment = [ln for ln in lines if not ln.startswith("--")]
                            if not non_comment:
                                return True
                            # Default stub placeholders
                            if code.strip() in (
                                "-- Custom SQL\nSELECT * FROM source_data;",
                                "-- Custom SQL\nSELECT * FROM source_data",
                                "SELECT *\nFROM source_data",
                            ):
                                return True
                            return False

                        _stub = _is_unusable_for_cte(_raw)
                        t_code = "" if _stub else _raw

                        # 2. Inline code from config
                        if not t_code:
                            t_code = (t_merged_cfg.get("code") or t_merged_cfg.get("sql") or "").strip()

                        # 3. Code generator fallback (same as bridge inlining path)
                        if not t_code or "{{" in t_code:
                            try:
                                from app.services.pipelines.code_generator import generate_code as _gct
                                from app.schemas.code_generation import CodeGenerationRequest as _CRt
                                t_node_type = t_node_data_i.get("type", "")
                                _req_t = _CRt(
                                    node_type=t_node_type,
                                    node_label=t_node_data_i.get("label", "") or t_node_type,
                                    config=t_merged_cfg,
                                )
                                _gen_t = _gct(_req_t, db)
                                _g = (_gen_t.get("sql") or "").strip()
                                if _g and "No template" not in _g and not _is_unusable_for_cte(_g):
                                    t_code = _g
                                    logger.info(
                                        "transformation_sql_nodes: generated SQL for %s (type=%s, len=%d)",
                                        t_node_id[:8], t_node_type, len(t_code),
                                    )
                                    # Persist so next run uses saved code
                                    try:
                                        if t_comp:
                                            t_comp.code = t_code
                                            db.add(t_comp)
                                        else:
                                            db.add(PipelineComponent(
                                                pipeline_id=transform_pipeline.id,
                                                node_id=t_node_id,
                                                code=t_code, language="sql",
                                                config=t_merged_cfg,
                                                workspace_id=workspace_id,
                                                created_by=None, updated_by=None,
                                            ))
                                        db.commit()
                                    except Exception as _se:
                                        db.rollback()
                                        logger.warning("Failed to persist code for %s: %s", t_node_id[:8], _se)
                            except Exception as _ge:
                                logger.warning("Code gen failed for %s: %s", t_node_id[:8], _ge)

                        if not t_code or "{{" in t_code or "SELECT 1" in t_code:
                            logger.warning(
                                "transformation_sql_nodes: sub-node %s has no usable code — skipping",
                                t_node_id[:8],
                            )
                            continue

                        # Resolve `source_data` with the actual source table ref
                        resolved_code = t_code
                        if "source_data" in resolved_code and source_table_ref:
                            resolved_code = resolved_code.replace("source_data", source_table_ref)

                        transformation_sql_nodes.append({
                            "node_id": f"{node_id}::{t_node_id}",
                            "node_name": self._resolve_node_name(node_def, node_type_from_data),
                            "code": resolved_code,
                        })
                        logger.info(
                            "transformation_sql_nodes: inlined %s (len=%d) preview=%r",
                            t_node_id[:8], len(resolved_code), resolved_code[:80],
                        )

                    # ── 4. Generate final SQL for Table Output node ──
                    if target_table_ref and source_table_ref:
                        # Build final SELECT clause from column mapping pairs
                        if output_col_mapping:
                            select_cols = ", ".join(
                                f'{p["source"]} AS {p["target"]}'
                                for p in output_col_mapping
                                if p.get("source") and p.get("target")
                            ) or "*"
                        else:
                            select_cols = "*"
                        order_clause = f" ORDER BY {output_order_by}" if output_order_by else ""
                        node_name = self._resolve_node_name(node_def, node_type_from_data)

                        # ── Build a CTE chain from standalone transform SELECTs ──
                        # Each transform node emits a bare SELECT. Wrapping them in CTEs
                        # chains their outputs so the final INSERT actually uses transformed data
                        # instead of re-reading from the raw source table.
                        raw_transform_nodes = list(transformation_sql_nodes)
                        transformation_sql_nodes.clear()

                        if raw_transform_nodes:
                            cte_parts = []
                            for i, t_node in enumerate(raw_transform_nodes):
                                sql = t_node["code"].rstrip(";").strip()
                                cte_name = f"__transform_{i}"
                                # Chain: each step after the first reads from the previous CTE
                                if i > 0:
                                    prev_cte = f"__transform_{i - 1}"
                                    sql = sql.replace(source_table_ref, prev_cte)
                                cte_parts.append(f"{cte_name} AS (\n  {sql}\n)")
                            last_cte = f"__transform_{len(cte_parts) - 1}"
                            cte_block = "WITH " + ",\n".join(cte_parts)
                            final_select = f"SELECT {select_cols} FROM {last_cte}{order_clause}"
                        else:
                            # No transform nodes — read directly from source
                            cte_block = ""
                            final_select = f"SELECT {select_cols} FROM {source_table_ref}{order_clause}"

                        def _make_select(where: str = "") -> str:
                            if cte_block:
                                base = f"{cte_block}\n{final_select}"
                            else:
                                base = final_select
                            return f"{base}{' ' + where if where else ''}"

                        if output_node_type == "rewrite-table":
                            write_stmts = _bridge_write_sql(
                                runtime_type=bridge_runtime_type,
                                output_type="rewrite-table",
                                write_mode="overwrite",
                                target=target_table_ref,
                                select_sql=_make_select(),
                            )
                            for ws in write_stmts:
                                transformation_sql_nodes.append({
                                    "node_id": f"{node_id}::table-output",
                                    "node_name": node_name,
                                    "code": ws["code"],
                                })
                        else:
                            write_stmts = _bridge_write_sql(
                                runtime_type=bridge_runtime_type,
                                output_type="table-output",
                                write_mode=output_write_mode,
                                target=target_table_ref,
                                select_sql=_make_select(),
                            )
                            for ws in write_stmts:
                                transformation_sql_nodes.append({
                                    "node_id": f"{node_id}::{ws['id']}",
                                    "node_name": node_name,
                                    "code": ws["code"],
                                })

                    # ── 5. Append Python/Snowpark nodes AFTER the SQL write step ──
                    # Each Python node reads from target_table_ref (just written by the CTE)
                    # and overwrites it with the Snowpark transformation.
                    # The user code uses `df` which is pre-loaded from target_table_ref.
                    for _pyn in _sub_py_nodes:
                        transformation_sql_nodes.append({
                            "node_id":      _pyn["node_id"],
                            "node_name":    _pyn["node_name"],
                            "code":         _pyn["code"],
                            "step_type":    "python_snowpark",
                            "source_table": target_table_ref,   # read from just-written table
                            "target_table": target_table_ref,   # overwrite same table
                            "write_mode":   "overwrite",
                        })
                        logger.info(
                            "Run Transformation: queued Python/Snowpark node %s "
                            "(source=%r target=%r)",
                            _pyn["node_id"][:20], target_table_ref, target_table_ref,
                        )

                    logger.info(
                        "Run Transformation: loaded %d SQL+Python nodes from pipeline %s",
                        len(transformation_sql_nodes),
                        transform_pipeline_id[:8],
                    )
                except Exception as e:
                    logger.error(
                        "Run Transformation: failed to load pipeline %s: %s",
                        transform_pipeline_id,
                        str(e),
                    )

        # ── Build ordered execution plan from topological sort ───────────────
        # Each step carries a step_type so the workflow dispatches correctly.
        # Order is fully driven by sorted_node_ids (the graph topology) — nothing
        # is hard-coded about which type runs first.
        #
        # One source-node may produce ONE step but that step expands to
        # multiple activities (ensure_stage + batch-loop + load_to_target).
        # SQL / mapping / transformation steps each map to one or more activity calls.
        #
        # Lookup maps keyed by the originating node_id for fast joins:
        _source_map:  dict = {c["node_id"]: c for c in source_node_configs}

        # SQL nodes: a single graph-node may produce multiple sql_node_configs entries
        # (e.g. bridge::create + bridge::truncate + bridge::insert).
        # We track the FIRST entry per originating node_id so we can anchor it in the plan.
        _sql_map:     dict = {}   # originating_node_id → [cfg, ...]
        for _sc in sql_node_configs:
            _orig = _sc["node_id"].split("::")[0]
            _sql_map.setdefault(_orig, []).append(_sc)
        # Also track transformation sql nodes (run-transformation outputs) by originating node
        _transform_map: dict = {}
        for _tc in transformation_sql_nodes:
            _orig = _tc["node_id"].split("::")[0]
            _transform_map.setdefault(_orig, []).append(_tc)
        _mapping_map: dict = {c["node_id"]: c for c in mapping_node_configs}

        execution_plan: list[dict] = []
        _used_sql: set = set()
        _used_transform: set = set()
        _used_mapping: set = set()
        _used_source: set = set()

        for nid in sorted_node_ids:
            # Skip start nodes and bridge nodes (they don't execute standalone)
            ntype = next((n.get("type", "") for n in nodes if n["id"] == nid), "")
            if ntype in ("start", "table-input", "multi-table-input",
                         "table-output", "rewrite-table", "table-update"):
                continue

            if nid in _source_map and nid not in _used_source:
                execution_plan.append({"step_type": "source", **_source_map[nid]})
                _used_source.add(nid)

            elif nid in _mapping_map and nid not in _used_mapping:
                execution_plan.append({"step_type": "mapping", **_mapping_map[nid]})
                _used_mapping.add(nid)

            elif nid in _transform_map and nid not in _used_transform:
                for _tc in _transform_map[nid]:
                    # Preserve python_snowpark step_type if already set
                    _st = _tc.get("step_type", "sql")
                    _lang = self._step_type_to_language(_st, _tc)
                    execution_plan.append({**_tc, "step_type": _st, "language": _lang})
                _used_transform.add(nid)

            elif nid in _sql_map and nid not in _used_sql:
                for _sc in _sql_map[nid]:
                    _lang = self._step_type_to_language("sql", _sc)
                    execution_plan.append({"step_type": "sql", "language": _lang, **_sc})
                _used_sql.add(nid)

        # Append any configs not reachable via sorted_node_ids (synthetic IDs like
        # bridge::rewrite, bridge_py::N::..., etc.).
        # Preserve step_type — Python/Snowpark nodes must not be demoted to "sql".
        for _sc in sql_node_configs:
            _orig = _sc["node_id"].split("::")[0]
            if _orig not in _used_sql:
                _st = _sc.get("step_type", "sql")
                _lang = self._step_type_to_language(_st, _sc)
                execution_plan.append({**_sc, "step_type": _st, "language": _lang})
                _used_sql.add(_orig)
        for _tc in transformation_sql_nodes:
            _orig = _tc["node_id"].split("::")[0]
            if _orig not in _used_transform:
                _st = _tc.get("step_type", "sql")  # preserve python_snowpark if set
                _lang = self._step_type_to_language(_st, _tc)
                execution_plan.append({**_tc, "step_type": _st, "language": _lang})
                _used_transform.add(_orig)
        for _mc in mapping_node_configs:
            if _mc["node_id"] not in _used_mapping:
                execution_plan.append({"step_type": "mapping", **_mc})
                _used_mapping.add(_mc["node_id"])

        logger.info(
            "Execution plan (%d steps): %s",
            len(execution_plan),
            [(s["step_type"], s.get("node_name", s.get("node_id", "?"))[:20])
             for s in execution_plan],
        )

        # ─── 5. Start Temporal workflow ───────────────────────────────────
        workflow_id = f"pipeline-{str(pipeline_id)[:8]}-run-{str(transfer_run.id)}"

        workflow_params = {
            "pipeline_id": str(pipeline_id),
            "workspace_id": str(workspace_id),
            "transfer_run_id": str(transfer_run.id),
            "runtime_type": runtime.runtime_type,
            "runtime_config": runtime.config,
            # Legacy buckets kept for backward compat with existing workflows
            "source_nodes": source_node_configs,
            "sql_nodes": sql_node_configs,
            "mapping_nodes": mapping_node_configs,
            "post_mapping_sql_nodes": transformation_sql_nodes,
            # ← Single ordered plan (used by updated workflow)
            "execution_plan": execution_plan,
            "sorted_node_ids": sorted_node_ids,
            "is_dry_run": is_dry_run,
            "dry_run_row_limit": dry_run_row_limit,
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
            execution_timeout=timedelta(hours=6),
            task_timeout=timedelta(seconds=300),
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

    def _resolve_node_name(self, node: dict, node_type: str, component: Any = None) -> str:
        """Resolve a human-friendly name for a pipeline node.

        Priority:
        1. component.config["node_label"] — label explicitly saved with component
        2. node["data"]["label"]           — label from ReactFlow data field
        3. node["label"]                   — top-level CanvasNode label
        4. Default pattern based on node type

        Returns a string truncated to 128 characters.
        """
        _DEFAULT_NAMES: dict[str, str] = {
            "source": "Source Node",
            "source-table": "Source Node",
            "sql": "SQL Node",
            "transform": "SQL Node",
            "mapping": "Mapping Node",
            "run-transformation": "Transformation Node",
        }

        label = None

        def _clean(v: Any) -> str | None:
            return v.strip() if isinstance(v, str) and v.strip() else None

        # Priority 1: component config node_label (most up-to-date)
        if component and hasattr(component, "config") and isinstance(component.config, dict):
            label = _clean(component.config.get("node_label", ""))

        # Priority 2: node["data"]["label"] or node["data"]["name"]
        if not label:
            data = node.get("data") or {}
            label = _clean(data.get("label", "")) or _clean(data.get("name", ""))

        # Priority 3: node["label"] or node["name"]
        if not label:
            label = _clean(node.get("label", "")) or _clean(node.get("name", ""))

        # Priority 4: node["config"]["label"] or node["config"]["name"]
        if not label:
            cfg = node.get("config") or {}
            label = _clean(cfg.get("label", "")) or _clean(cfg.get("name", ""))

        # Priority 5: default by node_type — NEVER fall back to node.id
        if not label:
            label = _DEFAULT_NAMES.get(node_type, node_type or "Node")

        return str(label)[:128]

    def _step_type_to_language(self, step_type: str, step_cfg: dict) -> str:
        """
        Resolve the execution language for an execution_plan step.

        Uses explicit language field if present, otherwise maps step_type
        to the appropriate language identifier for execute_node_code.

        Args:
            step_type: The step_type string (sql, python_snowpark, python, etc.)
            step_cfg: The step configuration dict (may contain 'language' key).

        Returns:
            Language identifier string for the language executor registry.
        """
        # Explicit language field takes priority
        explicit = step_cfg.get("language", "").strip()
        if explicit:
            return explicit

        # Map step_type to language
        _STEP_TYPE_LANGUAGE_MAP = {
            "sql": "sql",
            "python_snowpark": "python_snowpark",
            "python": "python",
            "java": "java",
            "scala": "scala",
            "code": "sql",  # generic code defaults to SQL
        }
        return _STEP_TYPE_LANGUAGE_MAP.get(step_type, "sql")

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
