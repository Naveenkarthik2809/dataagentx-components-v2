"""
ExecutionOrchestrator — coordinates the full pipeline execution lifecycle.

Manages the end-to-end flow: concurrency check, TransferRun creation,
runtime resolution, code merging, session management, query execution,
metrics collection, and error handling with retry logic.

The orchestrator uses the component factory (build_component) to resolve
each pipeline node to its registered component class. Components generate
executable code via config_to_code(). Nodes are processed in topological
order derived from the pipeline draft's connections.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.data import TransferRun
from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime
from app.services.pipelines.code_merger import CodeMergerService
from app.services.pipelines.components import build_component
from app.services.pipelines.concurrency import ConcurrencyController
from app.services.runtimes.error_classifier import ErrorClassifier
from app.services.runtimes.factory import get_runtime_provider
from app.services.runtimes.session_pool import SessionPoolManager

logger = logging.getLogger(__name__)


@dataclass
class ExecutionOptions:
    """Options for pipeline execution."""

    dry_run: bool = False
    retry_count: int = 0
    pipeline_timeout_ms: Optional[int] = None
    force: bool = False


class ExecutionOrchestrator:
    """Coordinates the full pipeline execution lifecycle."""

    def __init__(
        self,
        code_merger: CodeMergerService,
        session_pool: SessionPoolManager,
        concurrency_controller: ConcurrencyController,
    ):
        self.code_merger = code_merger
        self.session_pool = session_pool
        self.concurrency_controller = concurrency_controller
        self.error_classifier = ErrorClassifier()

    async def execute(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        actor_id: UUID,
        options: ExecutionOptions,
    ) -> TransferRun:
        """
        Full execution flow:
        1. Concurrency check
        2. Create TransferRun record
        3. Resolve system runtime
        4. Code merge (or validate for dry_run)
        5. Get/create session
        6. Execute query (or skip for dry_run)
        7. Collect metrics
        8. Update TransferRun
        """
        start_time = time.time()

        # 1. Concurrency check
        self.concurrency_controller.check_can_execute(
            db=db,
            pipeline_id=pipeline_id,
            workspace_id=workspace_id,
            force=options.force,
        )

        # 2. Create TransferRun record
        mode = "dry_run" if options.dry_run else "run"
        transfer_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="pipeline",
            runner_id=pipeline_id,
            status="running",
            mode=mode,
            triggered_by="manual",
            started_at=datetime.now(timezone.utc),
            metrics={},
            tasks=[],
        )
        db.add(transfer_run)
        db.flush()

        try:
            # 3. Resolve SystemRuntime for the pipeline
            runtime = self._resolve_runtime(db, pipeline_id, workspace_id)

            # 4. Standard code merge (SQL-only pipelines or dry_run validation)
            # Note: Non-dry-run execution with source nodes is handled by
            # TemporalPipelineService directly from the router.
            merged_query = self.code_merger.merge(db, pipeline_id, workspace_id)

            # For dry_run: validate only, skip runtime dispatch
            if options.dry_run:
                provider = get_runtime_provider(
                    runtime.runtime_type, runtime.config
                )
                validation_result = provider.validate_query(merged_query)
                transfer_run.status = "success"
                transfer_run.completed_at = datetime.now(timezone.utc)
                transfer_run.duration_ms = self._calculate_duration_ms(start_time)
                transfer_run.metrics = {
                    "validation": validation_result,
                    "merged_query_length": len(merged_query),
                }
                db.flush()
                return transfer_run

            # 5. Get/create session via session_pool
            provider = get_runtime_provider(
                runtime.runtime_type, runtime.config
            )
            session = self.session_pool.get_session(
                workspace_id=workspace_id,
                runtime_id=runtime.id,
                provider=provider,
                config=runtime.config,
            )

            # 6. Execute query with retry logic
            query_result = await self._execute_with_retry(
                provider=provider,
                merged_query=merged_query,
                options=options,
                workspace_id=workspace_id,
                runtime_id=runtime.id,
            )

            # 7. Collect metrics
            query_ids = query_result.get("query_ids", {})
            execution_metrics = {}
            for node_id, query_id in query_ids.items():
                try:
                    node_metrics = provider.get_execution_metrics(query_id)
                    execution_metrics[node_id] = node_metrics
                except Exception as e:
                    logger.warning(
                        "Failed to collect metrics for node=%s query_id=%s: %s",
                        node_id,
                        query_id,
                        str(e),
                    )
                    execution_metrics[node_id] = {"error": str(e)}

            # 8. Update TransferRun with success
            transfer_run.status = "success"
            transfer_run.completed_at = datetime.now(timezone.utc)
            transfer_run.duration_ms = self._calculate_duration_ms(start_time)
            transfer_run.metrics = {
                "query_ids": query_ids,
                "execution_metrics": execution_metrics,
            }
            db.flush()
            return transfer_run

        except HTTPException:
            # Re-raise HTTP exceptions (validation errors from code_merger, etc.)
            transfer_run.status = "failed"
            transfer_run.completed_at = datetime.now(timezone.utc)
            transfer_run.duration_ms = self._calculate_duration_ms(start_time)
            db.flush()
            raise

        except Exception as e:
            # Classify error and update TransferRun
            error_category = self.error_classifier.classify(e)
            transfer_run.status = "failed"
            transfer_run.error = f"[{error_category}] {str(e)}"
            transfer_run.completed_at = datetime.now(timezone.utc)
            transfer_run.duration_ms = self._calculate_duration_ms(start_time)
            transfer_run.metrics = {
                **transfer_run.metrics,
                "error_category": error_category,
            }
            db.flush()

            # Invalidate session on permanent errors
            if error_category == "permanent":
                # Session is still valid for permanent errors (syntax, etc.)
                pass
            elif error_category in ("transient", "timeout"):
                # For transient/timeout, the session might be compromised
                try:
                    runtime = self._resolve_runtime(db, pipeline_id, workspace_id)
                    self.session_pool.invalidate_session(workspace_id, runtime.id)
                except Exception:
                    pass

            raise HTTPException(
                status_code=500,
                detail={
                    "code": "PIPELINE_EXECUTION_FAILED",
                    "message": str(e),
                    "error_category": error_category,
                },
            )

    async def cancel(
        self, db: Session, run_id: UUID, workspace_id: UUID
    ) -> TransferRun:
        """
        Cancel a running pipeline execution.

        Retrieves running query_ids from TransferRun metrics,
        calls runtime_provider.cancel_query for each,
        and updates TransferRun status to cancelled.
        """
        # Retrieve the TransferRun
        transfer_run = (
            db.query(TransferRun)
            .filter(
                TransferRun.id == run_id,
                TransferRun.workspace_id == workspace_id,
                TransferRun.deleted_at.is_(None),
            )
            .first()
        )

        if transfer_run is None:
            raise HTTPException(status_code=404, detail="Transfer run not found")

        if transfer_run.status != "running":
            raise HTTPException(
                status_code=409,
                detail=f"Cannot cancel run with status '{transfer_run.status}'. Only running executions can be cancelled.",
            )

        # Resolve the runtime to get a provider for cancellation
        pipeline_id = transfer_run.runner_id
        runtime = self._resolve_runtime(db, pipeline_id, workspace_id)
        provider = get_runtime_provider(runtime.runtime_type, runtime.config)

        # Get query_ids from metrics
        query_ids = (transfer_run.metrics or {}).get("query_ids", {})

        # Cancel each running query
        cancelled_queries = {}
        for node_id, query_id in query_ids.items():
            try:
                result = provider.cancel_query(query_id)
                cancelled_queries[node_id] = {
                    "query_id": query_id,
                    "cancelled": result,
                }
            except Exception as e:
                logger.warning(
                    "Failed to cancel query for node=%s query_id=%s: %s",
                    node_id,
                    query_id,
                    str(e),
                )
                cancelled_queries[node_id] = {
                    "query_id": query_id,
                    "cancelled": False,
                    "error": str(e),
                }

        # Update TransferRun status
        transfer_run.status = "cancelled"
        transfer_run.completed_at = datetime.now(timezone.utc)
        transfer_run.duration_ms = int(
            (transfer_run.completed_at - transfer_run.started_at).total_seconds() * 1000
        )
        transfer_run.metrics = {
            **(transfer_run.metrics or {}),
            "cancelled_queries": cancelled_queries,
        }
        db.flush()

        return transfer_run

    async def retry(
        self, db: Session, run_id: UUID, workspace_id: UUID, actor_id: UUID
    ) -> TransferRun:
        """
        Retry a failed pipeline execution.

        Creates a new TransferRun linked to the same pipeline
        and calls runtime_provider.retry_query for failed nodes.
        """
        # Retrieve the original TransferRun
        original_run = (
            db.query(TransferRun)
            .filter(
                TransferRun.id == run_id,
                TransferRun.workspace_id == workspace_id,
                TransferRun.deleted_at.is_(None),
            )
            .first()
        )

        if original_run is None:
            raise HTTPException(status_code=404, detail="Transfer run not found")

        if original_run.status != "failed":
            raise HTTPException(
                status_code=409,
                detail=f"Cannot retry run with status '{original_run.status}'. Only failed executions can be retried.",
            )

        pipeline_id = original_run.runner_id
        start_time = time.time()

        # Create new TransferRun for the retry
        retry_run = TransferRun(
            workspace_id=workspace_id,
            runner_type="pipeline",
            runner_id=pipeline_id,
            status="running",
            mode=original_run.mode,
            triggered_by="manual",
            started_at=datetime.now(timezone.utc),
            metrics={"retry_of": str(run_id)},
            tasks=[],
        )
        db.add(retry_run)
        db.flush()

        try:
            # Resolve runtime
            runtime = self._resolve_runtime(db, pipeline_id, workspace_id)
            provider = get_runtime_provider(runtime.runtime_type, runtime.config)

            # Get failed query_ids from original run
            original_query_ids = (original_run.metrics or {}).get("query_ids", {})
            original_execution_metrics = (original_run.metrics or {}).get(
                "execution_metrics", {}
            )

            # Identify failed nodes
            failed_nodes = {}
            for node_id, node_metrics in original_execution_metrics.items():
                if isinstance(node_metrics, dict) and node_metrics.get("error"):
                    query_id = original_query_ids.get(node_id)
                    if query_id:
                        failed_nodes[node_id] = query_id

            # If no specific failed nodes identified, retry all
            if not failed_nodes:
                failed_nodes = original_query_ids

            # Retry each failed node
            new_query_ids = {}
            retry_metrics = {}
            for node_id, query_id in failed_nodes.items():
                try:
                    result = provider.retry_query(query_id, node_id)
                    new_query_ids[node_id] = result.get("query_id", query_id)
                    retry_metrics[node_id] = result
                except Exception as e:
                    logger.error(
                        "Failed to retry node=%s query_id=%s: %s",
                        node_id,
                        query_id,
                        str(e),
                    )
                    retry_metrics[node_id] = {"error": str(e)}

            # Collect metrics for retried queries
            execution_metrics = {}
            for node_id, query_id in new_query_ids.items():
                try:
                    node_metrics = provider.get_execution_metrics(query_id)
                    execution_metrics[node_id] = node_metrics
                except Exception as e:
                    execution_metrics[node_id] = {"error": str(e)}

            # Update retry run
            has_errors = any(
                isinstance(m, dict) and "error" in m
                for m in retry_metrics.values()
            )
            retry_run.status = "failed" if has_errors else "success"
            retry_run.completed_at = datetime.now(timezone.utc)
            retry_run.duration_ms = self._calculate_duration_ms(start_time)
            retry_run.metrics = {
                "retry_of": str(run_id),
                "query_ids": new_query_ids,
                "execution_metrics": execution_metrics,
                "retry_results": retry_metrics,
            }
            db.flush()
            return retry_run

        except HTTPException:
            retry_run.status = "failed"
            retry_run.completed_at = datetime.now(timezone.utc)
            retry_run.duration_ms = self._calculate_duration_ms(start_time)
            db.flush()
            raise

        except Exception as e:
            error_category = self.error_classifier.classify(e)
            retry_run.status = "failed"
            retry_run.error = f"[{error_category}] {str(e)}"
            retry_run.completed_at = datetime.now(timezone.utc)
            retry_run.duration_ms = self._calculate_duration_ms(start_time)
            retry_run.metrics = {
                **(retry_run.metrics or {}),
                "error_category": error_category,
            }
            db.flush()
            raise HTTPException(
                status_code=500,
                detail={
                    "code": "PIPELINE_RETRY_FAILED",
                    "message": str(e),
                    "error_category": error_category,
                },
            )

    def _resolve_runtime(
        self, db: Session, pipeline_id: UUID, workspace_id: UUID
    ) -> SystemRuntime:
        """Resolve the runtime configuration for pipeline execution.

        Resolution is controlled by RUNTIME_RESOLVE_MODE env var:

        - "system": Build runtime config directly from environment variables.
          Reads SNOWFLAKE_*, DATABRICKS_* etc. from the process environment.
          No DB lookup needed. Used for local dev, CI, single-tenant deployments.

        - "user": Look up WorkspaceServiceConfig from the user's workspace.
          The user configures their runtime credentials via the UI.
          Used for multi-tenant production deployments.

        In both cases, the runtime_type is determined from:
        1. Pipeline.system_runtime_id → SystemRuntime.runtime_type
        2. Fallback: first active SystemRuntime record's type
        3. Final fallback: "snowflake" (default)

        Raises:
            HTTPException(404): If no runtime can be resolved.
        """
        import os
        from app.models.workspace_service_configs import WorkspaceServiceConfig

        resolve_mode = os.environ.get("RUNTIME_RESOLVE_MODE", "system").lower()

        # Determine runtime_type from pipeline or system_runtimes table
        runtime_type = self._determine_runtime_type(db, pipeline_id, workspace_id)

        if resolve_mode == "system":
            # Build config directly from environment variables
            config = self._build_config_from_env(runtime_type)
            if not config:
                raise HTTPException(
                    status_code=404,
                    detail=(
                        f"RUNTIME_RESOLVE_MODE=system but no env vars found for "
                        f"runtime_type '{runtime_type}'. Set the appropriate env vars "
                        f"(e.g., SNOWFLAKE_ACCOUNT, SNOWFLAKE_USER, etc.)."
                    ),
                )

            # Create an in-memory SystemRuntime object (not persisted)
            runtime = SystemRuntime(
                name=f"{runtime_type}_from_env",
                runtime_type=runtime_type,
                config=config,
                status="active",
            )
            # Assign a stable ID so session pool can cache by runtime_id
            runtime.id = UUID("00000000-0000-0000-0000-000000000001")
            logger.info(
                "Resolved runtime from env: type=%s, account=%s",
                runtime_type,
                config.get("account", "N/A"),
            )
            return runtime

        elif resolve_mode == "user":
            # Look up from WorkspaceServiceConfig (user-managed)
            workspace_config = (
                db.query(WorkspaceServiceConfig)
                .filter(
                    WorkspaceServiceConfig.workspace_id == workspace_id,
                    WorkspaceServiceConfig.service_type == runtime_type,
                    WorkspaceServiceConfig.status == "active",
                    WorkspaceServiceConfig.deleted_at.is_(None),
                )
                .first()
            )

            if workspace_config is None:
                raise HTTPException(
                    status_code=404,
                    detail=(
                        f"RUNTIME_RESOLVE_MODE=user but no active WorkspaceServiceConfig "
                        f"found for service_type='{runtime_type}' in this workspace. "
                        f"Configure your runtime credentials in workspace settings."
                    ),
                )

            # Merge credentials + config into a single runtime config
            merged_config = {}
            if workspace_config.config:
                merged_config.update(workspace_config.config)
            if workspace_config.credentials:
                merged_config.update(workspace_config.credentials)

            runtime = SystemRuntime(
                name=workspace_config.name,
                runtime_type=runtime_type,
                config=merged_config,
                status="active",
            )
            runtime.id = workspace_config.id
            logger.info(
                "Resolved runtime from workspace config: type=%s, name=%s",
                runtime_type,
                workspace_config.name,
            )
            return runtime

        else:
            raise HTTPException(
                status_code=500,
                detail=(
                    f"Invalid RUNTIME_RESOLVE_MODE='{resolve_mode}'. "
                    f"Must be 'system' or 'user'."
                ),
            )

    def _determine_runtime_type(
        self, db: Session, pipeline_id: UUID, workspace_id: UUID
    ) -> str:
        """Determine the runtime_type for a pipeline.

        Resolution order:
        1. Pipeline.system_runtime_id → SystemRuntime.runtime_type
        2. Pipeline draft config → system_runtime_id → SystemRuntime.runtime_type
        3. First active SystemRuntime in the system
        4. Default: "snowflake"
        """
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )

        if pipeline is None:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        # 1. Direct FK on pipeline
        if pipeline.system_runtime_id:
            runtime = (
                db.query(SystemRuntime)
                .filter(SystemRuntime.id == pipeline.system_runtime_id)
                .first()
            )
            if runtime:
                return runtime.runtime_type

        # 2. From draft config
        drafts = pipeline.drafts or []
        if drafts:
            active_draft = drafts[-1]
            draft_config = active_draft.get("config", {})
            system_runtime_id = draft_config.get("system_runtime_id")
            if system_runtime_id:
                runtime = (
                    db.query(SystemRuntime)
                    .filter(SystemRuntime.id == system_runtime_id)
                    .first()
                )
                if runtime:
                    return runtime.runtime_type

        # 3. First active system runtime
        runtime = (
            db.query(SystemRuntime)
            .filter(SystemRuntime.status == "active")
            .first()
        )
        if runtime:
            return runtime.runtime_type

        # 4. Default
        return "snowflake"

    def _build_config_from_env(self, runtime_type: str) -> dict:
        """Build runtime config dict from environment variables.

        Reads env vars prefixed with the runtime type:
        - snowflake → SNOWFLAKE_ACCOUNT, SNOWFLAKE_USER, SNOWFLAKE_PAT_TOKEN, etc.
        - databricks → DATABRICKS_HOST, DATABRICKS_TOKEN, etc.

        Returns empty dict if no relevant env vars are found.
        """
        import os

        if runtime_type == "snowflake":
            account = os.environ.get("SNOWFLAKE_ACCOUNT")
            if not account:
                return {}
            return {
                "account": account,
                "user": os.environ.get("SNOWFLAKE_USER", ""),
                "auth_method": os.environ.get("SNOWFLAKE_AUTH_METHOD", "pat"),
                "pat_token": os.environ.get("SNOWFLAKE_PAT_TOKEN", ""),
                "password": os.environ.get("SNOWFLAKE_PASSWORD", ""),
                "role": os.environ.get("SNOWFLAKE_ROLE", ""),
                "warehouse": os.environ.get("SNOWFLAKE_WAREHOUSE", ""),
                "database": os.environ.get("SNOWFLAKE_DATABASE", ""),
                "schema": os.environ.get("SNOWFLAKE_SCHEMA", "PUBLIC"),
            }

        elif runtime_type == "databricks":
            host = os.environ.get("DATABRICKS_HOST")
            if not host:
                return {}
            return {
                "host": host,
                "token": os.environ.get("DATABRICKS_TOKEN", ""),
                "http_path": os.environ.get("DATABRICKS_HTTP_PATH", ""),
                "catalog": os.environ.get("DATABRICKS_CATALOG", ""),
                "schema": os.environ.get("DATABRICKS_SCHEMA", "default"),
            }

        elif runtime_type == "dataagentx":
            # Internal runtime — no external config needed
            return {"runtime_type": "dataagentx"}

        else:
            # Unknown runtime type — try generic prefix
            prefix = runtime_type.upper() + "_"
            config = {}
            for key, value in os.environ.items():
                if key.startswith(prefix):
                    config_key = key[len(prefix):].lower()
                    config[config_key] = value
            return config

    async def _execute_with_retry(
        self,
        provider,
        merged_query: str,
        options: ExecutionOptions,
        workspace_id: UUID,
        runtime_id: UUID,
    ) -> dict:
        """Execute query with retry logic for transient errors.

        Retries up to options.retry_count times for transient errors.
        Fails immediately for permanent or timeout errors.
        """
        last_error: Optional[Exception] = None
        max_attempts = options.retry_count + 1

        for attempt in range(max_attempts):
            try:
                result = provider.execute_query(merged_query)
                return result
            except Exception as e:
                last_error = e
                error_category = self.error_classifier.classify(e)

                if error_category == "permanent":
                    # Permanent errors: fail immediately
                    raise

                if error_category == "timeout":
                    # Timeout errors: fail immediately
                    raise

                # Transient errors: retry if attempts remain
                if attempt < max_attempts - 1:
                    logger.warning(
                        "Transient error on attempt %d/%d, retrying: %s",
                        attempt + 1,
                        max_attempts,
                        str(e),
                    )
                    # Invalidate session and get a fresh one for retry
                    self.session_pool.invalidate_session(workspace_id, runtime_id)
                    self.session_pool.get_session(
                        workspace_id, runtime_id, provider, provider.config
                        if hasattr(provider, "config")
                        else {}
                    )
                else:
                    # All retries exhausted
                    raise

        # Should not reach here, but just in case
        raise last_error  # type: ignore[misc]

    # ─── Pipeline Type Validation ────────────────────────────────────────────────

    # Pipeline type validation is now handled by each component's
    # get_supported_pipeline_types() method via the component factory.
    SUPPORTED_PIPELINE_TYPES: set[str] = {"orchestration", "transformation"}

    def _validate_pipeline_type_constraints(
        self,
        pipeline_type: str,
        nodes: list[dict[str, Any]],
    ) -> None:
        """Validate that pipeline nodes conform to the pipeline type's constraints.

        Uses the component factory to check each node's supported pipeline types
        instead of hardcoded allowlists.

        Args:
            pipeline_type: The pipeline's type ("orchestration" or "transformation").
            nodes: List of node dicts from the pipeline draft.

        Raises:
            ValueError: If pipeline_type is unsupported or a node uses a
                disallowed type for the pipeline.
        """
        if pipeline_type not in self.SUPPORTED_PIPELINE_TYPES:
            raise ValueError(f"Unsupported pipeline_type: {pipeline_type}")

        for node in nodes:
            node_data = node.get("data", {})
            node_type = node_data.get("node_type") or node.get("type", "")
            if not node_type:
                continue
            try:
                component = build_component(node_type)
            except ValueError:
                # Unknown node type — skip validation (will fail at execution)
                continue
            supported = component.get_supported_pipeline_types()
            if pipeline_type not in supported:
                raise ValueError(
                    f"Node type '{node_type}' is not allowed in "
                    f"'{pipeline_type}' pipelines. "
                    f"Supported pipeline types for this node: {supported}"
                )

    # ─── Topological Execution Engine ───────────────────────────────────────────

    async def _execute_topological(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        runtime: SystemRuntime,
        transfer_run: TransferRun,
        options: ExecutionOptions,
        start_time: float,
    ) -> TransferRun:
        """Execute pipeline nodes in topological order using the node dispatch map.

        This is the primary execution mechanism for all pipeline types. It:
        1. Loads the pipeline's active draft (nodes + connections)
        2. Validates pipeline type constraints (node type allowlists)
        3. Computes topological order via Kahn's algorithm
        4. For each node in order, resolves the executor from NODE_EXECUTOR_MAP
        5. Instantiates the executor with the runtime provider and config
        6. Calls executor.execute(config, dry_run) and stores the result

        Both orchestration and transformation pipelines use the same topological
        sort and node dispatch mechanism — the difference is in which node types
        are valid within each pipeline type.

        This method is generic and future-proof — adding a new node type only
        requires registering it in NODE_EXECUTOR_MAP with a conforming executor
        and adding it to the appropriate pipeline type's allowed set.

        Args:
            db: Database session.
            pipeline_id: UUID of the pipeline to execute.
            workspace_id: UUID of the workspace owning the pipeline.
            runtime: Resolved SystemRuntime with connection config.
            transfer_run: The TransferRun record tracking this execution.
            options: Execution options (dry_run, retry_count, etc.).
            start_time: Timestamp when execution started (for duration calc).

        Returns:
            Updated TransferRun with execution results and metrics.

        Raises:
            ValueError: If pipeline_type is unsupported, a node type is not
                allowed for the pipeline type, or a node type has no registered
                executor.
            HTTPException: If the pipeline or draft is invalid.
        """
        # 1. Load pipeline and active draft
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if pipeline is None:
            raise HTTPException(status_code=404, detail="Pipeline not found")

        drafts = pipeline.drafts or []
        if not drafts:
            raise HTTPException(
                status_code=422, detail="Pipeline has no drafts"
            )

        active_draft = drafts[-1]
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        if not nodes:
            raise HTTPException(
                status_code=422, detail="Pipeline draft has no nodes"
            )

        # 2. Validate pipeline type constraints
        pipeline_type = getattr(pipeline, "pipeline_type", "orchestration")
        self._validate_pipeline_type_constraints(pipeline_type, nodes)

        logger.info(
            "Executing %s pipeline %s with %d nodes",
            pipeline_type,
            pipeline_id,
            len(nodes),
        )

        # 3. Compute topological order from nodes + connections
        node_ids = [node["id"] for node in nodes]
        edges: list[tuple[str, str]] = []
        for conn in connections:
            source = conn.get("source") or conn.get("source_node")
            target = conn.get("target") or conn.get("target_node")
            if source and target:
                edges.append((source, target))

        sorted_node_ids = self.code_merger._topological_sort(node_ids, edges)

        # Build lookup maps
        nodes_by_id: dict[str, dict[str, Any]] = {
            node["id"]: node for node in nodes
        }

        # 2b. Validate pipeline-type-specific structural constraints
        self._validate_pipeline_constraints(
            pipeline=pipeline,
            nodes=nodes,
            nodes_by_id=nodes_by_id,
            edges=edges,
        )

        # 4. Get runtime provider
        provider = get_runtime_provider(runtime.runtime_type, runtime.config)
        runtime_config: dict[str, Any] = runtime.config or {}

        # 4. Execute each node in topological order
        node_results: dict[str, dict[str, Any]] = {}

        for node_id in sorted_node_ids:
            node = nodes_by_id.get(node_id, {})
            node_data = node.get("data", {})
            node_type = node_data.get("node_type") or node.get("type", "")

            # Resolve component from the factory
            try:
                component = build_component(node_type)
            except ValueError as e:
                raise ValueError(
                    f"No component registered for node_type: {node_type}"
                ) from e

            # Get node config from the node data
            config: dict[str, Any] = node_data.get("config", {})

            # Merge and normalize config using the component
            merged_config = component.merge_config(
                node_data_config=config,
                node_config=node_data.get("node_config"),
                component_config=node_data.get("component_config"),
            )
            normalized_config = component.normalize_config(merged_config)

            # Check if this node is executable
            capabilities = component.get_capabilities()
            if not capabilities.is_executable:
                logger.info("Skipping non-executable node %s (type=%s)", node_id, node_type)
                node_results[node_id] = {"status": "skipped", "reason": "non-executable"}
                continue

            # Generate code using the component factory
            target_language = "sql"  # Default target language
            logger.info(
                "Executing node %s (type=%s) in topological order",
                node_id,
                node_type,
            )

            try:
                code = component.config_to_code(normalized_config, target_language)
            except ValueError as e:
                logger.error("Code generation failed for node %s: %s", node_id, e)
                node_results[node_id] = {"status": "failed", "error": str(e)}
                raise

            # Execute the generated code
            if options.dry_run:
                # Dry run: validate without executing
                try:
                    validation_errors = component.validate_config(normalized_config)
                    if validation_errors:
                        node_results[node_id] = {
                            "status": "validation_failed",
                            "errors": validation_errors,
                            "code": code,
                        }
                    else:
                        result = provider.validate_query(code)
                        node_results[node_id] = {"status": "validated", "code": code, "result": result}
                except Exception as e:
                    node_results[node_id] = {"status": "validation_failed", "error": str(e), "code": code}
            else:
                # Full execution
                try:
                    result = provider.execute_query(code)
                    node_results[node_id] = {"status": "success", "code": code, "result": result}
                except Exception as e:
                    logger.error("Node %s execution failed: %s", node_id, e)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    raise

        # 5. Update TransferRun with results
        transfer_run.status = "success"
        transfer_run.completed_at = datetime.now(timezone.utc)
        transfer_run.duration_ms = self._calculate_duration_ms(start_time)

        existing_metrics = dict(transfer_run.metrics or {})
        existing_metrics.update({
            "execution_mode": "topological",
            "node_results": node_results,
        })
        transfer_run.metrics = existing_metrics
        db.flush()

        return transfer_run

    # ─── Nested Pipeline Execution Support ────────────────────────────────────

    def _build_nested_pipeline_service(
        self,
        db: Session,
        workspace_id: UUID,
        runtime: SystemRuntime,
        options: "ExecutionOptions",
    ) -> Any:
        """Build a pipeline service adapter for RunTransformationExecutor.

        Creates a lightweight adapter that satisfies the PipelineServiceProtocol
        expected by RunTransformationExecutor. When called, it recursively
        executes the referenced transformation pipeline using the same runtime
        context and execution options.

        Args:
            db: Active database session.
            workspace_id: Current workspace UUID.
            runtime: Resolved SystemRuntime for the current execution.
            options: Current execution options (dry_run, etc.).

        Returns:
            An object with an execute_pipeline(pipeline_id) method.
        """

        orchestrator = self

        class _NestedPipelineService:
            """Adapter that triggers nested pipeline execution."""

            def execute_pipeline(
                self,
                pipeline_id: str,
                state_variables: list[dict[str, str]] | None = None,
                state_tables: list[dict[str, Any]] | None = None,
            ) -> dict[str, Any]:
                """Execute a transformation pipeline by ID.

                Args:
                    pipeline_id: UUID string of the pipeline to execute.
                    state_variables: Optional list of key-value dicts to inject
                        as state variables into the nested pipeline execution context.
                    state_tables: Optional list of table dicts (columns + rows) to
                        inject as state tables into the nested pipeline execution context.

                Returns:
                    Result dict with run_id and status.
                """
                import asyncio
                import time as _time
                from uuid import UUID as _UUID

                target_pipeline_id = _UUID(pipeline_id)

                # Create a nested TransferRun for the transformation pipeline
                nested_run = TransferRun(
                    workspace_id=workspace_id,
                    runner_type="pipeline",
                    runner_id=target_pipeline_id,
                    status="running",
                    mode="run" if not options.dry_run else "dry_run",
                    triggered_by="nested",
                    started_at=datetime.now(timezone.utc),
                    metrics={
                        "state_variables": state_variables or [],
                        "state_tables": state_tables or [],
                    },
                    tasks=[],
                )
                db.add(nested_run)
                db.flush()

                start = _time.time()

                try:
                    # Use the same orchestrator to execute the nested pipeline
                    # via _execute_topological (recursive call)
                    loop = asyncio.get_event_loop()
                    if loop.is_running():
                        # We're already in an async context — create a task
                        import concurrent.futures
                        with concurrent.futures.ThreadPoolExecutor() as pool:
                            result = pool.submit(
                                asyncio.run,
                                orchestrator._execute_topological(
                                    db=db,
                                    pipeline_id=target_pipeline_id,
                                    workspace_id=workspace_id,
                                    runtime=runtime,
                                    transfer_run=nested_run,
                                    options=options,
                                    start_time=start,
                                ),
                            ).result()
                    else:
                        result = asyncio.run(
                            orchestrator._execute_topological(
                                db=db,
                                pipeline_id=target_pipeline_id,
                                workspace_id=workspace_id,
                                runtime=runtime,
                                transfer_run=nested_run,
                                options=options,
                                start_time=start,
                            )
                        )

                    return {
                        "run_id": str(nested_run.id),
                        "status": nested_run.status,
                    }
                except Exception as e:
                    nested_run.status = "failed"
                    nested_run.error = str(e)
                    nested_run.completed_at = datetime.now(timezone.utc)
                    db.flush()
                    raise

        return _NestedPipelineService()

    # ─── Pipeline Constraint Validation ────────────────────────────────────────

    def _validate_pipeline_constraints(
        self,
        pipeline: Pipeline,
        nodes: list[dict[str, Any]],
        nodes_by_id: dict[str, dict[str, Any]],
        edges: list[tuple[str, str]],
    ) -> None:
        """Validate pipeline-type-specific structural constraints.

        Dispatches to the appropriate validator based on pipeline_type.
        This is the extension point for adding new pipeline type validations.

        Args:
            pipeline: The Pipeline model instance.
            nodes: List of node dicts from the active draft.
            nodes_by_id: Lookup map of node_id → node dict.
            edges: List of (source_id, target_id) tuples from connections.

        Raises:
            ValueError: If any structural constraint is violated.
        """
        pipeline_type = getattr(pipeline, "pipeline_type", "orchestration")

        if pipeline_type == "transformation":
            self._validate_transformation_pipeline(nodes, nodes_by_id, edges)
        elif pipeline_type == "orchestration":
            # Orchestration-specific validations can be added here in the future
            pass
        # Unknown pipeline types are allowed to pass through without validation
        # (the pipeline_type CHECK constraint on the model handles invalid values)

    def _validate_transformation_pipeline(
        self,
        nodes: list[dict[str, Any]],
        nodes_by_id: dict[str, dict[str, Any]],
        edges: list[tuple[str, str]],
    ) -> None:
        """Validate structural constraints specific to transformation pipelines.

        Constraints:
        - Table-input and multi-table-input nodes must be entry points
          (i.e., they must have zero incoming connections).

        Args:
            nodes: List of node dicts from the active draft.
            nodes_by_id: Lookup map of node_id → node dict.
            edges: List of (source_id, target_id) tuples from connections.

        Raises:
            ValueError: If a table-input node has incoming connections.
        """
        self._validate_table_input_entry_points(nodes, edges)

    def _validate_table_input_entry_points(
        self,
        nodes: list[dict[str, Any]],
        edges: list[tuple[str, str]],
    ) -> None:
        """Verify that table-input nodes have no incoming connections.

        In transformation pipelines, table-input and multi-table-input nodes
        serve as entry points (source nodes) and must not have upstream
        connections. Having incoming connections would indicate an invalid
        pipeline structure.

        Args:
            nodes: List of node dicts from the active draft.
            edges: List of (source_id, target_id) tuples from connections.

        Raises:
            ValueError: If any table-input or multi-table-input node has
                incoming connections.
        """
        # Identify table-input node IDs
        table_input_types = ("table-input", "multi-table-input")
        table_input_node_ids: set[str] = set()

        for node in nodes:
            node_data = node.get("data", {})
            node_type = node_data.get("node_type") or node.get("type", "")
            if node_type in table_input_types:
                table_input_node_ids.add(node["id"])

        if not table_input_node_ids:
            return

        # Check if any edge targets a table-input node
        for source_id, target_id in edges:
            if target_id in table_input_node_ids:
                raise ValueError(
                    "Table input nodes must be entry points (no incoming "
                    "connections) in transformation pipelines"
                )

    # ─── Per-Node Execution (source node batch extraction) ────────────────────

    def _pipeline_has_source_nodes(
        self, db: Session, pipeline_id: UUID, workspace_id: UUID
    ) -> bool:
        """Check if the pipeline's active draft contains source-table nodes."""
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline or not pipeline.drafts:
            return False

        active_draft = pipeline.drafts[-1]
        nodes = active_draft.get("nodes", [])

        for node in nodes:
            node_type = node.get("type", "")
            base_type = node.get("base_type", "")
            # Match source-table nodes
            if node_type in ("source", "source-table") or base_type.startswith("source-table"):
                return True

        return False

    async def _execute_per_node(
        self,
        db: Session,
        pipeline_id: UUID,
        workspace_id: UUID,
        runtime: SystemRuntime,
        transfer_run: TransferRun,
        options: ExecutionOptions,
        start_time: float,
    ) -> TransferRun:
        """
        Execute pipeline nodes sequentially in topological order.

        Source-table nodes trigger batch extraction via Temporal workflows.
        Table-input / multi-table-input nodes generate and execute SQL via
        the TableInputNodeExecutor.
        All other nodes execute their SQL code directly on the runtime.
        """
        from app.models.pipeline_components import PipelineComponent
        from app.services.pipelines.node_executors.source_executor import SourceNodeExecutor
        from app.services.pipelines.node_executors.table_input_executor import TableInputNodeExecutor
        from app.temporal.pipeline_service import TemporalPipelineService

        # Get pipeline and active draft
        pipeline = (
            db.query(Pipeline)
            .filter(
                Pipeline.id == pipeline_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )
        active_draft = pipeline.drafts[-1]
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        # Topological sort (reuse CodeMergerService logic) — skip start nodes
        node_ids = [node["id"] for node in nodes if node.get("type") != "start"]
        edges = []
        for conn in connections:
            source = conn.get("source") or conn.get("source_node")
            target = conn.get("target") or conn.get("target_node")
            if source and target:
                edges.append((source, target))

        sorted_node_ids = self.code_merger._topological_sort(node_ids, edges)

        # Build node lookup: id → node definition
        node_map = {node["id"]: node for node in nodes}

        # Fetch all components for this pipeline
        components = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.workspace_id == workspace_id,
                PipelineComponent.deleted_at.is_(None),
                PipelineComponent.node_id.in_(sorted_node_ids),
            )
            .all()
        )
        component_map = {comp.node_id: comp for comp in components}

        # Get runtime provider with session
        provider = get_runtime_provider(runtime.runtime_type, runtime.config)
        self.session_pool.get_session(
            workspace_id=workspace_id,
            runtime_id=runtime.id,
            provider=provider,
            config=runtime.config,
        )

        # Execute nodes sequentially
        node_results = {}
        query_ids = {}

        for node_id in sorted_node_ids:
            node_def = node_map.get(node_id, {})
            component = component_map.get(node_id)
            node_type = node_def.get("type", "")
            base_type = node_def.get("base_type", "")

            if component is None:
                logger.warning("Node %s has no component, skipping", node_id)
                continue

            is_source_node = (
                node_type == "source"
                or node_type == "source-table"
                or base_type.startswith("source-table")
            )

            if is_source_node and component.config:
                # ─── Source node: Temporal workflow extraction ─────────────
                logger.info("Executing source node %s via Temporal workflow", node_id)

                cfg = component.config
                connection_id = cfg.get("connection_id") or cfg.get("connectionId")

                # Resolve source connection for the config
                temp_executor = SourceNodeExecutor(
                    db=db, runtime_provider=provider,
                    transfer_run=transfer_run, workspace_id=workspace_id,
                )
                source_config, connector_type = temp_executor._resolve_source(
                    UUID(connection_id)
                )

                # Enrich node config with resolved source info
                enriched_config = {
                    **component.config,
                    "source_config": source_config,
                    "connector_type": connector_type,
                }

                temporal_service = TemporalPipelineService()
                try:
                    workflow_info = await temporal_service.start_extraction(
                        db=db,
                        pipeline_id=pipeline_id,
                        workspace_id=workspace_id,
                        node_id=node_id,
                        node_config=enriched_config,
                        runtime_type=runtime.runtime_type,
                        runtime_config=runtime.config,
                        transfer_run=transfer_run,
                    )

                    # Wait for workflow to complete
                    workflow_id = workflow_info["workflow_id"]
                    logger.info("Waiting for workflow %s to complete...", workflow_id)
                    result = await temporal_service.wait_for_result(workflow_id)

                    node_results[node_id] = {
                        "status": result.status,
                        "rows_extracted": result.rows_extracted,
                        "batches_completed": result.batches_completed,
                        "batches_failed": result.batches_failed,
                        "target_table": result.target_table,
                        "bytes_staged": result.bytes_staged,
                        "workflow_id": workflow_id,
                    }

                    if result.status == "failed":
                        raise RuntimeError(
                            f"Extraction workflow failed: {result.error}"
                        )

                    logger.info(
                        "Source node %s complete via Temporal: %d rows extracted",
                        node_id, result.rows_extracted,
                    )
                except Exception as e:
                    logger.error("Source node %s failed: %s", node_id, e)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    raise

            elif node_type in ("table-input", "multi-table-input"):
                # ─── Table input node: SQL generation via executor ─────────
                logger.info(
                    "Executing %s node %s via TableInputNodeExecutor",
                    node_type, node_id,
                )
                executor = TableInputNodeExecutor(
                    runtime_provider=provider,
                    runtime_config=runtime.config,
                )
                try:
                    result = executor.execute(
                        config=component.config or {},
                        dry_run=options.dry_run,
                        node_type=node_type,
                    )
                    # Store generated SQL as component code for downstream merge
                    component.code = result["sql"]
                    db.flush()

                    node_results[node_id] = {
                        "status": "success",
                        "sql": result["sql"],
                        "executed": result["executed"],
                        "query_id": result.get("query_id"),
                    }

                    if result.get("query_id"):
                        query_ids[node_id] = result["query_id"]

                    logger.info(
                        "Table input node %s complete: executed=%s",
                        node_id, result["executed"],
                    )
                except ValueError as e:
                    logger.error("Table input node %s failed: %s", node_id, e)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    raise
                except Exception as e:
                    logger.error("Table input node %s failed: %s", node_id, e)
                    node_results[node_id] = {"status": "failed", "error": str(e)}
                    raise

            else:
                # ─── SQL node: execute code on runtime ─────────────────────
                if component.code:
                    logger.info("Executing SQL node %s", node_id)
                    try:
                        result = provider.execute_query(component.code)
                        node_query_ids = result if isinstance(result, dict) else {}
                        for qid_key, qid_val in node_query_ids.items():
                            query_ids[f"{node_id}_{qid_key}"] = qid_val
                        node_results[node_id] = {"status": "success", "query_ids": node_query_ids}
                    except Exception as e:
                        logger.error("SQL node %s failed: %s", node_id, e)
                        node_results[node_id] = {"status": "failed", "error": str(e)}
                        raise

        # Collect metrics for SQL nodes
        execution_metrics = {}
        for key, query_id in query_ids.items():
            if query_id:
                try:
                    metrics = provider.get_execution_metrics(query_id)
                    execution_metrics[key] = metrics
                except Exception as e:
                    execution_metrics[key] = {"error": str(e)}

        # Update TransferRun with success
        transfer_run.status = "success"
        transfer_run.completed_at = datetime.now(timezone.utc)
        transfer_run.duration_ms = self._calculate_duration_ms(start_time)

        # Merge existing metrics (workflow_id, logs) with final results
        existing_metrics = dict(transfer_run.metrics or {})
        existing_metrics.update({
            "execution_mode": "temporal",
            "node_results": node_results,
            "query_ids": query_ids,
            "execution_metrics": execution_metrics,
        })
        transfer_run.metrics = existing_metrics
        db.flush()
        return transfer_run

    def _calculate_duration_ms(self, start_time: float) -> int:
        """Calculate elapsed duration in milliseconds from start_time."""
        return int((time.time() - start_time) * 1000)
