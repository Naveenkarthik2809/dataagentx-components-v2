"""
Universal component execution activity — wraps component.execute() for Temporal durability.

This single activity replaces the need for separate extract, stage, load, and
execute_node_code activities. Each component owns its own execution logic;
this activity just instantiates and calls it.

Activities:
- execute_component: Universal component execution dispatcher
"""

from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import text
from temporalio import activity

logger = logging.getLogger(__name__)

# Maximum error message size to prevent Temporal payload size limit errors
_MAX_ERROR_LENGTH = 2048


from app.temporal.cancel_phrases import (
    CANCEL_PHRASES as _CANCEL_PHRASES,
    is_query_cancelled_error as _is_query_cancelled_error,
    is_query_cancelled_error_msg as _is_query_cancelled_error_msg,
)


def _update_session_id_in_marker(db: Any, run_id: str, node_id: str, session_id: str) -> None:
    """Add snowflake_session_id to an existing active_queries marker.

    Called from the _on_session_ready callback injected into runtime_config.
    Uses the activity's own DB session — no extra connection needed.
    """
    safe_key = node_id.replace(":", "_").replace("-", "_")
    try:
        db.execute(
            text("""
                UPDATE transfer_runs
                SET metrics = jsonb_set(
                    COALESCE(metrics, '{}'::jsonb),
                    CAST(:path AS text[]),
                    CAST(:value AS jsonb),
                    true
                )
                WHERE id = CAST(:run_id AS uuid)
            """),
            {
                "path": "{active_queries," + safe_key + ",snowflake_session_id}",
                "value": json.dumps(session_id),
                "run_id": run_id,
            },
        )
        db.commit()
    except Exception as e:
        logger.warning(
            "Could not store snowflake_session_id for node %s run %s: %s",
            node_id[:8], run_id[:8], e,
        )


def _write_active_query_marker(db: Any, run_id: str, node_id: str, node_name: str) -> None:
    """Atomically register a node as in-flight inside TransferRun.metrics[active_queries].

    Uses raw PostgreSQL jsonb_set so parallel nodes do not overwrite each other —
    each call is a targeted path-level mutation, not a full JSONB replacement.
    """
    safe_key = node_id.replace(":", "_").replace("-", "_")
    try:
        db.execute(
            text("""
                UPDATE transfer_runs
                SET metrics = jsonb_set(
                    COALESCE(metrics, '{}'::jsonb),
                    CAST(:path AS text[]),
                    CAST(:value AS jsonb),
                    true
                )
                WHERE id = CAST(:run_id AS uuid)
            """),
            {
                "path": "{active_queries," + safe_key + "}",
                "value": json.dumps({
                    "status": "executing",
                    "node_id": node_id,
                    "node_name": node_name,
                    "started_at": datetime.now(timezone.utc).isoformat(),
                }),
                "run_id": run_id,
            },
        )
        db.commit()
    except Exception as e:
        logger.warning("Could not write active query marker for node %s: %s", node_id[:8], e)


def _remove_active_query_marker(db: Any, run_id: str, node_id: str) -> None:
    """Remove a node's in-flight marker from TransferRun.metrics[active_queries]."""
    safe_key = node_id.replace(":", "_").replace("-", "_")
    try:
        db.execute(
            text("""
                UPDATE transfer_runs
                SET metrics = metrics #- CAST(:path AS text[])
                WHERE id = CAST(:run_id AS uuid)
            """),
            {"path": "{active_queries," + safe_key + "}", "run_id": run_id},
        )
        db.commit()
    except Exception:
        pass


def _truncate_error(error: str, max_length: int = _MAX_ERROR_LENGTH) -> str:
    """Truncate error messages to prevent Temporal payload size limit failures."""
    if len(error) <= max_length:
        return error
    return error[:max_length] + f"... [truncated, total {len(error)} chars]"


