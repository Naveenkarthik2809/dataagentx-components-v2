"""
Persistence activities — database-driven.

These activities interact with the application database to read/write
pipeline execution state. They have NO knowledge of connectors or runtime providers.

Activities:
- resolve_source_connection: Look up connection credentials
- update_transfer_run: Persist final workflow status and results
"""

from __future__ import annotations

import logging
from typing import Any

from temporalio import activity

logger = logging.getLogger(__name__)


@activity.defn(name="resolve_source_connection")
async def resolve_source_connection(params: dict[str, Any]) -> dict[str, Any]:
    """
    Resolve connection credentials from the database.

    Delegates to ConnectionService which handles the DB query.

    Input:
        connection_id: str — UUID of the data source
        workspace_id: str — UUID of the workspace

    Output:
        {"source_config": dict, "connector_type": str}

    Raises:
        ValueError: If connection not found (non-retryable by nature).
    """
    from uuid import UUID

    from app.services.connections import ConnectionService

    connection_id = UUID(params["connection_id"])
    workspace_id = UUID(params["workspace_id"])

    activity.logger.info("Resolving source connection: %s", connection_id)

    svc = ConnectionService()
    result = svc.resolve(connection_id, workspace_id)

    activity.logger.info(
        "Resolved connector_type=%s for connection=%s",
        result["connector_type"],
        connection_id,
    )
    return result


@activity.defn(name="update_transfer_run")
async def update_transfer_run(params: dict[str, Any]) -> dict[str, Any]:
    """
    Update the TransferRun record with final status and results.

    Called at the end of the workflow to persist the outcome to the database.
    Delegates to TransferRunService which handles the DB transaction.

    Input:
        transfer_run_id: str — UUID of the TransferRun
        status: str — final status (success, failed, cancelled, etc.)
        node_results: dict — per-node execution results
        logs: list — workflow log entries
        error: str — error message (for failed/cancelled runs)

    Output:
        {"status": "updated" | "not_found"}
    """
    from uuid import UUID

    from app.services.transfer_runs import TransferRunService

    transfer_run_id = UUID(params["transfer_run_id"])
    status = params["status"]
    node_results = params.get("node_results", {})
    logs = params.get("logs", [])
    error = params.get("error")
    failed_node_id = params.get("failed_node_id")
    artifacts = params.get("artifacts")

    activity.logger.info(
        "Updating TransferRun %s → status=%s", transfer_run_id, status
    )

    svc = TransferRunService()
    result = svc.finalize(
        transfer_run_id=transfer_run_id,
        status=status,
        node_results=node_results,
        logs=logs,
        error=error,
        failed_node_id=failed_node_id,
        artifacts=artifacts,
    )

    activity.logger.info("TransferRun %s: %s", transfer_run_id, result)
    return {"status": result}
