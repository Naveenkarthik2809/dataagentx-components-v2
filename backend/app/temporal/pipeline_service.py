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
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session
from temporalio.client import WorkflowExecutionStatus

from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.services.pipelines import config_resolver
from app.services.pipelines.classifier import classify_node
from app.services.pipelines.code_merger import CodeMergerService
from app.services.pipelines.components import build_component
from app.services.pipelines.credential_resolver import inject_credentials, resolve_cloud_credential, resolve_source
from app.services.pipelines.cte_assembler import build_cte_chain
from app.services.pipelines.graph import PipelineGraph
from app.services.pipelines.run_lifecycle import RunLifecycle
from app.services.pipelines.sub_pipeline_inliner import inline_sub_pipeline
from app.temporal.client import get_temporal_client
from app.temporal.task_queues import PIPELINE_EXTRACTION_QUEUE
from app.temporal.workflows.pipeline_extraction import PipelineExtractionWorkflow

logger = logging.getLogger(__name__)

STAGE_NAME_TEMPLATE = "pipeline_{pipeline_id}_extract"

# ── Bridge node type constants ────────────────────────────────────────────────
BRIDGE_INPUT_TYPES = ("table-input", "multi-table-input")
BRIDGE_OUTPUT_TYPES = ("table-output", "rewrite-table", "table-update")
BRIDGE_TYPES = BRIDGE_INPUT_TYPES + BRIDGE_OUTPUT_TYPES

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
    Also checks scriptCode.language for custom:script nodes.
    """
    raw = (
        node_cfg.get("codeLanguage") or node_cfg.get("language")
        or comp_cfg.get("codeLanguage") or comp_cfg.get("language")
        or ""
    ).lower().strip()

    # Check scriptCode.language (custom:script nodes store language there)
    if not raw:
        for cfg in (node_cfg, comp_cfg):
            script_code = cfg.get("scriptCode") or cfg.get("script_code") or {}
            if isinstance(script_code, dict):
                script_lang = (script_code.get("language") or "").lower().strip()
                if script_lang:
                    raw = script_lang
                    break

    if not raw:
        raw = "sql"

    return "python" if raw in ("python", "py", "snowpark") else "sql"


def _resolve_node_code(
    node_def: dict,
    component: Any,
    expected_language: str = "sql",
) -> str:
    """
    Resolve the executable code for a node with full fallback chain.

    Priority (highest first):
      1. component.code when code_modified=True — user hand-edited code in Files view
      2. component.config["code"]  — user-typed code saved via the sidebar
      3. component.config["scriptCode"]["code"] — custom:script nodes
      4. node draft config["code"] / config["sql"]
      5. node draft config["scriptCode"]["code"] — custom:script nodes
      6. component.code            — auto-generated or file-editor code
                                     (rejected if it's a known SQL stub AND
                                      expected_language is 'python')

    Returns an empty string when no usable code is found.
    """
    node_cfg  = node_def.get("config", {}) if node_def else {}
    comp_cfg  = (component.config or {}) if component else {}

    # 1. User hand-edited code (code_modified flag is True) — highest priority
    if component and getattr(component, "code_modified", False):
        comp_code = (getattr(component, "code", None) or "").strip()
        if comp_code and not _is_sql_stub(comp_code):
            return comp_code

    # 2. User-typed code in component.config (highest fidelity after user edits)
    code = (comp_cfg.get("code") or "").strip()
    if code and not _is_sql_stub(code):
        return code

    # 3. scriptCode.code in component config (custom:script nodes)
    for cfg in (comp_cfg, node_cfg):
        script_code = cfg.get("scriptCode") or cfg.get("script_code") or {}
        if isinstance(script_code, dict):
            sc_code = (script_code.get("code") or "").strip()
            if sc_code and not _is_sql_stub(sc_code):
                return sc_code

    # 4. Draft node config inline code
    code = (node_cfg.get("code") or node_cfg.get("sql") or "").strip()
    if code and not _is_sql_stub(code):
        return code

    # 5. component.code (files view / auto-generated)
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
      1. Explicit codeLanguage / language / scriptCode.language set to 'python'
      2. Saved code contains Snowpark API patterns (df.with_column, etc.)
    """
    node_cfg = node_def.get("config", {}) if node_def else {}
    comp_cfg = (component.config or {}) if component else {}

    if _resolve_node_language(node_cfg, comp_cfg) == "python":
        return True

    # Collect all possible code sources (including scriptCode.code for Script nodes)
    code_sources = [
        comp_cfg.get("code", ""),
        node_cfg.get("code", ""),
        getattr(component, "code", "") or "",
    ]
    # Also check scriptCode.code for custom:script nodes
    for cfg in (node_cfg, comp_cfg):
        script_code = cfg.get("scriptCode") or cfg.get("script_code") or {}
        if isinstance(script_code, dict):
            code_sources.append(script_code.get("code", ""))

    # Heuristic: detect Snowpark patterns in any saved code
    for source in code_sources:
        if source and any(pat in source for pat in _SNOWPARK_CALL_PATTERNS):
            return True

    return False


def _quote(name: str) -> str:
    """Quote a SQL identifier to preserve case and handle reserved words."""
    if not name:
        return name
    if name.startswith('"') and name.endswith('"'):
        return name
    return f'"{name}"'


def _is_mapping_node(node_def: dict, component_map: dict) -> bool:
    """Return True if node_def represents a mapping node (by type or config)."""
    if node_def.get("type") == "mapping":
        return True
    comp = component_map.get(node_def.get("id", ""))
    return bool(comp and comp.config and comp.config.get("mappingConfig"))


def _build_write_sql(
    runtime_provider,
    output_type: str,
    write_mode: str,
    target: str,
    select_sql: str,
    order_by: str = "",
) -> list[dict]:
    """
    Generate write statement(s) for a bridge output node.

    Delegates to runtime_provider.build_table_write_sql() when available.
    Falls back to RuntimeProviderBase default logic otherwise.
    """
    if runtime_provider is not None:
        try:
            return runtime_provider.build_table_write_sql(
                output_type=output_type,
                write_mode=write_mode,
                target_table=target,
                select_sql=select_sql,
                order_by=order_by,
            )
        except NotImplementedError:
            pass

    from app.services.runtimes.base import RuntimeProviderBase
    _base = RuntimeProviderBase.__new__(RuntimeProviderBase)
    return _base.build_table_write_sql(
        output_type=output_type,
        write_mode=write_mode,
        target_table=target,
        select_sql=select_sql,
        order_by=order_by,
    )