@activity.defn(name="execute_component")
async def execute_component(params: dict[str, Any]) -> dict[str, Any]:
    """
    Universal component execution activity.

    Instantiates the appropriate component via the factory, builds the
    execution context, and calls component.execute(). Returns the result
    as a serializable dict.

    Heartbeat behavior:
    - Emits structured log entries via activity.heartbeat() for liveness
    - Pushes log entries to Redis stream for real-time SSE delivery

    Input params:
        node_id: str — node identifier
        node_type: str — component type for factory lookup
        config: dict — merged component configuration
        context: dict — serialized ComponentExecutionContext fields:
            pipeline_id, run_id, workspace_id, runtime_type, runtime_config,
            intermediate_dir, input_artifacts, is_dry_run, dry_run_row_limit,
            stage_name, node_name
        workflow_id: str (optional) — workflow ID for Redis log stream

    Output:
        {
            "status": "success" | "failed" | "skipped",
            "output_artifacts": [str],
            "metrics": dict,
            "error": str,
            "metadata": dict,
        }
    """
    node_id = params["node_id"]
    node_type = params["node_type"]
    config = params.get("config", {})
    context_data = params.get("context", {})
    _workflow_id = params.get("workflow_id", "")

    activity.logger.info(
        "execute_component: node=%s type=%s", node_id[:8], node_type
    )

    # Reusable logger for heartbeat + stream push
    from app.temporal.activity_logger import ActivityLogger, format_metrics_detail
    _node_name = context_data.get('node_name', node_type)
    _log = ActivityLogger(_workflow_id, node_id, _node_name)

    _log.log("component_start", f"{_node_name} — Running...")

    # ── 1. Build component instance ───────────────────────────────────────
    from app.services.pipelines.components.factory import build_component

    try:
        component = build_component(node_type)
    except ValueError as e:
        return {
            "status": "failed",
            "output_artifacts": [],
            "metrics": {},
            "error": _truncate_error(f"Component not registered: {e}"),
            "metadata": {},
        }

    if not component.supports_execute():
        return {
            "status": "skipped",
            "output_artifacts": [],
            "metrics": {},
            "error": "",
            "metadata": {"reason": f"Component {node_type} does not support execute()"},
        }

    # ── 2. Build execution context ────────────────────────────────────────
    from app.pipeline.component_context import ComponentExecutionContext

    # For DB access within the activity, create a session
    db = None
    try:
        from app.core.database import SessionLocal
        db = SessionLocal()
    except Exception as db_err:
        activity.logger.warning("Could not create DB session: %s", db_err)

    run_id = context_data.get("run_id", "")

    # Inject _run_id into runtime_config so the provider's create_session()
    # calls tag_session(run_id) and fires the _on_session_ready callback.
    # The callback writes the Snowflake session ID into TransferRun.metrics
    # using the activity's own DB session — no cross-layer DB imports needed.
    runtime_config = dict(context_data.get("runtime_config", {}))
    if run_id:
        runtime_config["_run_id"] = run_id

        def _on_session_ready(snowflake_session_id: str) -> None:
            """Called by create_session() once the Snowflake session is established.

            1. Writes session_id to the active_queries marker so the pause endpoint
               can call SYSTEM$CANCEL_ALL_QUERIES(session_id).
            2. Checks the deferred_cancel flag — set by the pause endpoint when pause
               was triggered before this session existed (race condition). If set,
               cancels the session immediately so the query never starts.
            """
            if not db or not run_id:
                return

            _update_session_id_in_marker(db, run_id, node_id, snowflake_session_id)

            # Deferred cancel: pause was clicked before this session was ready.
            # The pause endpoint could not find a session_id, so it set this flag.
            # Cancel the session now to prevent the query from running.
            try:
                row = db.execute(
                    text(
                        "SELECT metrics->>'deferred_cancel' "
                        "FROM transfer_runs WHERE id = CAST(:run_id AS uuid)"
                    ),
                    {"run_id": run_id},
                ).fetchone()
                if row and row[0] == "true":
                    activity.logger.info(
                        "execute_component: deferred cancel — cancelling session %s "
                        "for run %s before query starts",
                        snowflake_session_id, run_id[:8],
                    )
                    # Import here to avoid circular at module level
                    from app.services.runtimes.providers.snowflake import (
                        SnowflakeRuntimeProvider,
                    )
                    clean_cfg = {
                        k: v for k, v in runtime_config.items()
                        if not k.startswith("_")
                    }
                    cancel_provider = SnowflakeRuntimeProvider(clean_cfg)
                    try:
                        cancel_provider.create_session(clean_cfg)
                        cancel_provider._session.sql(
                            f"SELECT SYSTEM$CANCEL_ALL_QUERIES({int(snowflake_session_id)})"
                        ).collect()
                    except Exception as cancel_err:
                        activity.logger.warning(
                            "execute_component: deferred cancel failed: %s", cancel_err
                        )
                    finally:
                        cancel_provider.close_session()
            except Exception as flag_err:
                activity.logger.warning(
                    "execute_component: could not check deferred_cancel flag: %s",
                    flag_err,
                )

        runtime_config["_on_session_ready"] = _on_session_ready

    context = ComponentExecutionContext(
        pipeline_id=context_data.get("pipeline_id", ""),
        run_id=run_id,
        workspace_id=context_data.get("workspace_id", ""),
        runtime_type=context_data.get("runtime_type", ""),
        runtime_config=runtime_config,
        intermediate_dir=context_data.get("intermediate_dir", "/tmp/dataagentx_intermediate"),
        input_artifacts=context_data.get("input_artifacts", []),
        db=db,
        is_dry_run=context_data.get("is_dry_run", False),
        dry_run_row_limit=context_data.get("dry_run_row_limit", 1),
        stage_name=context_data.get("stage_name"),
        node_id=node_id,
        node_name=context_data.get("node_name", ""),
        pre_filter=context_data.get("pre_filter"),
    )

    # Ensure node_id is in config
    config["node_id"] = node_id

    # ── 3. Execute component ──────────────────────────────────────────────
    # Write an in-flight marker so the pause endpoint can see this node is executing.
    if db and run_id:
        _write_active_query_marker(db, run_id, node_id, context_data.get("node_name", ""))

    try:
        result = await component.execute(config, context)
    except Exception as e:
        if _is_query_cancelled_error(e):
            activity.logger.info(
                "execute_component: node=%s — query cancelled by pause signal", node_id[:8]
            )
            return {
                "status": "cancelled_for_pause",
                "output_artifacts": [],
                "metrics": {},
                "error": "Query cancelled by pipeline pause",
                "metadata": {"cancelled_by": "pause"},
            }
        activity.logger.exception("Component execution failed for %s", node_id[:8])
        return {
            "status": "failed",
            "output_artifacts": [],
            "metrics": {},
            "error": _truncate_error(str(e)),
            "metadata": {},
        }
    finally:
        # Always remove the in-flight marker, whether the activity succeeded or failed.
        if db and run_id:
            _remove_active_query_marker(db, run_id, node_id)
        if db:
            try:
                db.close()
            except Exception:
                pass

    # ── 4. Serialize result ───────────────────────────────────────────────
    activity.logger.info(
        "execute_component: node=%s status=%s rows=%s",
        node_id[:8], result.status, result.metrics.get("row_count", "?"),
    )

    # Many components catch ALL exceptions internally and return
    # ComponentResult.failed(str(e)) — the exception never propagates up to
    # the try/except above. Detect that pattern here so the workflow still
    # knows this failure was caused by a pause-induced query cancellation.
    if result.status == "failed" and result.error and _is_query_cancelled_error_msg(result.error):
        activity.logger.info(
            "execute_component: node=%s — component-level failure is a query "
            "cancellation (caught internally by component)",
            node_id[:8],
        )
        return {
            "status": "cancelled_for_pause",
            "output_artifacts": [],
            "metrics": {},
            "error": "Query cancelled by pipeline pause",
            "metadata": {"cancelled_by": "pause"},
        }

    # Push completion/failure log to Redis for real-time SSE delivery
    if result.status == "failed":
        _log.log(
            "component_failed",
            f"{_node_name} — Failed: {result.error or 'Unknown error'}",
            level="error",
            error=result.error,
        )
    elif result.status == "skipped":
        reason = (result.metadata or {}).get("reason", "skipped")
        _log.log("component_complete", f"{_node_name} — Skipped ({reason})", level="warning")
    else:
        # Push sub-pipeline logs (from Run Transformation / action nodes) in real-time
        sub_logs = (result.metadata or {}).get("sub_logs", [])
        for sub_log in sub_logs:
            _log.log_sub(
                sub_log.get("stage", "component"),
                sub_log.get("message", ""),
                level=sub_log.get("level", "info"),
                node_name=sub_log.get("node_name"),
                node_id=sub_log.get("node_id"),
            )

        # Build completion message with metrics
        _detail_str = format_metrics_detail(result.metrics or {})
        _log.log("component_complete", f"{_node_name} — Completed{_detail_str}")

    return {
        "status": result.status,
        "output_artifacts": result.output_artifacts,
        "metrics": result.metrics,
        "error": _truncate_error(result.error) if result.error else "",
        "metadata": result.metadata,
    }


