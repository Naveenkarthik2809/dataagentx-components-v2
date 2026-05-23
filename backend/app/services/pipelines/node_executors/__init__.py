"""
Pipeline node executors — per-node-type execution strategies.

This module defines the NODE_EXECUTOR_MAP, the single source of truth for
routing pipeline node types to their executor classes. It also defines the
NodeExecutor protocol that all executors must follow, and provides placeholder
executors for node types not yet fully implemented.

Adding a new node type requires:
1. Create a new executor class implementing the NodeExecutor protocol.
2. Register it in NODE_EXECUTOR_MAP below.

No other code changes are needed for dispatch — the execution engine uses
this map exclusively to resolve executors at runtime.
"""

from __future__ import annotations

from typing import Any, Protocol, runtime_checkable

from .create_table_executor import CreateTableExecutor
from .connector_executor import ConnectorExecutor
from .mapping_executor import MappingNodeExecutor
from .s3_load_executor import S3LoadExecutor
from .table_input_executor import TableInputNodeExecutor
from .run_transformation_executor import RunTransformationExecutor
from .script_executor import ScriptNodeExecutor
from .transformation_executor import TransformationNodeExecutor


# ─── Base Protocol ────────────────────────────────────────────────────────────


@runtime_checkable
class NodeExecutor(Protocol):
    """Protocol defining the interface all node executors must implement.

    Every executor registered in NODE_EXECUTOR_MAP must satisfy this protocol.
    The execution engine instantiates executors with (runtime_provider, runtime_config)
    and calls execute(config, dry_run) for each node in topological order.

    Methods:
        execute: Process the node's configuration and return a result dict.
    """

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute the node with the given configuration.

        Args:
            config: Node-specific configuration dict from PipelineComponent.config.
            dry_run: When True, validate/generate output without side effects.

        Returns:
            A result dict. The exact shape depends on the executor, but must
            include at minimum:
                - executed (bool): Whether the node performed its action.
        """
        ...


# ─── NoOpExecutor ─────────────────────────────────────────────────────────────


class NoOpExecutor:
    """Executor for nodes that require no runtime action (e.g., pipeline-start).

    Pipeline-start nodes serve as entry markers in the DAG and have no
    execution logic. This executor satisfies the NodeExecutor protocol
    by returning a no-op result immediately.

    Args:
        runtime_provider: Unused — accepted for interface consistency.
        runtime_config: Unused — accepted for interface consistency.
    """

    def __init__(self, runtime_provider: Any = None, runtime_config: dict[str, Any] | None = None) -> None:
        # No-op: these parameters are accepted for interface consistency
        # with other executors but are not used.
        pass

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Return a no-op result without performing any action.

        Args:
            config: Node configuration (ignored for no-op nodes).
            dry_run: Dry run flag (ignored — no-op regardless).

        Returns:
            {"executed": False, "noop": True}
        """
        return {"executed": False, "noop": True}


# ─── Node Executor Dispatch Map ──────────────────────────────────────────────
# Single source of truth for node_type → executor class routing.
# The execution engine uses this map exclusively to resolve which executor
# handles each node. Adding a new node type only requires creating the
# executor class and adding an entry here.

NODE_EXECUTOR_MAP: dict[str, type] = {
    # Source / input nodes
    "table-input": TableInputNodeExecutor,
    "multi-table-input": TableInputNodeExecutor,
    # DDL nodes
    "create-table": CreateTableExecutor,
    # External data nodes
    "connector": ConnectorExecutor,
    # Mapping nodes
    "mapping": MappingNodeExecutor,
    # Orchestration nodes
    "run-transformation": RunTransformationExecutor,
    # Script / code nodes
    "custom-sql": ScriptNodeExecutor,
    "python-script": ScriptNodeExecutor,
    # Transform nodes
    "transformation": TransformationNodeExecutor,
    # S3 Load nodes
    "s3-load": S3LoadExecutor,
    # No-op / structural nodes
    "pipeline-start": NoOpExecutor,
}


# ─── Public API ───────────────────────────────────────────────────────────────

__all__ = [
    # Protocol
    "NodeExecutor",
    # Dispatch map
    "NODE_EXECUTOR_MAP",
    # Executors
    "NoOpExecutor",
    "TableInputNodeExecutor",
    "CreateTableExecutor",
    "ConnectorExecutor",
    "MappingNodeExecutor",
    "RunTransformationExecutor",
    "S3LoadExecutor",
    "ScriptNodeExecutor",
    "TransformationNodeExecutor",
]