class TemporalPipelineService:
    """Service for managing pipeline execution via Temporal workflows."""

    async def start_pipeline_execution(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        actor_id: UUID,
        mode: str = "run",
        force: bool = False,
        initial_metrics: dict[str, Any] | None = None,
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
        # ─── 1. Concurrency check + TransferRun creation ────────────────────
        transfer_run = await RunLifecycle().prepare(
            db, pipeline_id, workspace_id, self.get_workflow_status,
            mode=mode, force=force, initial_metrics=initial_metrics,
        )

        is_dry_run = (transfer_run.mode == "dry_run")
        dry_run_row_limit = (transfer_run.metrics or {}).get("row_limit", 1)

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
        from app.services.pipelines.concurrency import ConcurrencyController

        orchestrator = ExecutionOrchestrator(
            code_merger=CodeMergerService(),
            session_pool=SessionPoolManager(),
            concurrency_controller=ConcurrencyController(),
        )
        runtime = orchestrator._resolve_runtime(db, pipeline_id, workspace_id)

        # Get active draft and nodes
        active_draft = pipeline.drafts[-1] if pipeline.drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        # ─── Component Orchestrator (default execution path) ─────────────
        # All pipelines use the component-driven orchestration.
        logger.info(
            "[pipeline-service] Pipeline %s — using ComponentOrchestrator",
            str(pipeline_id)[:8],
        )
        return await self._start_component_orchestration(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            transfer_run=transfer_run,
            runtime=runtime,
            is_dry_run=is_dry_run,
            dry_run_row_limit=dry_run_row_limit,
        )

        # ─── Legacy orchestration (kept for reference, unreachable) ───────

        logger.debug(
            "Pipeline %s: drafts=%d, nodes=%d, types=%s",
            str(pipeline_id)[:8], len(pipeline.drafts or []), len(nodes),
            [(n.get("id", "?")[:8], n.get("type", "?")) for n in nodes],
        )

        # Fetch ALL components for this pipeline (source of truth for execution)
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

        logger.debug(
            "Pipeline %s: %d components, node_ids=%s",
            str(pipeline_id)[:8], len(components), [c.node_id for c in components],
        )

        # ─── Build pipeline graph ─────────────────────────────────────────
        graph = PipelineGraph(nodes, connections)

        # Find source nodes: use classifier + config_resolver (no if/else on type strings)
        source_nodes = []
        sql_nodes = []
        source_node_ids = set()

        for node in nodes:
            node_id = node.get("id", "")
            node_type = node.get("type", "")
            component = component_map.get(node_id)
            comp_cfg = (component.config or {}) if component else {}

            classification = classify_node(
                node_type=node_type,
                component_language=component.language if component else "sql",
                graph_role=graph.graph_role(node_id),
                component_config=comp_cfg,
            )

            if classification.is_skip:
                continue

            # Source detection: classifier says it's a source, OR component has connection_id
            is_source = classification.is_source
            if not is_source:
                # Fallback: check component config for connection_id (most reliable)
                has_conn = bool(config_resolver.get(comp_cfg, "connection_id"))
                if not has_conn:
                    # Also check draft node config
                    node_cfg = node.get("config", {})
                    has_conn = bool(config_resolver.get(node_cfg, "connection_id"))
                is_source = has_conn

            if is_source:
                source_nodes.append(node)
                source_node_ids.add(node_id)
            else:
                sql_nodes.append(node)

        # If draft has no nodes but components exist, create synthetic nodes from components
        if not source_nodes and source_node_ids:
            for comp in components:
                if comp.node_id in source_node_ids:
                    source_nodes.append({"id": comp.node_id, "type": "source-table", "config": comp.config or {}})

        logger.debug(
            "Pipeline %s: source_nodes=%d, sql_nodes=%d, source_ids=%s",
            str(pipeline_id)[:8], len(source_nodes), len(sql_nodes), list(source_node_ids),
        )

        # ─── 4. Build workflow params ─────────────────────────────────────
        # Resolve source connections for source nodes
        source_node_configs = []
        for node in source_nodes:
            component = component_map.get(node["id"])

            # Merge config: draft node config (latest from UI) takes priority
            # over the persisted component config
            draft_node_cfg = node.get("config") or {}
            component_cfg = component.config if (component and component.config) else {}
            cfg = config_resolver.merge(component_cfg, draft_node_cfg)

            if not cfg:
                continue

            # Use config_resolver for case-insensitive key access
            connection_id = config_resolver.get(cfg, "connection_id")
            inline_auth = config_resolver.get(cfg, "auth_config") or config_resolver.get(cfg, "authConfig")

            if not connection_id and not inline_auth:
                continue

            if connection_id:
                source_config, connector_type = self._resolve_source(
                    db, UUID(connection_id), workspace_id
                )
            else:
                # Inline credentials stored directly in node config (new-connection wizard path)
                source_config = inline_auth if isinstance(inline_auth, dict) else {}
                raw_type = node.get("type", "")
                connector_type = raw_type.split(":")[1] if ":" in raw_type else "postgres"
                logger.info(
                    "Source node %s using inline auth config (connector_type=%s)",
                    node["id"][:8], connector_type,
                )

            stage_name = config_resolver.get(cfg, "stage_name") or STAGE_NAME_TEMPLATE.format(pipeline_id=str(pipeline_id)[:8])

            # Resolve target table
            target_table = config_resolver.get(cfg, "target_table")
            target_database = config_resolver.get(cfg, "target_database")
            target_schema = config_resolver.get(cfg, "target_schema")
            if target_database and target_schema and target_table and "." not in target_table:
                target_table = f"{target_database}.{target_schema}.{target_table}"

            # If target_table is still empty, try to resolve from upstream
            # using graph.find_upstream instead of manual BFS
            if not target_table:
                create_table_node = graph.find_upstream(
                    node["id"],
                    lambda n: (n.get("type", "") in ("ddl:create-table", "create-table", "createTable")
                               or (n.get("data", {}).get("node_type", "") in ("create-table", "createTable"))),
                )
                if create_table_node:
                    ct_id = create_table_node.get("id", "")
                    ct_comp = component_map.get(ct_id)
                    ct_cfg = config_resolver.merge(
                        create_table_node.get("config"),
                        create_table_node.get("data", {}).get("config"),
                        ct_comp.config if ct_comp else None,
                    )
                    ct_table = (config_resolver.get(ct_cfg, "table")
                                or config_resolver.get(ct_cfg, "table_name")
                                or config_resolver.get(ct_cfg, "target_table"))
                    ct_db = config_resolver.get(ct_cfg, "database") or runtime.config.get("database", "")
                    ct_schema = config_resolver.get(ct_cfg, "schema") or runtime.config.get("schema", "PUBLIC")
                    if ct_table:
                        if "." in ct_table:
                            target_table = ct_table
                        elif ct_db and ct_schema:
                            target_table = f"{ct_db}.{ct_schema}.{ct_table}"
                        elif ct_schema:
                            target_table = f"{ct_schema}.{ct_table}"
                        else:
                            target_table = ct_table

            # Resolve table_name from selectedTables if not directly set
            table_name = config_resolver.get(cfg, "table_name")
            if not table_name:
                selected_tables = config_resolver.get_any(cfg, "selected_tables") or []
                if selected_tables:
                    table_name = selected_tables[0] if isinstance(selected_tables[0], str) else ""
                else:
                    table_name = ""

            # Parse schema_name from table_name if it contains a dot
            schema_name = config_resolver.get(cfg, "schema_name") or "public"
            if table_name and "." in table_name:
                parts = table_name.split(".", 1)
                schema_name = parts[0]
                table_name = parts[1]

            column_mappings = config_resolver.get_any(cfg, "column_mappings") or []

            # Build extraction query using config_resolver
            mode = config_resolver.get(cfg, "mode") or "basic"
            load_type = config_resolver.get(cfg, "load_type") or "full_load"
            data_selection = config_resolver.get(cfg, "data_selection")
            data_source_filter = config_resolver.get(cfg, "data_source_filter")
            row_limit = config_resolver.get(cfg, "row_limit")

            if mode == "advanced":
                custom_query = config_resolver.get(cfg, "sql_query")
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

            source_node_configs.append({
                "node_id": node["id"],
                "node_name": self._resolve_node_name(node, node.get("type", ""), component),
                "connection_id": connection_id,
                "connector_type": connector_type,
                "source_config": source_config,
                "schema_name": schema_name,
                "table_name": table_name,
                "target_table": target_table,
                "batch_size": config_resolver.get_int(cfg, "batch_size", 1_000_000),
                "cursor_column": config_resolver.get(cfg, "cursor_column") or None,
                "file_format": config_resolver.get(cfg, "file_format") or "parquet",
                "max_retries": config_resolver.get_int(cfg, "max_retries", 3),
                "stage_name": stage_name,
                "column_mappings": column_mappings,
                "custom_query": custom_query,
                "load_type": load_type,
                "data_selection": data_selection,
                "data_source_filter": data_source_filter,
                "row_limit": row_limit,
                "is_dry_run": is_dry_run,
                "dry_run_row_limit": dry_run_row_limit,
            })

        # Collect SQL node code
        sql_node_configs = []
        code_merger = CodeMergerService()
        sorted_node_ids = graph.topological_sort()

        # Track bridge nodes found at the top level of this pipeline
        direct_bridge_input: dict = {}   # {node_id: node_def}
        direct_bridge_output: dict = {}  # {node_id: (node_def, component)}
        # Track run-transformation nodes inlined into the bridge CTE so the
        # run-transformation handler below doesn't execute them a second time
        bridge_inlined_run_transforms: set = set()

        for node_id in sorted_node_ids:
            # Resolve node metadata first — bridge nodes don't need a component record
            node_def = next((n for n in nodes if n["id"] == node_id), {})
            node_type = node_def.get("type", "")
            node_data = node_def.get("data", {})
            node_type_from_data = node_data.get("node_type", "") or node_type

            # Use classifier to determine the node's role
            component = component_map.get(node_id)
            comp_cfg = (component.config or {}) if component else {}
            classification = classify_node(
                node_type=node_type,
                component_language=component.language if component else "sql",
                graph_role=graph.graph_role(node_id),
                component_config=comp_cfg,
            )

            # ── Skip nodes handled by other execution paths ───────────────
            if classification.is_bridge_input:
                direct_bridge_input[node_id] = node_def
                continue
            if classification.is_bridge_output:
                direct_bridge_output[node_id] = (node_def, component)
                continue
            if not component or classification.is_source or node_id in source_node_ids or classification.is_mapping:
                continue

            # Detect transform-pipeline / run-transformation nodes
            is_run_transform = classification.is_sub_pipeline
            _nd_cfg = config_resolver.merge(node_def.get("config"), node_data.get("config"))
            if not is_run_transform:
                # Also detect "action" nodes that are run-transformations
                is_run_transform = (
                    node_type_from_data == "action"
                    and (
                        config_resolver.get(_nd_cfg, "transformation_pipeline_id")
                        or config_resolver.get(comp_cfg, "transformation_pipeline_id")
                    )
                )
            if not is_run_transform:
                # Also detect by transformationPipelineId in config (any node type)
                is_run_transform = bool(
                    config_resolver.get(_nd_cfg, "transformation_pipeline_id")
                    or config_resolver.get(comp_cfg, "transformation_pipeline_id")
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
                        # Resolve qualified component type from config subtype
                        _resolved_type = node_type_from_data
                        if node_type_from_data == "transform-pipeline":
                            _tt = (
                                cfg.get("transformType")
                                or cfg.get("transform_type")
                                or cfg.get("subtype")
                            )
                            if _tt:
                                _resolved_type = f"transform-pipeline:{_tt}"
                        elif node_type_from_data == "custom":
                            _action = cfg.get("action")
                            if _action:
                                _resolved_type = f"custom:{_action}"
                        elif node_type_from_data == "rules":
                            _st = cfg.get("subtype") or "business-rule"
                            _resolved_type = f"rules:{_st}"

                        _component = build_component(_resolved_type)
                        _d_sql = _component.config_to_code(cfg, "sql").strip()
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
                    _parent_name = self._resolve_node_name(node_def, node_type_from_data, component)
                    _inlined = inline_sub_pipeline(
                        db=db,
                        pipeline_id=transform_pipeline_id,
                        workspace_id=workspace_id,
                        parent_node_id=node_id,
                        parent_node_name=_parent_name,
                        code_merger=code_merger,
                        runtime_config=runtime.config if runtime else None,
                    )
                    sql_node_configs.extend(_inlined.sql_nodes)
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

            # ── S3 Load nodes: resolve credentials and generate final SQL ──
            if classification.is_s3_load:
                try:
                    # Merge all config sources
                    _s3_cfg = config_resolver.merge(
                        comp_cfg, node_cfg,
                        node_def.get("config"),
                        node_data.get("config"),
                    )

                    # If targetTable/database are not explicitly set, resolve from downstream Mapping
                    _has_target = (
                        _s3_cfg.get("targetTable") and
                        _s3_cfg.get("targetDatabase")
                    )
                    if not _has_target:
                        _downstream_mapping = graph.find_downstream(
                            node_id,
                            lambda n: _is_mapping_node(n, component_map),
                        )
                        if _downstream_mapping:
                            _ctgt = _downstream_mapping.get("id", "")
                            _dn_comp = component_map.get(_ctgt)
                            _dc = config_resolver.merge(
                                _dn_comp.config if _dn_comp else None,
                                _downstream_mapping.get("config"),
                                _downstream_mapping.get("data", {}).get("config"),
                            )
                            _d_db = config_resolver.get(_dc, "target_database")
                            _d_schema = config_resolver.get(_dc, "target_schema")
                            _d_table = config_resolver.get(_dc, "target_table")

                            if _d_table:
                                _s3_cfg.setdefault("targetTable", _d_table)
                                _s3_cfg.setdefault("targetDatabase", _d_db)
                                _s3_cfg.setdefault("database", _d_db)
                                _s3_cfg.setdefault("targetSchema", _d_schema)
                                _s3_cfg.setdefault("schema", _d_schema)
                                logger.info(
                                    "[s3-load] node=%s target resolved from downstream mapping: %s.%s.%s",
                                    node_id[:8], _d_db, _d_schema, _d_table,
                                )

                    logger.info("[s3-load] node=%s generating SQL from config: stageName=%s, targetTable=%s, credentialId=%s",
                                node_id[:8], _s3_cfg.get("stageName"), _s3_cfg.get("targetTable"), _s3_cfg.get("credentialId"))

                    # Check if this S3 Load has a downstream Mapping node using graph
                    _has_downstream_mapping = graph.find_downstream(
                        node_id,
                        lambda n: _is_mapping_node(n, component_map),
                    ) is not None
                    if _has_downstream_mapping:
                        # Don't run COPY INTO here — the Mapping node will handle it
                        # with proper column mappings. Store stage info for the mapping node.
                        logger.info("[s3-load] node=%s has downstream mapping node — skipping SQL, deferring to mapping", node_id[:8])
                        continue

                    _s3_component = build_component("s3-load")
                    _s3_sql = _s3_component.config_to_code(_s3_cfg, "sql").strip()

                    if _s3_sql:
                        # Resolve credential and inject real values
                        credential_id = config_resolver.get(_s3_cfg, "credential_id")
                        if credential_id and "{{" in _s3_sql:
                            _creds = resolve_cloud_credential(db, credential_id)
                            if _creds:
                                _s3_sql = inject_credentials(_s3_sql, _creds)
                                logger.info("[s3-load] node=%s credentials resolved ✓", node_id[:8])
                            else:
                                logger.warning("[s3-load] node=%s credential %s not found", node_id[:8], credential_id)
                        elif "{{" in _s3_sql:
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

            # For rule/formula nodes always regenerate from current config so that
            # code-generator improvements (e.g. quoted identifiers) apply immediately.
            # Skip only when the user explicitly hand-edited the code (code_modified flag).
            _is_user_modified = component and getattr(component, "code_modified", False)
            if node_type.startswith(("rules", "transform-pipeline")) and not _is_user_modified:
                try:
                    _merged_cfg = {**(component.config or {}), **node_cfg, **comp_cfg}
                    # Resolve qualified type
                    _regen_type = node_type
                    if node_type == "transform-pipeline":
                        _tt = (
                            _merged_cfg.get("transformType")
                            or _merged_cfg.get("transform_type")
                            or _merged_cfg.get("subtype")
                        )
                        if _tt:
                            _regen_type = f"transform-pipeline:{_tt}"
                    elif node_type == "rules":
                        _st = _merged_cfg.get("subtype") or "business-rule"
                        _regen_type = f"rules:{_st}"

                    _regen_comp = build_component(_regen_type)
                    _fresh = _regen_comp.config_to_code(_merged_cfg, "sql").strip()
                    if _fresh and "No template" not in _fresh and "{{" not in _fresh:
                        node_sql_code = _fresh
                        logger.info(
                            "[rules-regen] node=%s (type=%s) regenerated SQL len=%d",
                            node_id[:8], node_type, len(node_sql_code),
                        )
                except Exception as _re_err:
                    logger.warning("[rules-regen] node=%s regen failed: %s — using cached code", node_id[:8], _re_err)

            # Determine target language for this node based on runtime
            _node_language = _resolve_node_language(node_cfg, comp_cfg)

            # If target language is not SQL and we have config, re-compile from config
            if _node_language != "sql" and (comp_cfg or node_cfg):
                try:
                    _merged = {**comp_cfg, **node_cfg}
                    _recompile_component = build_component(node_type)
                    _recompiled = _recompile_component.config_to_code(_merged, _node_language).strip()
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
                    _merged = {**comp_cfg, **node_cfg}
                    # Resolve qualified type from config subtype
                    _resolved_node_type = node_type
                    if node_type == "transform-pipeline":
                        _tt = (
                            _merged.get("transformType")
                            or _merged.get("transform_type")
                            or _merged.get("subtype")
                        )
                        if _tt:
                            _resolved_node_type = f"transform-pipeline:{_tt}"
                    elif node_type == "custom":
                        _action = _merged.get("action")
                        if _action:
                            _resolved_node_type = f"custom:{_action}"
                    elif node_type == "rules":
                        _st = _merged.get("subtype") or "business-rule"
                        _resolved_node_type = f"rules:{_st}"

                    _gen_component = build_component(_resolved_node_type)
                    _generated = _gen_component.config_to_code(_merged, "sql").strip()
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
        # Resolve runtime provider for write SQL generation (if available)
        _bridge_runtime_provider = None
        if runtime:
            try:
                from app.services.runtimes.factory import get_runtime_provider as _get_rp
                _bridge_runtime_provider = _get_rp(runtime.runtime_type, runtime.config)
            except Exception:
                pass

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

                # Append Snowflake Time Travel clause if time_offset is configured
                time_offset = (bi_cfg.get("time_offset") or "").strip()
                if time_offset and source_table_ref:
                    from app.services.runtimes.providers.snowflake import build_time_travel_clause
                    source_table_ref = f"{source_table_ref}{build_time_travel_clause(time_offset)}"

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
                logger.info(
                    "[bridge] ALL sql_node_configs (%d): %s",
                    len(sql_node_configs),
                    [(sc.get("node_name", "?"), len(sc.get("code", ""))) for sc in sql_node_configs],
                )

            if source_table_ref and target_table_ref:
                # 3a. Split nodes into ordered segments: consecutive SQL nodes form
                # a CTE chain, Python nodes break the chain. Each segment executes
                # in pipeline graph order.
                segments: list[dict] = []  # {"type": "sql"|"python", "nodes": [...]}
                for _cfg in sql_node_configs:
                    if _cfg.get("step_type") == "python_snowpark":
                        segments.append({"type": "python", "nodes": [_cfg]})
                    else:
                        # Append to last SQL segment or create new one
                        if segments and segments[-1]["type"] == "sql":
                            segments[-1]["nodes"].append(_cfg)
                        else:
                            segments.append({"type": "sql", "nodes": [_cfg]})

                logger.info(
                    "[bridge-assembly] Split into %d segments: %s",
                    len(segments),
                    [(s["type"], len(s["nodes"]), [n.get("node_name", "?") for n in s["nodes"]]) for s in segments],
                )

                # Clear sql_node_configs — we'll rebuild it with ordered steps
                sql_node_configs.clear()

                # 3b. Replace 'source_data' placeholders in all SQL nodes
                for seg in segments:
                    if seg["type"] == "sql":
                        for cfg_entry in seg["nodes"]:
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

                # 5. Build execution steps respecting segment order.
                # Each SQL segment becomes a CTE chain → write to target.
                # Each Python segment reads from target, transforms, writes back.
                # After the first SQL write, subsequent SQL segments read from target.
                _current_source = source_table_ref
                _all_sql_nodes_for_bridge_steps: list[dict] = []

                for seg_i, seg in enumerate(segments):
                    if seg["type"] == "sql":
                        _all_sql_nodes_for_bridge_steps.extend(seg["nodes"])
                        # Build CTE from this segment's SQL nodes
                        cte_block, final_sel = build_cte_chain(
                            seg["nodes"], _current_source, select_cols, cte_prefix=f"__step"
                        )

                        if is_dry_run and seg_i == len(segments) - 1:
                            final_sel += f" LIMIT {dry_run_row_limit}"

                        def _make_write_sql(cte=cte_block, sel=final_sel):
                            return f"{cte}\n{sel}" if cte else sel

                        # Generate write statement
                        write_stmts = _build_write_sql(
                            _bridge_runtime_provider,
                            output_type=output_node_type,
                            write_mode=output_write_mode,
                            target=target_table_ref,
                            select_sql=_make_write_sql(),
                            order_by=output_order_by if seg_i == len(segments) - 1 else "",
                        )
                        # Use component names for this segment (not "Rewrite Table")
                        _seg_node_names = [n.get("node_name", "?") for n in seg["nodes"]]
                        _seg_display_name = _seg_node_names[0] if len(_seg_node_names) == 1 else _seg_node_names[-1]
                        for ws in write_stmts:
                            sql_node_configs.append({
                                "node_id": ws["id"],
                                "node_name": _seg_display_name,
                                "code": ws["code"],
                                "target_table": target_table_ref,
                                "post_processing": {},
                            })

                        # After first write, subsequent segments read from target
                        _current_source = target_table_ref
                        # After first CREATE OR REPLACE, subsequent writes should also replace
                        output_write_mode = "overwrite"

                    elif seg["type"] == "python":
                        for _py_cfg in seg["nodes"]:
                            _py_synthetic_id = f"bridge_py::{seg_i}::{_py_cfg['node_id']}"
                            sql_node_configs.append({
                                **_py_cfg,
                                "node_id":      _py_synthetic_id,
                                "step_type":    "python_snowpark",
                                "source_table": target_table_ref,
                                "target_table": target_table_ref,
                            })
                            logger.info(
                                "[bridge-assembly] Python node %r in position %d "
                                "(source=target=%r)",
                                _py_cfg.get("node_name", "?"), seg_i, target_table_ref,
                            )
                        # After Python writes to target, next SQL reads from target
                        _current_source = target_table_ref
                        output_write_mode = "overwrite"

                # Collect postProcessing and set bridge_steps on the first step
                raw_transform_nodes = _all_sql_nodes_for_bridge_steps

                # Collect postProcessing config from the bridge output node
                bo_post_proc: dict = {}
                for bo_id_pp, (bo_node_pp, bo_comp_pp) in direct_bridge_output.items():
                    bo_nd_cfg = bo_node_pp.get("config", {})
                    bo_cp_cfg = (bo_comp_pp.config or {}) if bo_comp_pp else {}
                    bo_post_proc = bo_nd_cfg.get("postProcessing") or bo_cp_cfg.get("postProcessing") or {}
                    break

                # 6. Collect names of inlined transform nodes for display in live logs
                transform_names = [
                    {"name": t["node_name"], "node_id": t["node_id"]}
                    for t in raw_transform_nodes if t.get("node_name")
                ]
                source_node_name = next(
                    (self._resolve_node_name(n, n.get("type", ""), component_map.get(n["id"]))
                     for n in direct_bridge_input.values()),
                    "Table Input",
                )
                source_node_id = next(iter(direct_bridge_input.keys()), "")
                output_node_id = next(iter(direct_bridge_output.keys()), "")

                # 7. Set bridge_steps metadata and postProcessing on the first SQL step
                if sql_node_configs:
                    # Only show source and sink in bridge_steps — individual components
                    # emit their own Running/Completed logs during execution
                    sql_node_configs[0]["bridge_steps"] = [
                        {"role": "source", "name": source_node_name, "node_id": source_node_id, "ref": source_table_ref},
                        {"role": "sink", "name": output_node_name, "node_id": output_node_id, "ref": target_table_ref},
                    ]
                    # Last step gets post_processing
                    sql_node_configs[-1]["post_processing"] = bo_post_proc

                logger.info(
                    "[bridge] Execution plan: %d steps — %s",
                    len(sql_node_configs),
                    [(sc.get("node_name", "?"), sc.get("step_type", "sql"), len(sc.get("code", ""))) for sc in sql_node_configs],
                )
                if sql_node_configs:
                    final_sql = sql_node_configs[0]["code"]
                    logger.info("[bridge] Final SQL (step 0):\n%s", final_sql[:800])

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
                # Also detect "custom" or "action" nodes with action="run-transformation"
                is_run_transform = (
                    node_type_from_data in ("custom", "action")
                    and _nd_cfg2.get("action") == "run-transformation"
                )
            if not is_run_transform:
                # Fallback: detect by transformationPipelineId in config
                _comp_cfg2 = component.config if component else {}
                is_run_transform = bool(
                    _nd_cfg2.get("transformationPipelineId")
                    or (_comp_cfg2 or {}).get("transformationPipelineId")
                    or _nd_cfg2.get("transformation_pipeline_id")
                    or (_comp_cfg2 or {}).get("transformation_pipeline_id")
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

                # Load the referenced transformation pipeline and inline its nodes
                try:
                    _inlined = inline_sub_pipeline(
                        db=db,
                        pipeline_id=transform_pipeline_id,
                        workspace_id=workspace_id,
                        parent_node_id=node_id,
                        parent_node_name=self._resolve_node_name(node_def, node_type_from_data),
                        code_merger=code_merger,
                        runtime_config=runtime.config if runtime else None,
                    )
                    source_table_ref = _inlined.source_table_ref
                    target_table_ref = _inlined.target_table_ref
                    output_write_mode = _inlined.output_write_mode
                    output_order_by = _inlined.output_order_by
                    output_col_mapping = _inlined.output_col_mapping
                    output_node_type = _inlined.output_node_type
                    _sub_py_nodes: list[dict] = _inlined.python_nodes

                    # Build this node's output independently — do NOT mutate
                    # the shared transformation_sql_nodes list mid-iteration.
                    # Each run-transformation node produces its own CTE chain.
                    _this_node_sql_nodes = list(_inlined.sql_nodes)
                    logger.info(
                        "Run Transformation: loaded %d SQL + %d Python nodes from pipeline %s",
                        len(_inlined.sql_nodes), len(_sub_py_nodes), transform_pipeline_id[:8],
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
                        node_name = self._resolve_node_name(node_def, node_type_from_data)

                        # Collect sub-node names for per-node logging in the workflow
                        sub_node_steps = [
                            {"node_id": sn["node_id"], "node_name": sn["node_name"]}
                            for sn in _this_node_sql_nodes
                        ]

                        # ── Build a CTE chain from standalone transform SELECTs ──
                        cte_block, final_select = build_cte_chain(
                            _this_node_sql_nodes, source_table_ref, select_cols,
                            order_by=output_order_by, cte_prefix="__transform"
                        )

                        def _make_select(where: str = "") -> str:
                            if cte_block:
                                base = f"{cte_block}\n{final_select}"
                            else:
                                base = final_select
                            return f"{base}{' ' + where if where else ''}"

                        logger.info(
                            "Run Transformation: output_node_type=%r target=%r "
                            "write_mode=%r sql_nodes=%d cte_preview=%r",
                            output_node_type, target_table_ref,
                            output_write_mode, len(_this_node_sql_nodes),
                            (_make_select())[:200],
                        )

                        if output_node_type == "rewrite-table":
                            write_stmts = _build_write_sql(
                                _bridge_runtime_provider,
                                output_type="rewrite-table",
                                write_mode="overwrite",
                                target=target_table_ref,
                                select_sql=_make_select(),
                                order_by=output_order_by,
                            )
                            for ws in write_stmts:
                                transformation_sql_nodes.append({
                                    "node_id": f"{node_id}::table-output",
                                    "node_name": node_name,
                                    "code": ws["code"],
                                    "sub_node_steps": sub_node_steps,
                                    "bridge_steps": [
                                        {"role": "source", "name": node_name, "node_id": node_id, "ref": source_table_ref},
                                        *[{"role": "transform", "name": sn["node_name"], "node_id": sn["node_id"]} for sn in sub_node_steps],
                                        {"role": "sink", "name": node_name, "node_id": f"{node_id}::table-output", "ref": target_table_ref},
                                    ],
                                })
                        else:
                            write_stmts = _build_write_sql(
                                _bridge_runtime_provider,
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
                                    "sub_node_steps": sub_node_steps,
                                    "bridge_steps": [
                                        {"role": "source", "name": node_name, "node_id": node_id, "ref": source_table_ref},
                                        *[{"role": "transform", "name": sn["node_name"], "node_id": sn["node_id"]} for sn in sub_node_steps],
                                        {"role": "sink", "name": node_name, "node_id": f"{node_id}::{ws['id']}", "ref": target_table_ref},
                                    ],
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

        # ── Build execution tree for parallel branch support ─────────────────
        _plan_node_ids: set[str] = set()
        for _s in execution_plan:
            _nid = _s["node_id"]
            base = _nid.split("::")[0] if "::" in _nid else _nid
            _plan_node_ids.add(base)

        _execution_tree: dict | None = graph.build_execution_tree(
            exclude_types={"start"},
            only_node_ids=_plan_node_ids,
        )

        def _tree_has_parallel(tree: dict | None) -> bool:
            if not tree:
                return False
            if tree.get("type") == "parallel":
                return True
            for child in tree.get("steps", []) + tree.get("branches", []):
                if _tree_has_parallel(child):
                    return True
            return False

        if not _execution_tree or not _tree_has_parallel(_execution_tree):
            _execution_tree = None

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
            # ← Execution tree for parallel branch support
            "execution_tree": _execution_tree,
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
        RunLifecycle().finalize(
            db, transfer_run, workflow_id,
            len(source_node_configs), len(sql_node_configs),
        )

        # ─── 7. Return immediately ───────────────────────────────────────
        return {
            "run_id": str(transfer_run.id),
            "workflow_id": workflow_id,
            "status": "running",
            "pipeline_id": str(pipeline_id),
        }

    # ─── Single-Node Execution (via Temporal) ────────────────────────────

    async def start_single_node_execution(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        actor_id: UUID,
        node_id: str,
    ) -> dict[str, Any]:
        """
        Start a single-node execution via Temporal workflow.

        Dynamically resolves any node type (source, mapping, transform, SQL, etc.)
        using the same resolution logic as start_pipeline_execution().

        Creates a TransferRun (mode='node_run'), builds the appropriate execution
        plan step(s), and starts the PipelineExtractionWorkflow.
        Returns immediately with run_id.
        """
        from app.models.data import TransferRun
        from app.services.pipelines.classifier import classify_node

        # 1. Resolve runtime
        orchestrator = self._build_orchestrator()
        runtime = orchestrator._resolve_runtime(db, pipeline_id, workspace_id)

        # 2. Load pipeline draft, node, and component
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

        active_draft = pipeline.drafts[-1] if pipeline.drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])
        node_def = next((n for n in nodes if n.get("id") == node_id), None)
        if not node_def:
            raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found")

        # Fetch component for this node
        component = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.node_id == node_id,
                PipelineComponent.workspace_id == workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .first()
        )

        # Fetch all components (needed for mapping/transform resolution)
        all_components = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.workspace_id == workspace_id,
                PipelineComponent.deleted_at.is_(None),
            )
            .all()
        )
        component_map = {comp.node_id: comp for comp in all_components}

        node_type = node_def.get("type", "")
        node_data = node_def.get("data", {})
        node_type_from_data = node_data.get("node_type", "") or node_type
        node_name = self._resolve_node_name(node_def, node_type, component)
        comp_cfg = (component.config or {}) if component else {}
        node_cfg = node_def.get("config", {})

        # Build graph for upstream/downstream resolution
        graph = PipelineGraph(nodes, connections)

        # Classify the node
        classification = classify_node(
            node_type=node_type,
            component_language=component.language if component else "sql",
            graph_role=graph.graph_role(node_id),
            component_config=comp_cfg,
        )

        # 3. Build execution plan step(s) based on node type
        #
        # For source/mapping nodes, we auto-include the connected counterpart
        # since source extraction alone is useless without loading (mapping),
        # and mapping alone needs the upstream source extraction to have data.
        execution_plan: list[dict[str, Any]] = []

        # Helper: check if a node is a mapping node
        def _is_mapping(n: dict) -> bool:
            nid = n.get("id", "")
            c = component_map.get(nid)
            if n.get("type") == "mapping":
                return True
            return bool(c and c.config and c.config.get("mappingConfig"))

        # Helper: check if a node is a source node
        def _is_source(n: dict) -> bool:
            nt = n.get("type", "")
            return nt in ("source-table", "multi-table-input")

        # ── SOURCE NODE ───────────────────────────────────────────────────
        # When running a source node, also include its downstream mapping
        # so the full extract → load flow completes end-to-end.
        if classification.is_source or node_type in ("source-table",):
            # Build source step
            self._build_source_step(
                execution_plan, node_id, node_name, node_def,
                comp_cfg, node_cfg, db, workspace_id, pipeline_id, runtime,
            )

            # Find downstream mapping node and include it
            downstream_mapping = graph.find_downstream(node_id, _is_mapping)
            if downstream_mapping:
                dm_id = downstream_mapping["id"]
                dm_comp = component_map.get(dm_id)
                dm_name = self._resolve_node_name(downstream_mapping, downstream_mapping.get("type", ""), dm_comp)
                self._build_mapping_step(
                    execution_plan, dm_id, dm_name, downstream_mapping,
                    dm_comp, component_map, runtime, graph, nodes, connections,
                )

        # ── MAPPING NODE ──────────────────────────────────────────────────
        # When running a mapping node, also include its upstream source
        # so data is extracted first before the mapping loads it.
        elif classification.is_mapping or node_type == "mapping":
            # Find upstream source node and include it first
            upstream_source = graph.find_upstream(node_id, _is_source)
            if upstream_source:
                us_id = upstream_source["id"]
                us_comp = component_map.get(us_id)
                us_name = self._resolve_node_name(upstream_source, upstream_source.get("type", ""), us_comp)
                us_comp_cfg = (us_comp.config or {}) if us_comp else {}
                us_node_cfg = upstream_source.get("config", {})
                self._build_source_step(
                    execution_plan, us_id, us_name, upstream_source,
                    us_comp_cfg, us_node_cfg, db, workspace_id, pipeline_id, runtime,
                )

            # Build mapping step
            self._build_mapping_step(
                execution_plan, node_id, node_name, node_def,
                component, component_map, runtime, graph, nodes, connections,
            )

        # ── RUN-TRANSFORMATION / SUB-PIPELINE NODE ────────────────────────
        elif classification.is_sub_pipeline or self._is_run_transform_node(node_type_from_data, node_cfg, comp_cfg):
            cfg = config_resolver.merge(comp_cfg, node_cfg, node_data.get("config"))
            transform_pipeline_id = (
                cfg.get("transformationPipelineId")
                or cfg.get("pipelineId")
                or ""
            )

            if not transform_pipeline_id:
                raise HTTPException(
                    status_code=422,
                    detail=f"Transformation node '{node_name}' has no pipeline configured",
                )

            # Inline the sub-pipeline
            code_merger = CodeMergerService()
            _inlined = inline_sub_pipeline(
                db=db,
                pipeline_id=transform_pipeline_id,
                workspace_id=workspace_id,
                parent_node_id=node_id,
                parent_node_name=node_name,
                code_merger=code_merger,
                runtime_config=runtime.config if runtime else None,
            )

            source_table_ref = _inlined.source_table_ref
            target_table_ref = _inlined.target_table_ref
            output_write_mode = _inlined.output_write_mode
            output_order_by = _inlined.output_order_by
            output_col_mapping = _inlined.output_col_mapping
            output_node_type = _inlined.output_node_type

            if target_table_ref and source_table_ref:
                if output_col_mapping:
                    select_cols = ", ".join(
                        f'{p["source"]} AS {p["target"]}'
                        for p in output_col_mapping
                        if p.get("source") and p.get("target")
                    ) or "*"
                else:
                    select_cols = "*"

                _this_node_sql_nodes = list(_inlined.sql_nodes)

                # Collect sub-node names for per-node logging in the workflow
                sub_node_steps = [
                    {"node_id": sn["node_id"], "node_name": sn["node_name"]}
                    for sn in _this_node_sql_nodes
                ]

                cte_block, final_select = build_cte_chain(
                    _this_node_sql_nodes, source_table_ref, select_cols,
                    order_by=output_order_by, cte_prefix="__transform"
                )

                def _make_select(where: str = "") -> str:
                    if cte_block:
                        base = f"{cte_block}\n{final_select}"
                    else:
                        base = final_select
                    return f"{base}{' ' + where if where else ''}"

                # Resolve runtime provider for write SQL
                _rt_provider = None
                if runtime:
                    try:
                        from app.services.runtimes.factory import get_runtime_provider as _get_rp
                        _rt_provider = _get_rp(runtime.runtime_type, runtime.config)
                    except Exception:
                        pass

                write_stmts = _build_write_sql(
                    _rt_provider,
                    output_type=output_node_type or "table-output",
                    write_mode=output_write_mode,
                    target=target_table_ref,
                    select_sql=_make_select(),
                    order_by=output_order_by,
                )
                for ws in write_stmts:
                    execution_plan.append({
                        "step_type": "sql",
                        "language": "sql",
                        "node_id": f"{node_id}::table-output",
                        "node_name": node_name,
                        "code": ws["code"],
                        "post_processing": {},
                        "sub_node_steps": sub_node_steps,
                        "bridge_steps": [
                            {"role": "source", "name": node_name, "node_id": node_id, "ref": source_table_ref},
                            *[{"role": "transform", "name": sn["node_name"], "node_id": sn["node_id"]} for sn in sub_node_steps],
                            {"role": "sink", "name": node_name, "node_id": f"{node_id}::table-output", "ref": target_table_ref},
                        ],
                    })

            # Append Python/Snowpark nodes
            for _pyn in _inlined.python_nodes:
                execution_plan.append({
                    "step_type": "python_snowpark",
                    "language": "python_snowpark",
                    "node_id": _pyn["node_id"],
                    "node_name": _pyn["node_name"],
                    "code": _pyn["code"],
                    "source_table": target_table_ref or "",
                    "target_table": target_table_ref or "",
                    "write_mode": "overwrite",
                })

        # ── SQL / CODE NODE (generic fallback) ────────────────────────────
        else:
            # Resolve code using same fallback chain as full pipeline run
            expected_language = _resolve_node_language(node_cfg, comp_cfg)

            if _is_python_node(node_def, component):
                code = _resolve_node_code(node_def, component, expected_language="python")
                language = "python_snowpark"
            else:
                code = _resolve_node_code(node_def, component, expected_language="sql")
                language = expected_language

            # If no code from fallback chain, try code generation from config
            if not code or "{{" in code:
                try:
                    _merged = {**comp_cfg, **node_cfg, **(node_data.get("config") or {})}

                    # Resolve full component type: "ddl" + subtype "create-table" → "ddl:create-table"
                    _component_type = node_type
                    _subtype = _merged.get("subtype") or node_data.get("subtype") or ""
                    if _subtype and ":" not in _component_type:
                        _component_type = f"{_component_type}:{_subtype}"

                    # Normalize config keys for component compatibility
                    # Frontend uses camelCase, components expect snake_case
                    if "createTableColumns" in _merged:
                        _merged["columns"] = _merged["createTableColumns"]
                    if "tableName" in _merged and not _merged.get("table_name"):
                        _merged["table_name"] = _merged["tableName"]
                    if "tableType" in _merged and not _merged.get("table_type"):
                        _merged["table_type"] = _merged["tableType"]
                    if "ifNotExists" in _merged and "if_not_exists" not in _merged:
                        _merged["if_not_exists"] = _merged["ifNotExists"]
                    if "primaryKeys" in _merged and not _merged.get("primary_keys"):
                        _merged["primary_keys"] = _merged["primaryKeys"]
                    if "clusteringKeys" in _merged and not _merged.get("clustering_keys"):
                        _merged["clustering_keys"] = _merged["clusteringKeys"]
                    if "dataRetention" in _merged and not _merged.get("data_retention"):
                        _merged["data_retention"] = _merged["dataRetention"]
                    if "maskingPolicy" in _merged and not _merged.get("masking_policy"):
                        _merged["masking_policy"] = _merged["maskingPolicy"]
                    if "schemaName" in _merged and not _merged.get("schema"):
                        _merged["schema"] = _merged["schemaName"]

                    _gen_component = build_component(_component_type)
                    _generated = _gen_component.config_to_code(_merged, language if language == "sql" else "sql").strip()
                    if _generated and "No template" not in _generated and "{{" not in _generated and "SELECT 1" not in _generated:
                        code = _generated
                except Exception:
                    pass

            if not code:
                raise HTTPException(
                    status_code=422,
                    detail=f"Node '{node_name}' has no executable code or configuration",
                )

            execution_plan.append({
                "step_type": "python_snowpark" if language == "python_snowpark" else "sql",
                "language": language,
                "node_id": node_id,
                "node_name": node_name,
                "code": code,
                "source_table": "",
                "target_table": "",
                "write_mode": "overwrite",
                "post_processing": comp_cfg.get("postProcessing") or node_cfg.get("postProcessing") or {},
            })

        # 4. Create TransferRun
        transfer_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="pipeline",
            runner_id=pipeline_id,
            status="running",
            mode="node_run",
            triggered_by="manual",
            started_at=datetime.now(timezone.utc),
            metrics={"node_id": node_id, "node_name": node_name},
            tasks=[],
        )
        db.add(transfer_run)
        db.flush()

        # 5. Build workflow params
        workflow_id = f"node-run-{str(pipeline_id)[:8]}-{node_id[:8]}-{str(transfer_run.id)[:8]}"

        workflow_params = {
            "pipeline_id": str(pipeline_id),
            "workspace_id": str(workspace_id),
            "transfer_run_id": str(transfer_run.id),
            "runtime_type": runtime.runtime_type,
            "runtime_config": runtime.config,
            "execution_plan": execution_plan,
            "sorted_node_ids": [node_id],
            "is_dry_run": False,
        }

        # 6. Start Temporal workflow
        client = await get_temporal_client()

        logger.info(
            "Starting single-node workflow: workflow_id=%s, node=%s, steps=%d",
            workflow_id, node_name, len(execution_plan),
        )

        await client.start_workflow(
            PipelineExtractionWorkflow.run,
            workflow_params,
            id=workflow_id,
            task_queue=PIPELINE_EXTRACTION_QUEUE,
            execution_timeout=timedelta(minutes=30),
            task_timeout=timedelta(seconds=120),
        )

        # 7. Update TransferRun with workflow info
        transfer_run.metrics = {
            **(transfer_run.metrics or {}),
            "workflow_id": workflow_id,
            "execution_mode": "temporal",
        }
        db.flush()

        return {
            "run_id": str(transfer_run.id),
            "workflow_id": workflow_id,
            "status": "running",
            "pipeline_id": str(pipeline_id),
            "node_id": node_id,
            "mode": "node_run",
        }

    def _is_run_transform_node(self, node_type: str, node_cfg: dict, comp_cfg: dict) -> bool:
        """Check if a node is a run-transformation type by its type or config."""
        if node_type in ("run-transformation", "transform-pipeline"):
            return True
        if node_type in ("custom", "action") and node_cfg.get("action") == "run-transformation":
            return True
        return bool(
            node_cfg.get("transformationPipelineId")
            or comp_cfg.get("transformationPipelineId")
            or node_cfg.get("transformation_pipeline_id")
            or comp_cfg.get("transformation_pipeline_id")
        )

    def _build_source_step(
        self,
        execution_plan: list[dict],
        node_id: str,
        node_name: str,
        node_def: dict,
        comp_cfg: dict,
        node_cfg: dict,
        db: Session,
        workspace_id: UUID,
        pipeline_id: UUID,
        runtime: Any,
    ) -> None:
        """Build a source extraction step and append to execution_plan."""
        cfg = config_resolver.merge(comp_cfg, node_cfg)
        connection_id = config_resolver.get(cfg, "connection_id")
        inline_auth = config_resolver.get(cfg, "auth_config") or config_resolver.get(cfg, "authConfig")

        if not connection_id and not inline_auth:
            raise HTTPException(
                status_code=422,
                detail=f"Source node '{node_name}' has no connection configured",
            )

        if connection_id:
            source_config, connector_type = self._resolve_source(
                db, UUID(connection_id), workspace_id
            )
        else:
            source_config = inline_auth if isinstance(inline_auth, dict) else {}
            node_type = node_def.get("type", "")
            connector_type = node_type.split(":")[1] if ":" in node_type else "postgres"

        stage_name = config_resolver.get(cfg, "stage_name") or STAGE_NAME_TEMPLATE.format(pipeline_id=str(pipeline_id)[:8])

        # Resolve table info
        table_name = config_resolver.get(cfg, "table_name")
        if not table_name:
            selected_tables = config_resolver.get_any(cfg, "selected_tables") or []
            if selected_tables:
                table_name = selected_tables[0] if isinstance(selected_tables[0], str) else ""
            else:
                table_name = ""

        schema_name = config_resolver.get(cfg, "schema_name") or "public"
        if table_name and "." in table_name:
            parts = table_name.split(".", 1)
            schema_name = parts[0]
            table_name = parts[1]

        # Resolve target table
        target_table = config_resolver.get(cfg, "target_table")
        target_database = config_resolver.get(cfg, "target_database")
        target_schema = config_resolver.get(cfg, "target_schema")
        if target_database and target_schema and target_table and "." not in target_table:
            target_table = f"{target_database}.{target_schema}.{target_table}"

        # Build extraction query
        mode = config_resolver.get(cfg, "mode") or "basic"
        load_type = config_resolver.get(cfg, "load_type") or "full_load"
        data_selection = config_resolver.get(cfg, "data_selection")
        data_source_filter = config_resolver.get(cfg, "data_source_filter")
        row_limit = config_resolver.get(cfg, "row_limit")

        if mode == "advanced":
            custom_query = config_resolver.get(cfg, "sql_query")
        else:
            select_cols = data_selection if data_selection else "*"
            from_table = f"{schema_name}.{table_name}" if schema_name and table_name else table_name
            where_clause = f" WHERE {data_source_filter}" if data_source_filter else ""
            limit_clause = f" LIMIT {row_limit}" if row_limit else ""
            custom_query = f"SELECT {select_cols} FROM {from_table}{where_clause}{limit_clause}"

        execution_plan.append({
            "step_type": "source",
            "node_id": node_id,
            "node_name": node_name,
            "connection_id": connection_id,
            "connector_type": connector_type,
            "source_config": source_config,
            "schema_name": schema_name,
            "table_name": table_name,
            "target_table": target_table or "",
            "batch_size": config_resolver.get_int(cfg, "batch_size", 1_000_000),
            "cursor_column": config_resolver.get(cfg, "cursor_column") or None,
            "file_format": config_resolver.get(cfg, "file_format") or "parquet",
            "max_retries": config_resolver.get_int(cfg, "max_retries", 3),
            "stage_name": stage_name,
            "column_mappings": config_resolver.get_any(cfg, "column_mappings") or [],
            "custom_query": custom_query,
            "load_type": load_type,
            "data_selection": data_selection,
            "data_source_filter": data_source_filter,
            "row_limit": row_limit,
            "is_dry_run": False,
            "dry_run_row_limit": 1,
        })

    def _build_mapping_step(
        self,
        execution_plan: list[dict],
        node_id: str,
        node_name: str,
        node_def: dict,
        component: Any,
        component_map: dict,
        runtime: Any,
        graph: "PipelineGraph",
        nodes: list[dict],
        connections: list[dict],
    ) -> None:
        """Build a mapping step and append to execution_plan."""
        comp_cfg = (component.config or {}) if component else {}
        node_cfg = node_def.get("config", {})
        node_data = node_def.get("data", {})
        cfg = config_resolver.merge(comp_cfg, node_cfg, node_data.get("config"))

        target_database = cfg.get("targetDatabase", "") or cfg.get("target_database", "")
        target_schema = cfg.get("targetSchema", "") or cfg.get("target_schema", "")
        target_table_name = cfg.get("targetTable", "") or cfg.get("target_table", "")

        if target_database and target_schema and target_table_name:
            full_target = f"{target_database}.{target_schema}.{target_table_name}"
        elif target_schema and target_table_name:
            full_target = f"{target_schema}.{target_table_name}"
        else:
            full_target = target_table_name

        mapping_config = cfg.get("mappingConfig", {}) or {}
        mappings = mapping_config.get("mappings", [])

        # Resolve source table
        source_schema_name = cfg.get("sourceSchemaName", "") or cfg.get("sourceSchema", "") or mapping_config.get("sourceSchema", "")
        source_table_name = cfg.get("sourceTableName", "") or cfg.get("sourceTable", "")
        source_database = cfg.get("sourceDatabase", "") or cfg.get("source_database", "")
        if not source_database and runtime and runtime.config:
            source_database = runtime.config.get("database", "")

        if source_database and source_schema_name and source_table_name:
            full_source = f"{source_database}.{source_schema_name}.{source_table_name}"
        elif source_schema_name and source_table_name:
            full_source = f"{source_schema_name}.{source_table_name}"
        elif source_table_name:
            full_source = source_table_name
        else:
            # Fallback: look for upstream source node's table
            full_source = ""
            for conn in connections:
                conn_target = conn.get("target") or conn.get("target_node") or conn.get("targetNodeId", "")
                conn_source = conn.get("source") or conn.get("source_node") or conn.get("sourceNodeId", "")
                if conn_target == node_id and conn_source:
                    upstream_node = next((n for n in nodes if n["id"] == conn_source), {})
                    upstream_type = upstream_node.get("type", "")
                    if upstream_type in ("source-table", "multi-table-input", "table-input"):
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

        if not full_target:
            raise HTTPException(
                status_code=422,
                detail=f"Mapping node '{node_name}' has no target table configured",
            )

        execution_plan.append({
            "step_type": "mapping",
            "node_id": node_id,
            "node_name": node_name,
            "target_table": full_target,
            "source_table": full_source,
            "column_mappings": mappings,
        })

    def _build_orchestrator(self):
        """Build an ExecutionOrchestrator for runtime resolution."""
        from app.services.pipelines.code_merger import CodeMergerService
        from app.services.pipelines.concurrency import ConcurrencyController
        from app.services.pipelines.execution_orchestrator import ExecutionOrchestrator
        from app.services.runtimes.session_pool import SessionPoolManager

        return ExecutionOrchestrator(
            code_merger=CodeMergerService(),
            session_pool=SessionPoolManager(),
            concurrency_controller=ConcurrencyController(),
        )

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

    # ─── Component Orchestrator Integration ───────────────────────────────

    async def _start_component_orchestration(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        transfer_run: Any,
        runtime: Any,
        is_dry_run: bool = False,
        dry_run_row_limit: int = 1,
    ) -> dict[str, Any]:
        """
        Execute pipeline via ComponentOrchestrator (new component-driven path).

        Starts a Temporal workflow that uses the execute_component activity
        for each node, with parquet files as intermediate handoff.
        """
        from app.services.pipelines.component_orchestrator import ComponentOrchestrator

        run_id = str(transfer_run.id)
        stage_name = f"pipeline_{str(pipeline_id)[:8]}_stage"

        # Build workflow params for the component orchestration workflow
        workflow_params = {
            "pipeline_id": str(pipeline_id),
            "workspace_id": str(workspace_id),
            "transfer_run_id": run_id,
            "runtime_type": runtime.runtime_type if runtime else "",
            "runtime_config": runtime.config if runtime else {},
            "is_dry_run": is_dry_run,
            "dry_run_row_limit": dry_run_row_limit,
            "stage_name": stage_name,
            "execution_mode": "component_orchestrator",
        }

        # Start Temporal workflow
        workflow_id = f"component-pipeline-{pipeline_id}-{run_id[:8]}"

        try:
            client = await get_temporal_client()
            handle = await client.start_workflow(
                PipelineExtractionWorkflow.run,
                workflow_params,
                id=workflow_id,
                task_queue=PIPELINE_EXTRACTION_QUEUE,
                execution_timeout=timedelta(hours=4),
                run_timeout=timedelta(hours=4),
            )

            # Update TransferRun with workflow ID
            transfer_run.metrics = {
                **(transfer_run.metrics or {}),
                "workflow_id": workflow_id,
                "execution_mode": "component_orchestrator",
            }
            db.flush()

            logger.info(
                "[component-orchestration] Started workflow %s for pipeline %s",
                workflow_id, str(pipeline_id)[:8],
            )

            return {
                "run_id": run_id,
                "transfer_run_id": run_id,
                "workflow_id": workflow_id,
                "status": "running",
                "execution_mode": "component_orchestrator",
            }

        except Exception as e:
            logger.error(
                "[component-orchestration] Failed to start workflow: %s", e
            )
            # Fall back: execute directly (non-durable) for development/testing
            logger.info(
                "[component-orchestration] Falling back to direct execution"
            )
            comp_orchestrator = ComponentOrchestrator()
            result = await comp_orchestrator.execute_pipeline(
                db=db,
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                run_id=run_id,
                runtime_type=runtime.runtime_type if runtime else "",
                runtime_config=runtime.config if runtime else {},
                is_dry_run=is_dry_run,
                dry_run_row_limit=dry_run_row_limit,
                stage_name=stage_name,
            )

            # Update TransferRun status
            from datetime import datetime, timezone
            transfer_run.status = "success" if result.is_success else "failed"
            transfer_run.completed_at = datetime.now(timezone.utc)
            transfer_run.metrics = {
                **(transfer_run.metrics or {}),
                "execution_mode": "component_orchestrator_direct",
                "total_duration_ms": result.total_duration_ms,
                "node_count": len(result.node_results),
            }
            if result.error:
                transfer_run.error = result.error
            db.flush()

            return {
                "run_id": run_id,
                "transfer_run_id": run_id,
                "status": result.status,
                "execution_mode": "component_orchestrator_direct",
                "duration_ms": result.total_duration_ms,
            }

    # ─── Private Helpers ──────────────────────────────────────────────────

    def _resolve_source(
        self, db: Session, connection_id: UUID, workspace_id: UUID
    ) -> tuple[dict, str]:
        """Resolve source auth_config and connector_type via ConnectorCatalog slug."""
        return resolve_source(db, connection_id, workspace_id)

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