@activity.defn(name="cleanup_intermediate_artifacts")
async def cleanup_intermediate_artifacts(params: dict[str, Any]) -> dict[str, Any]:
    """
    Cleanup intermediate parquet files after pipeline completion.

    Called at the end of the workflow to remove temporary artifacts.

    Input:
        intermediate_dir: str — directory containing intermediate files
        run_id: str — run identifier (only cleanup files for this run)
    """
    intermediate_dir = params.get("intermediate_dir", "/tmp/dataagentx_intermediate")
    run_id = params.get("run_id", "")

    if not os.path.exists(intermediate_dir):
        return {"status": "ok", "files_removed": 0}

    safe_run = run_id.replace("-", "")[:12] if run_id else ""
    files_removed = 0

    try:
        for fname in os.listdir(intermediate_dir):
            if safe_run and not fname.startswith(safe_run):
                continue
            fpath = os.path.join(intermediate_dir, fname)
            if os.path.isfile(fpath):
                os.remove(fpath)
                files_removed += 1
            elif os.path.isdir(fpath):
                import shutil
                shutil.rmtree(fpath, ignore_errors=True)
                files_removed += 1
    except Exception as e:
        activity.logger.warning("Cleanup failed: %s", e)

    return {"status": "ok", "files_removed": files_removed}



