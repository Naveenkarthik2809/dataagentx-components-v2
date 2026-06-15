"""
TransferRunService — manages TransferRun record persistence.

Used by Temporal activities to update pipeline run status and metrics
without embedding DB access logic in the activity layer.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


class TransferRunService:
    """Service for managing TransferRun records."""

    def finalize(
        self,
        transfer_run_id: UUID,
        status: str,
        node_results: dict[str, Any] | None = None,
        logs: list[dict[str, Any]] | None = None,
        error: str | None = None,
        failed_node_id: str | None = None,
        artifacts: dict[str, list[str]] | None = None,
    ) -> str:
        """
        Update a TransferRun record with final status and results.

        Called at the end of a pipeline workflow to persist the outcome.

        Args:
            transfer_run_id: UUID of the TransferRun to update.
            status: Final status (e.g., "success", "failed", "cancelled").
            node_results: Dict of node_id → result dict from workflow execution.
            logs: List of log entries accumulated during workflow execution.
            error: Error message for failed/cancelled runs.

        Returns:
            "updated" if successful, "not_found" if the record doesn't exist.

        Raises:
            Exception: On DB errors (will be retried by Temporal).
        """
        from sqlalchemy.orm.attributes import flag_modified

        from app.core.database import SessionLocal
        from app.models.data import TransferRun

        node_results = node_results or {}
        logs = logs or []

        db = SessionLocal()
        try:
            transfer_run = (
                db.query(TransferRun)
                .filter(TransferRun.id == transfer_run_id)
                .first()
            )

            if transfer_run is None:
                logger.error("TransferRun %s not found", transfer_run_id)
                return "not_found"

            transfer_run.status = status

            # Only set completed_at for terminal states
            if status in ("success", "failed", "cancelled", "partial_failure"):
                transfer_run.completed_at = datetime.now(timezone.utc)

                # Calculate duration
                if transfer_run.started_at:
                    duration = (
                        transfer_run.completed_at - transfer_run.started_at
                    ).total_seconds()
                    transfer_run.duration_ms = int(duration * 1000)
            elif status == "running":
                # Resuming execution — clear completed_at
                transfer_run.completed_at = None
                transfer_run.duration_ms = None
                transfer_run.error = None

            # Store error message
            if error:
                transfer_run.error = error

            # Merge metrics
            metrics = dict(transfer_run.metrics or {})
            metrics["node_results"] = node_results
            metrics["logs"] = logs

            # Store failed node ID for retry-from-failed
            if failed_node_id:
                metrics["failed_node_id"] = failed_node_id

            # Store artifacts for retry-from-failed (output paths from completed nodes)
            if artifacts:
                metrics["artifacts"] = artifacts

            # Aggregate variable results from all nodes into a single map
            all_variable_results: dict = {}
            for node_result in node_results.values():
                if isinstance(node_result, dict):
                    for var_name, var_data in (
                        node_result.get("variable_results") or {}
                    ).items():
                        all_variable_results[var_name] = var_data

            if all_variable_results:
                metrics["variable_results"] = all_variable_results
                logger.info(
                    "Variable results stored: %s",
                    list(all_variable_results.keys()),
                )

            transfer_run.metrics = metrics
            flag_modified(transfer_run, "metrics")

            # Update PipelineProject.execution_status with terminal status
            if (
                transfer_run.runner_type == "pipeline"
                and transfer_run.runner_id
                and status in ("success", "failed", "cancelled", "partial_failure")
            ):
                from app.services.pipelines.execution_status import set_execution_idle
                # Map TransferRun status to project execution status
                terminal_map = {
                    "success": "completed",
                    "failed": "failed",
                    "cancelled": "cancelled",
                    "partial_failure": "failed",
                }
                set_execution_idle(
                    db,
                    pipeline_id=transfer_run.runner_id,
                    workspace_id=transfer_run.workspace_id,
                    terminal_status=terminal_map.get(status, "idle"),
                )

            db.commit()
            logger.info(
                "TransferRun %s updated: status=%s", transfer_run_id, status
            )
            return "updated"
        except Exception as e:
            db.rollback()
            logger.error("Failed to update TransferRun %s: %s", transfer_run_id, e)
            raise
        finally:
            db.close()
