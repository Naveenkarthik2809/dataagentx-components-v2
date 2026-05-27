"""
Graph Validators — validate pipeline graph structure.

These are pipeline-scope validators that check the overall graph
for structural issues: cycles, disconnected nodes, missing connections.
"""
from __future__ import annotations

import logging
from collections import defaultdict, deque
from typing import Any

from app.pipeline.validators import (
    BaseValidator,
    ValidationContext,
    ValidationResult,
    ValidationScope,
    Severity,
    register_validator,
)

logger = logging.getLogger(__name__)


@register_validator("graph_no_cycles")
class NoCyclesValidator(BaseValidator):
    """Validates that the pipeline graph has no cycles (is a DAG)."""

    rule_id = "graph_no_cycles"
    severity = Severity.ERROR
    scope = ValidationScope.PIPELINE
    applicable_node_types = ["*"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        nodes = context.nodes
        connections = context.connections

        if not nodes or not connections:
            return []

        # Build adjacency list
        node_ids = {n.get("id", "") for n in nodes}
        adj: dict[str, list[str]] = defaultdict(list)
        in_degree: dict[str, int] = {nid: 0 for nid in node_ids}

        for conn in connections:
            source = conn.get("source") or conn.get("source_node") or conn.get("sourceNodeId", "")
            target = conn.get("target") or conn.get("target_node") or conn.get("targetNodeId", "")
            if source and target and source in node_ids and target in node_ids:
                adj[source].append(target)
                in_degree[target] = in_degree.get(target, 0) + 1

        # Kahn's algorithm for topological sort (cycle detection)
        queue = deque([nid for nid, deg in in_degree.items() if deg == 0])
        visited_count = 0

        while queue:
            current = queue.popleft()
            visited_count += 1
            for neighbor in adj[current]:
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        if visited_count < len(node_ids):
            cycle_nodes = [nid for nid, deg in in_degree.items() if deg > 0]
            return [ValidationResult(
                passed=False,
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"Pipeline contains a cycle involving {len(cycle_nodes)} node(s). Pipelines must be acyclic (DAG).",
                details={"cycle_node_ids": cycle_nodes[:10]},
            )]

        return []


@register_validator("graph_connected")
class ConnectedGraphValidator(BaseValidator):
    """Validates that all non-start nodes are reachable from a start/source node."""

    rule_id = "graph_connected"
    severity = Severity.WARNING
    scope = ValidationScope.PIPELINE
    applicable_node_types = ["*"]

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        nodes = context.nodes
        connections = context.connections

        if not nodes or len(nodes) <= 1:
            return []

        node_ids = {n.get("id", "") for n in nodes}
        node_map = {n.get("id", ""): n for n in nodes}

        # Build adjacency (undirected for connectivity check)
        adj: dict[str, set[str]] = defaultdict(set)
        for conn in connections:
            source = conn.get("source") or conn.get("source_node") or conn.get("sourceNodeId", "")
            target = conn.get("target") or conn.get("target_node") or conn.get("targetNodeId", "")
            if source and target and source in node_ids and target in node_ids:
                adj[source].add(target)
                adj[target].add(source)

        # BFS from any node
        if not node_ids:
            return []

        start = next(iter(node_ids))
        visited: set[str] = set()
        queue = deque([start])
        while queue:
            current = queue.popleft()
            if current in visited:
                continue
            visited.add(current)
            for neighbor in adj[current]:
                if neighbor not in visited:
                    queue.append(neighbor)

        disconnected = node_ids - visited
        if disconnected:
            # Filter out start nodes (they're allowed to be disconnected in some layouts)
            real_disconnected = [
                nid for nid in disconnected
                if node_map.get(nid, {}).get("type", "") != "start"
            ]
            if real_disconnected:
                names = [
                    node_map.get(nid, {}).get("label", "")
                    or node_map.get(nid, {}).get("data", {}).get("label", nid[:8])
                    for nid in real_disconnected[:5]
                ]
                return [ValidationResult(
                    passed=True,  # warning only
                    rule_id=self.rule_id,
                    severity=Severity.WARNING,
                    message=f"{len(real_disconnected)} node(s) are not connected to the pipeline: {', '.join(names)}",
                    details={"disconnected_node_ids": real_disconnected},
                )]

        return []


@register_validator("graph_has_output")
class HasOutputValidator(BaseValidator):
    """Validates that the pipeline has at least one output/sink node."""

    rule_id = "graph_has_output"
    severity = Severity.WARNING
    scope = ValidationScope.PIPELINE
    applicable_node_types = ["*"]

    _OUTPUT_TYPES = {"table-output", "rewrite-table", "table-update", "mapping"}

    def validate(self, context: ValidationContext) -> list[ValidationResult]:
        nodes = context.nodes
        if not nodes:
            return []

        has_output = any(
            n.get("type", "") in self._OUTPUT_TYPES
            for n in nodes
        )

        # Also check if any source node has a target_table configured
        if not has_output:
            for n in nodes:
                if n.get("type", "").startswith("source"):
                    cfg = n.get("config", {}) or {}
                    if cfg.get("target_table") or cfg.get("targetTable"):
                        has_output = True
                        break

        if not has_output:
            return [ValidationResult(
                passed=True,
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message="Pipeline has no output/destination node. Data will be extracted but not written anywhere.",
            )]

        return []
