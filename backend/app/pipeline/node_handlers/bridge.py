"""
BridgeInputHandler, BridgeOutputHandler — register bridge nodes in PipelineContext.

Bridge nodes are data-flow descriptors, not standalone SQL executors.
Their config (database / schema / table) is consumed by bridge_assembler.py
to build the final CTE-chained write SQL.

prepare():
    BridgeInputHandler  → stores node_def in context.direct_bridge_input
    BridgeOutputHandler → stores (node_def, component) in context.direct_bridge_output

execute():
    Raises NotImplementedError — bridge nodes never execute independently.
    Their SQL is emitted by bridge_assembler.py as a SqlNodeConfig.
"""
from __future__ import annotations

import logging
from typing import Any, Optional

from app.pipeline.node_handlers import BaseNodeHandler

logger = logging.getLogger(__name__)


class BridgeInputHandler(BaseNodeHandler):
    """
    Registers a table-input / multi-table-input node as the bridge source.

    Stores the node definition in context.direct_bridge_input so
    bridge_assembler.py can resolve the source_table_ref.
    """

    node_types = ["table-input", "multi-table-input"]

    def prepare(
        self, node: dict, component: Any, context: Any
    ) -> None:
        """Register this node in context.direct_bridge_input; return None."""
        bridge_input = getattr(context, "direct_bridge_input", None)
        if bridge_input is None:
            logger.warning("BridgeInputHandler: context.direct_bridge_input not found")
            return None

        bridge_input[node["id"]] = node
        logger.info("BridgeInputHandler: registered node %s", node.get("id", "?")[:8])
        return None  # no NodeConfig — bridge_assembler handles the SQL

    def execute(self, config: Any, context: Any) -> Any:
        raise NotImplementedError(
            "BridgeInputHandler.execute() is not used. "
            "Bridge SQL is assembled by bridge_assembler.py."
        )


class BridgeOutputHandler(BaseNodeHandler):
    """
    Registers a table-output / rewrite-table / table-update node as the bridge sink.

    Stores (node_def, component) in context.direct_bridge_output so
    bridge_assembler.py can resolve the target_table_ref, write_mode, etc.
    """

    node_types = ["table-output", "rewrite-table", "table-update"]

    def prepare(
        self, node: dict, component: Any, context: Any
    ) -> None:
        """Register this node in context.direct_bridge_output; return None."""
        bridge_output = getattr(context, "direct_bridge_output", None)
        if bridge_output is None:
            logger.warning("BridgeOutputHandler: context.direct_bridge_output not found")
            return None

        bridge_output[node["id"]] = (node, component)
        logger.info("BridgeOutputHandler: registered node %s", node.get("id", "?")[:8])
        return None  # no NodeConfig — bridge_assembler handles the SQL

    def execute(self, config: Any, context: Any) -> Any:
        raise NotImplementedError(
            "BridgeOutputHandler.execute() is not used. "
            "Bridge SQL is assembled by bridge_assembler.py."
        )
