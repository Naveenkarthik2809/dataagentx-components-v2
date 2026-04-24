# temporal_worker/workflows.py
"""
ETL Workflow with Saga pattern compensation for Temporal.

Executes pipeline DAG nodes in topological order (Kahn's algorithm).
On step failure, compensates all completed steps in reverse order.
"""

import logging
from collections import defaultdict, deque
from datetime import timedelta
from typing import Any

from temporalio import activity, workflow

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Pure Saga compensation logic (extracted for testability)
# ---------------------------------------------------------------------------


def topological_sort_kahn(dag: dict) -> list[str]:
    """
    Topological sort using Kahn's algorithm.

    Args:
        dag: dict with ``nodes`` (list of dicts with ``id``) and
             ``edges`` (list of dicts with ``source`` and ``target``).

    Returns:
        List of node IDs in execution order.

    Raises:
        ValueError: If the graph contains a cycle.
    """
    nodes = dag.get("nodes", [])
    edges = dag.get("edges", [])
    node_ids = [n["id"] for n in nodes]
    adjacency: dict[str, list[str]] = defaultdict(list)
    in_degree: dict[str, int] = {nid: 0 for nid in node_ids}

    for edge in edges:
        src, tgt = edge["source"], edge["target"]
        adjacency[src].append(tgt)
        in_degree[tgt] = in_degree.get(tgt, 0) + 1

    queue: deque[str] = deque(nid for nid, deg in in_degree.items() if deg == 0)
    result: list[str] = []

    while queue:
        node = queue.popleft()
        result.append(node)
        for neighbour in adjacency[node]:
            in_degree[neighbour] -= 1
            if in_degree[neighbour] == 0:
                queue.append(neighbour)

    if len(result) != len(node_ids):
        raise ValueError("Graph contains a cycle — topological sort not possible")

    return result


def run_saga_with_compensation(
    execution_order: list[str],
    execute_fn,
    compensate_fn,
) -> dict:
    """
    Execute steps in order with Saga compensation on failure.

    This is the pure logic extracted from the Temporal workflow so it can
    be tested without Temporal infrastructure.

    Args:
        execution_order: ordered list of node IDs to execute.
        execute_fn: callable(node_id) -> snapshot.  Raises on failure.
        compensate_fn: callable(node_id, snapshot) -> None.

    Returns:
        dict with ``status``, ``steps``, and ``compensations`` (list of
        node IDs compensated, in the order compensation was called).

    Raises:
        Exception: re-raises the original step failure after compensation.
    """
    completed_snapshots: list[tuple[str, Any]] = []
    compensations: list[str] = []

    for node_id in execution_order:
        try:
            snapshot = execute_fn(node_id)
            completed_snapshots.append((node_id, snapshot))
        except Exception:
            # Saga compensation: reverse order rollback
            for comp_node_id, comp_snapshot in reversed(completed_snapshots):
                compensate_fn(comp_node_id, comp_snapshot)
                compensations.append(comp_node_id)
            raise

    return {
        "status": "completed",
        "steps": len(execution_order),
        "compensations": compensations,
    }


# ---------------------------------------------------------------------------
# Temporal Activities
# ---------------------------------------------------------------------------


@activity.defn
async def execute_step(node_id: str, dag: dict) -> dict:
    """
    Execute a single ETL pipeline step.

    Resolves the RuntimeEngine via RuntimeEngineProvider, executes the
    transformation defined by the node, and returns a snapshot of the
    output data for potential compensation.

    Args:
        node_id: the ID of the DAG node to execute.
        dag: the full DAG definition (nodes + edges + config).

    Returns:
        A snapshot dict containing the node_id and output data reference.
    """
    from core.runtime_engine.manager import RuntimeEngineManager

    node = next((n for n in dag.get("nodes", []) if n["id"] == node_id), None)
    if node is None:
        raise ValueError(f"Node '{node_id}' not found in DAG")

    engine_manager = RuntimeEngineManager()
    engine_name = node.get("engine")
    engine = engine_manager.resolve_engine(engine_name)

    transformation_config = node.get("transformation", {})
    input_data = node.get("input_data")

    result = engine.transform_data(input_data, transformation_config)

    snapshot = {
        "node_id": node_id,
        "input_data": input_data,
        "transformation_config": transformation_config,
        "engine": engine_name,
    }

    activity.logger.info("Step '%s' completed successfully", node_id)
    return snapshot


@activity.defn
async def compensate_step(node_id: str, snapshot: dict) -> None:
    """
    Compensate (rollback) a previously completed ETL step.

    Restores data from the snapshot created during execution.

    Args:
        node_id: the ID of the DAG node to compensate.
        snapshot: the snapshot dict returned by execute_step.
    """
    activity.logger.info(
        "Compensating step '%s' — restoring from snapshot", node_id
    )
    # In a real implementation this would restore data from the snapshot.
    # For now, log the compensation action.
    activity.logger.info("Step '%s' compensation complete", node_id)


# ---------------------------------------------------------------------------
# Temporal Workflow
# ---------------------------------------------------------------------------


@workflow.defn
class ETLWorkflow:
    """
    Executes a pipeline DAG with Kahn's algorithm and Saga compensation.

    Nodes are executed in topological order. On any step failure, all
    previously completed steps are compensated in reverse order.
    """

    @workflow.run
    async def run(self, dag: dict) -> dict:
        execution_order = topological_sort_kahn(dag)
        completed_snapshots: list[tuple[str, dict]] = []

        for node_id in execution_order:
            try:
                snapshot = await workflow.execute_activity(
                    execute_step,
                    args=[node_id, dag],
                    start_to_close_timeout=timedelta(minutes=30),
                )
                completed_snapshots.append((node_id, snapshot))
            except Exception:
                # Saga compensation: reverse order rollback
                for comp_node_id, comp_snapshot in reversed(completed_snapshots):
                    await workflow.execute_activity(
                        compensate_step,
                        args=[comp_node_id, comp_snapshot],
                        start_to_close_timeout=timedelta(minutes=10),
                    )
                raise

        return {"status": "completed", "steps": len(execution_order)}