@activity.defn(name="resolve_component_execution_plan")
async def resolve_component_execution_plan(params: dict[str, Any]) -> dict[str, Any]:
    """
    Resolve the pipeline's execution plan: node order, configs, and upstream dependencies.

    Returns a list of steps the workflow can dispatch one-by-one as execute_component activities.
    Also pushes the "Pipeline started" log to Redis for real-time SSE delivery.
    """
    from uuid import UUID
    from app.core.database import SessionLocal
    from app.models.pipeline_components import PipelineComponent
    from app.models.pipelines import Pipeline
    from app.services.pipelines.components.factory import build_component
    from app.services.pipelines.graph import PipelineGraph
    from app.services.pipelines.component_orchestrator import ComponentOrchestrator

    pipeline_id = params["pipeline_id"]
    workspace_id = params["workspace_id"]

    # Push "Pipeline started" log to stream
    _workflow_id = params.get("workflow_id", "")
    _is_dry_run = params.get("is_dry_run", False)
    _mode_label = "DRY RUN" if _is_dry_run else "RUN"

    from app.temporal.activity_logger import ActivityLogger
    _log = ActivityLogger(_workflow_id)
    _log.log("start", f"Pipeline {_mode_label} started")

    db = SessionLocal()
    try:
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == UUID(pipeline_id),
                Pipeline.workspace_id == UUID(workspace_id),
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline:
            return {"steps": [], "error": "Pipeline not found"}

        active_draft = pipeline.drafts[-1] if pipeline.drafts else {}
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        if not nodes:
            return {"steps": [], "error": "Pipeline has no nodes"}

        graph = PipelineGraph(nodes, connections)
        sorted_node_ids = graph.topological_sort()

        components = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == UUID(pipeline_id),
                PipelineComponent.workspace_id == UUID(workspace_id),
                PipelineComponent.deleted_at.is_(None),
            )
            .all()
        )
        component_map = {comp.node_id: comp for comp in components}

        orchestrator = ComponentOrchestrator()
        steps = []

        for node_id in sorted_node_ids:
            node_def = graph.nodes_by_id.get(node_id)
            if not node_def:
                continue

            node_type = node_def.get("type", "")
            if node_type in ("start",):
                continue

            # Merge config
            persisted = component_map.get(node_id)
            node_cfg = node_def.get("config", {}) or {}
            node_data_cfg = node_def.get("data", {}).get("config", {}) or {}
            comp_cfg = (persisted.config or {}) if persisted else {}
            merged_config = {**comp_cfg, **node_data_cfg, **node_cfg}
            merged_config["node_id"] = node_id

            # Resolve qualified type
            resolved_type = orchestrator._resolve_node_type(node_type, merged_config, persisted)

            # Resolve node name
            node_name = orchestrator._resolve_node_name(node_def, persisted)

            # Get upstream node IDs
            upstream_ids = graph.get_upstream_ids(node_id)

            # Get incoming connections (needed for branch-aware routing from reroute nodes)
            incoming_connections = graph.get_incoming_connections(node_id)

            steps.append({
                "node_id": node_id,
                "node_type": resolved_type,
                "node_name": node_name,
                "config": merged_config,
                "upstream_ids": upstream_ids,
                "incoming_connections": incoming_connections,
            })

        # Build execution levels for parallel support
        from app.services.pipelines.component_orchestrator import ComponentOrchestrator
        execution_levels = ComponentOrchestrator._build_execution_levels(
            [s["node_id"] for s in steps], graph
        )
        # Convert to list of lists of node_ids
        level_ids = [[nid for nid in level] for level in execution_levels]

        return {"steps": steps, "execution_levels": level_ids}

    except Exception as e:
        activity.logger.exception("Failed to resolve execution plan")
        return {"steps": [], "error": str(e)[:500]}
    finally:
        db.close()


