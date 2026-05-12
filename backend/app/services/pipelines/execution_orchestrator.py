"""
ExecutionOrchestrator — coordinates the full pipeline execution lifecycle.

Manages the end-to-end flow: concurrency check, TransferRun creation,
runtime resolution, code merging, session management, query execution,
metrics collection, and error handling with retry logic.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.data import TransferRun
from app.models.pipelines import Pipeline
from app.models.system_runtimes import SystemRuntime
from app.services.pipelines.code_merger import CodeMergerService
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

            # 4. Code merge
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
        """Resolve the SystemRuntime associated with a pipeline.

        Looks for a system_runtime_id in the pipeline's active draft config,
        then falls back to the first active runtime in the workspace.

        Raises:
            HTTPException(404): If no runtime can be resolved.
        """
        # Fetch the pipeline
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

        # Try to get system_runtime_id from the active draft config
        drafts = pipeline.drafts or []
        system_runtime_id = None

        if drafts:
            active_draft = drafts[-1]
            # Check draft-level config for system_runtime_id
            draft_config = active_draft.get("config", {})
            system_runtime_id = draft_config.get("system_runtime_id")

        if system_runtime_id:
            runtime = (
                db.query(SystemRuntime)
                .filter(
                    SystemRuntime.id == system_runtime_id,
                    SystemRuntime.workspace_id == workspace_id,
                    SystemRuntime.deleted_at.is_(None),
                )
                .first()
            )
            if runtime:
                return runtime

        # Fallback: get the first active runtime in the workspace
        runtime = (
            db.query(SystemRuntime)
            .filter(
                SystemRuntime.workspace_id == workspace_id,
                SystemRuntime.status == "active",
                SystemRuntime.deleted_at.is_(None),
            )
            .first()
        )

        if runtime is None:
            raise HTTPException(
                status_code=404,
                detail="No active system runtime found for this workspace. Configure a runtime before executing pipelines.",
            )

        return runtime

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

    def _calculate_duration_ms(self, start_time: float) -> int:
        """Calculate elapsed duration in milliseconds from start_time."""
        return int((time.time() - start_time) * 1000)
