"""
Pipeline graph utilities.

Provides a single reusable service for:
- Topological sorting (execution order)
- Upstream/downstream traversal (BFS)
- Graph role detection (input/output/middle)
- Immediate neighbor access

Used by: pipeline_service, step_builder, cte_assembler, sub_pipeline_inliner,
         and any future code that needs to walk the pipeline DAG.

Usage:
    from app.services.pipelines.graph import PipelineGraph

    graph = PipelineGraph(nodes, connections)
    sorted_ids = graph.topological_sort()

    # Find upstream create-table node
    create_node = graph.find_upstream(node_id, lambda n: n.get("type", "").startswith("ddl:create"))

    # Find downstream mapping node
    mapping = graph.find_downstream(node_id, lambda n: "mappingConfig" in (n.get("config") or {}))

    # Get graph position
    role = graph.graph_role(node_id)  # "input" | "output" | "middle"
"""

from __future__ import annotations

import logging
from typing import Callable, Optional

logger = logging.getLogger(__name__)


class PipelineGraph:
    """
    Encapsulates a pipeline's node graph for traversal operations.

    Built once from the pipeline draft's nodes + connections.
    All traversal methods are O(V+E) or better.

    Handles both connection key formats:
      - {"source": "...", "target": "..."}
      - {"source_node": "...", "target_node": "..."}
      - {"sourceNodeId": "...", "targetNodeId": "..."}
    """

    def __init__(self, nodes: list[dict], connections: list[dict]):
        """
        Args:
            nodes: List of node dicts from pipeline draft.
                   Each must have at minimum an "id" key.
                   Typically also has "type", "config", "data", "label".
            connections: List of connection dicts.
                   Each has source/target identifiers in various key formats.
        """
        self.nodes = nodes
        self.connections = connections
        self.nodes_by_id: dict[str, dict] = {n["id"]: n for n in nodes}

        # Build adjacency lists
        self._upstream: dict[str, list[str]] = {}  # node_id → [upstream_node_ids]
        self._downstream: dict[str, list[str]] = {}  # node_id → [downstream_node_ids]

        for conn in connections:
            src = (
                conn.get("source")
                or conn.get("source_node")
                or conn.get("sourceNodeId", "")
            )
            tgt = (
                conn.get("target")
                or conn.get("target_node")
                or conn.get("targetNodeId", "")
            )
            if src and tgt:
                self._downstream.setdefault(src, []).append(tgt)
                self._upstream.setdefault(tgt, []).append(src)

    # ── Topological Sort ──────────────────────────────────────────────────────

    def topological_sort(self, exclude_types: set[str] | None = None) -> list[str]:
        """
        Return node IDs in topological (execution) order.

        Uses Kahn's algorithm (BFS-based, deterministic).

        Args:
            exclude_types: Node types to exclude from the result.
                           Defaults to {"start"} if not specified.

        Returns:
            List of node IDs in execution order.
            Nodes with no dependencies come first.
            Handles cycles gracefully (appends remaining nodes at end).
        """
        exclude = exclude_types if exclude_types is not None else {"start"}

        # Filter to relevant nodes
        node_ids = [n["id"] for n in self.nodes if n.get("type") not in exclude]
        node_set = set(node_ids)

        # Compute in-degree (only counting edges within our node set)
        in_degree: dict[str, int] = {nid: 0 for nid in node_ids}
        for nid in node_ids:
            for upstream_id in self._upstream.get(nid, []):
                if upstream_id in node_set:
                    in_degree[nid] += 1

        # BFS from nodes with in_degree 0
        queue = [nid for nid, deg in in_degree.items() if deg == 0]
        result: list[str] = []

        while queue:
            nid = queue.pop(0)
            result.append(nid)
            for downstream_id in self._downstream.get(nid, []):
                if downstream_id in node_set:
                    in_degree[downstream_id] -= 1
                    if in_degree[downstream_id] == 0:
                        queue.append(downstream_id)

        # Append any remaining nodes (handles cycles gracefully)
        result_set = set(result)
        remaining = [nid for nid in node_ids if nid not in result_set]
        if remaining:
            logger.warning(
                "PipelineGraph: %d nodes not reachable via topological sort "
                "(possible cycle): %s",
                len(remaining),
                [r[:8] for r in remaining],
            )
            result.extend(remaining)

        return result

    # ── Graph Role Detection ──────────────────────────────────────────────────

    def graph_role(self, node_id: str) -> str:
        """
        Determine a node's positional role in the graph.

        Returns:
            "input"  — no real upstream (data enters the pipeline here)
            "output" — no downstream (data exits the pipeline here)
            "middle" — has both upstream and downstream (transforms data)

        Note: "start" nodes in upstream are ignored (they're just triggers,
        not data sources).
        """
        # Filter out "start" nodes from upstream consideration
        real_upstream = [
            uid
            for uid in self._upstream.get(node_id, [])
            if self.nodes_by_id.get(uid, {}).get("type") != "start"
        ]
        downstream = self._downstream.get(node_id, [])

        if not real_upstream:
            return "input"
        if not downstream:
            return "output"
        return "middle"

    # ── Upstream Traversal ────────────────────────────────────────────────────

    def find_upstream(
        self,
        node_id: str,
        predicate: Callable[[dict], bool],
        max_depth: int = 10,
    ) -> Optional[dict]:
        """
        BFS upstream from node_id until predicate(node_def) returns True.

        Args:
            node_id: Starting node (not included in search).
            predicate: Function that takes a node dict and returns True if it matches.
            max_depth: Maximum hops to traverse (prevents infinite loops in cycles).

        Returns:
            The first matching node dict, or None if not found.

        Examples:
            # Find upstream create-table node
            graph.find_upstream(node_id, lambda n: "ddl:create" in n.get("type", ""))

            # Find upstream node with a specific config key
            graph.find_upstream(node_id, lambda n: "stageName" in (n.get("config") or {}))

            # Find upstream source node
            graph.find_upstream(node_id, lambda n: n.get("type", "").startswith("source"))
        """
        visited: set[str] = set()
        queue: list[tuple[str, int]] = [
            (uid, 1) for uid in self._upstream.get(node_id, [])
        ]

        while queue:
            uid, depth = queue.pop(0)
            if uid in visited or depth > max_depth:
                continue
            visited.add(uid)

            node_def = self.nodes_by_id.get(uid)
            if node_def and predicate(node_def):
                return node_def

            # Continue upstream
            for next_uid in self._upstream.get(uid, []):
                queue.append((next_uid, depth + 1))

        return None

    def find_all_upstream(
        self,
        node_id: str,
        predicate: Callable[[dict], bool],
        max_depth: int = 10,
    ) -> list[dict]:
        """
        BFS upstream from node_id, collecting ALL nodes matching predicate.

        Unlike find_upstream() which returns the first match, this returns all.

        Args:
            node_id: Starting node.
            predicate: Function that takes a node dict and returns True if it matches.
            max_depth: Maximum hops to traverse.

        Returns:
            List of all matching node dicts (may be empty).
        """
        visited: set[str] = set()
        queue: list[tuple[str, int]] = [
            (uid, 1) for uid in self._upstream.get(node_id, [])
        ]
        results: list[dict] = []

        while queue:
            uid, depth = queue.pop(0)
            if uid in visited or depth > max_depth:
                continue
            visited.add(uid)

            node_def = self.nodes_by_id.get(uid)
            if node_def and predicate(node_def):
                results.append(node_def)

            for next_uid in self._upstream.get(uid, []):
                queue.append((next_uid, depth + 1))

        return results

    # ── Downstream Traversal ──────────────────────────────────────────────────

    def find_downstream(
        self,
        node_id: str,
        predicate: Callable[[dict], bool],
        max_depth: int = 10,
    ) -> Optional[dict]:
        """
        BFS downstream from node_id until predicate(node_def) returns True.

        Args:
            node_id: Starting node (not included in search).
            predicate: Function that takes a node dict and returns True if it matches.
            max_depth: Maximum hops to traverse.

        Returns:
            The first matching node dict, or None if not found.

        Examples:
            # Find downstream mapping node
            graph.find_downstream(node_id, lambda n: "mappingConfig" in (n.get("config") or {}))

            # Find downstream output node
            graph.find_downstream(node_id, lambda n: n.get("type") in ("table-output", "rewrite-table"))
        """
        visited: set[str] = set()
        queue: list[tuple[str, int]] = [
            (did, 1) for did in self._downstream.get(node_id, [])
        ]

        while queue:
            did, depth = queue.pop(0)
            if did in visited or depth > max_depth:
                continue
            visited.add(did)

            node_def = self.nodes_by_id.get(did)
            if node_def and predicate(node_def):
                return node_def

            for next_did in self._downstream.get(did, []):
                queue.append((next_did, depth + 1))

        return None

    def find_all_downstream(
        self,
        node_id: str,
        predicate: Callable[[dict], bool],
        max_depth: int = 10,
    ) -> list[dict]:
        """
        BFS downstream from node_id, collecting ALL nodes matching predicate.

        Args:
            node_id: Starting node.
            predicate: Function that takes a node dict and returns True if it matches.
            max_depth: Maximum hops to traverse.

        Returns:
            List of all matching node dicts (may be empty).
        """
        visited: set[str] = set()
        queue: list[tuple[str, int]] = [
            (did, 1) for did in self._downstream.get(node_id, [])
        ]
        results: list[dict] = []

        while queue:
            did, depth = queue.pop(0)
            if did in visited or depth > max_depth:
                continue
            visited.add(did)

            node_def = self.nodes_by_id.get(did)
            if node_def and predicate(node_def):
                results.append(node_def)

            for next_did in self._downstream.get(did, []):
                queue.append((next_did, depth + 1))

        return results

    # ── Immediate Neighbors ───────────────────────────────────────────────────

    def get_upstream_nodes(self, node_id: str) -> list[dict]:
        """Get immediate upstream node defs (one hop only)."""
        return [
            self.nodes_by_id[uid]
            for uid in self._upstream.get(node_id, [])
            if uid in self.nodes_by_id
        ]

    def get_downstream_nodes(self, node_id: str) -> list[dict]:
        """Get immediate downstream node defs (one hop only)."""
        return [
            self.nodes_by_id[did]
            for did in self._downstream.get(node_id, [])
            if did in self.nodes_by_id
        ]

    def get_upstream_ids(self, node_id: str) -> list[str]:
        """Get immediate upstream node IDs."""
        return self._upstream.get(node_id, [])

    def get_downstream_ids(self, node_id: str) -> list[str]:
        """Get immediate downstream node IDs."""
        return self._downstream.get(node_id, [])

    # ── Collect Nodes by Predicate ────────────────────────────────────────────

    def collect_by_predicate(
        self,
        predicate: Callable[[dict], bool],
    ) -> list[dict]:
        """
        Return all nodes matching a predicate, in topological order.

        Useful for collecting all nodes of a certain type/role.

        Example:
            # Get all bridge output nodes
            outputs = graph.collect_by_predicate(
                lambda n: n.get("type") in ("table-output", "rewrite-table", "table-update")
            )
        """
        sorted_ids = self.topological_sort(exclude_types=set())
        return [
            self.nodes_by_id[nid]
            for nid in sorted_ids
            if nid in self.nodes_by_id and predicate(self.nodes_by_id[nid])
        ]

    # ── Edge Utilities ────────────────────────────────────────────────────────

    def get_edges(self) -> list[tuple[str, str]]:
        """
        Return all edges as (source_id, target_id) tuples.

        Useful for passing to external topological sort implementations.
        """
        edges: list[tuple[str, str]] = []
        for node_id, downstream_ids in self._downstream.items():
            for did in downstream_ids:
                edges.append((node_id, did))
        return edges

    def has_path(self, from_id: str, to_id: str, max_depth: int = 20) -> bool:
        """
        Check if there's a directed path from from_id to to_id.

        Useful for determining if two nodes are connected (directly or transitively).
        """
        found = self.find_downstream(
            from_id,
            predicate=lambda n: n.get("id") == to_id,
            max_depth=max_depth,
        )
        return found is not None

    # ── Debug / Introspection ─────────────────────────────────────────────────

    def summary(self) -> dict:
        """Return a summary of the graph structure (useful for logging)."""
        return {
            "total_nodes": len(self.nodes),
            "total_edges": sum(len(v) for v in self._downstream.values()),
            "input_nodes": [
                nid for nid in self.nodes_by_id if self.graph_role(nid) == "input"
            ],
            "output_nodes": [
                nid for nid in self.nodes_by_id if self.graph_role(nid) == "output"
            ],
            "middle_nodes": [
                nid for nid in self.nodes_by_id if self.graph_role(nid) == "middle"
            ],
        }