@activity.defn(name="execute_component_pipeline")
async def execute_component_pipeline(params: dict[str, Any]) -> dict[str, Any]:
    """
    Execute an entire pipeline via ComponentOrchestrator within a single activity.

    Collects per-node logs and returns them so the workflow can emit them
    as queryable log entries for real-time SSE streaming.
    """
    from uuid import UUID
    from app.core.database import SessionLocal
    from app.services.pipelines.component_orchestrator import ComponentOrchestrator

    pipeline_id = params["pipeline_id"]
    workspace_id = params["workspace_id"]
    run_id = params["run_id"]

    activity.logger.info(
        "execute_component_pipeline: pipeline=%s run=%s",
        pipeline_id[:8], run_id[:8],
    )
    activity.heartbeat("Starting component orchestration")

    # Reusable logger for heartbeat + stream push
    from app.temporal.activity_logger import ActivityLogger, format_metrics_detail
    _workflow_id = params.get("workflow_id", "")
    _log = ActivityLogger(_workflow_id)

    # Collect per-node logs for the workflow to replay
    node_logs: list[dict[str, Any]] = []

    def on_node_start(node_id: str, node_name: str):
        _log.log_sub("component_start", f"{node_name} \u2014 Running...", node_name=node_name, node_id=node_id)
        node_logs.append({
            "stage": "component_start",
            "message": f"  \u21b3 {node_name} \u2014 Running...",
            "level": "info",
            "node_name": node_name,
            "node_id": node_id,
        })

    def on_node_complete(node_id: str, node_name: str, result: Any):
        if result.is_failed:
            _log.log_sub("component_failed", f"{node_name} \u2014 Failed: {result.error[:200]}", level="error", node_name=node_name, node_id=node_id, error=result.error[:500])
            node_logs.append({
                "stage": "component_failed",
                "message": f"  \u21b3 {node_name} \u2014 Failed: {result.error[:200]}",
                "level": "error",
                "node_name": node_name,
                "node_id": node_id,
                "error": result.error[:500],
            })
        else:
            detail_str = format_metrics_detail(result.metrics or {})
            _log.log_sub("component_complete", f"{node_name} \u2014 Completed{detail_str}", node_name=node_name, node_id=node_id)
            node_logs.append({
                "stage": "component_complete",
                "message": f"  \u21b3 {node_name} \u2014 Completed{detail_str}",
                "level": "info",
                "node_name": node_name,
                "node_id": node_id,
            })

    db = SessionLocal()
    try:
        orchestrator = ComponentOrchestrator()

        result = await orchestrator.execute_pipeline(
            db=db,
            pipeline_id=UUID(pipeline_id),
            workspace_id=UUID(workspace_id),
            run_id=run_id,
            runtime_type=params.get("runtime_type", ""),
            runtime_config=params.get("runtime_config", {}),
            is_dry_run=params.get("is_dry_run", False),
            dry_run_row_limit=params.get("dry_run_row_limit", 1),
            stage_name=params.get("stage_name"),
            on_node_start=on_node_start,
            on_node_complete=on_node_complete,
        )

        # Update TransferRun status
        from datetime import datetime, timezone
        from app.models.data import TransferRun

        transfer_run = db.query(TransferRun).filter(
            TransferRun.id == UUID(run_id)
        ).first()

        if transfer_run:
            transfer_run.status = "success" if result.is_success else "failed"
            transfer_run.completed_at = datetime.now(timezone.utc)
            transfer_run.duration_ms = result.total_duration_ms
            transfer_run.metrics = {
                **(transfer_run.metrics or {}),
                "total_duration_ms": result.total_duration_ms,
                "node_count": len(result.node_results),
                "execution_mode": "component_orchestrator",
            }
            if result.error:
                transfer_run.error = result.error
            db.commit()

        return {
            "status": result.status,
            "total_duration_ms": result.total_duration_ms,
            "node_count": len(result.node_results),
            "error": result.error,
            "failed_node_id": result.failed_node_id,
            "node_logs": node_logs,
        }

    except Exception as e:
        activity.logger.exception("Component pipeline execution failed")
        node_logs.append({
            "stage": "error",
            "message": f"Pipeline execution error: {str(e)[:200]}",
            "level": "error",
            "node_name": None,
            "node_id": None,
            "error": str(e)[:500],
        })
        # Try to mark TransferRun as failed
        try:
            from app.models.data import TransferRun
            from datetime import datetime, timezone
            transfer_run = db.query(TransferRun).filter(
                TransferRun.id == UUID(run_id)
            ).first()
            if transfer_run:
                transfer_run.status = "failed"
                transfer_run.completed_at = datetime.now(timezone.utc)
                transfer_run.error = str(e)[:500]
                db.commit()
        except Exception:
            pass

        return {
            "status": "failed",
            "total_duration_ms": 0,
            "node_count": 0,
            "error": str(e)[:500],
            "failed_node_id": "",
            "node_logs": node_logs,
        }
    finally:
        db.close()



@activity.defn(name="cleanup_staging_tables")
async def cleanup_staging_tables(params: dict[str, Any]) -> dict[str, Any]:
    """
    Drop all transient staging tables created during a pipeline run.

    Called after pipeline completion (success or failure) to clean up.

    Input:
        runtime_type: str
        runtime_config: dict
        staging_tables: list[str] — table names to drop
    """
    from app.services.runtimes.factory import get_runtime_provider
    from app.temporal.activities._session import create_provider_session

    staging_tables = params.get("staging_tables", [])
    if not staging_tables:
        return {"status": "ok", "tables_dropped": 0}

    try:
        provider = get_runtime_provider(params["runtime_type"], params["runtime_config"])
        create_provider_session(provider, params["runtime_config"])
    except Exception as e:
        activity.logger.warning("Could not connect to runtime for cleanup: %s", e)
        return {"status": "warning", "error": str(e), "tables_dropped": 0}

    dropped = 0
    for table_name in staging_tables:
        try:
            provider.drop_staging_table(table_name)
            dropped += 1
        except Exception as e:
            activity.logger.warning("Failed to drop staging table %s: %s", table_name, e)

    return {"status": "ok", "tables_dropped": dropped}
