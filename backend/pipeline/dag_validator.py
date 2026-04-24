# pipeline/dag_validator.py
from dataclasses import dataclass, field
from collections import defaultdict, deque


@dataclass
class ValidationResult:
    """Result of DAG validation."""

    valid: bool
    errors: list[str] = field(default_factory=list)
    cycle_nodes: list[str] = field(default_factory=list)


class DAGValidator:
    """Validates pipeline DAG definitions for cycles and integrity."""

    def validate(self, dag: dict) -> ValidationResult:
        """
        Validate a DAG definition.

        Args:
            dag: dict with ``nodes`` (list of dicts with ``id`` key) and
                 ``edges`` (list of dicts with ``source`` and ``target`` keys).

        Returns:
            ValidationResult with valid flag, error messages, and cycle nodes.
        """
        errors: list[str] = []
        nodes = dag.get("nodes", [])
        edges = dag.get("edges", [])

        if not nodes:
            errors.append("DAG must contain at least one node")
            return ValidationResult(valid=False, errors=errors)

        node_ids = {n["id"] for n in nodes}

        # Check for invalid edges referencing missing nodes
        for edge in edges:
            source = edge.get("source")
            target = edge.get("target")
            if source not in node_ids:
                errors.append(f"Edge references missing source node: {source}")
            if target not in node_ids:
                errors.append(f"Edge references missing target node: {target}")
            if source == target and source in node_ids:
                errors.append(f"Self-loop detected on node: {source}")

        if errors:
            return ValidationResult(valid=False, errors=errors)

        # Check for cycles
        cycle_nodes = self.detect_cycles(nodes, edges)
        if cycle_nodes:
            errors.append(
                f"Cycle detected involving nodes: {', '.join(cycle_nodes)}"
            )
            return ValidationResult(
                valid=False, errors=errors, cycle_nodes=cycle_nodes
            )

        return ValidationResult(valid=True)

    def detect_cycles(self, nodes: list, edges: list) -> list[str]:
        """
        Detect cycles in a directed graph.

        Returns:
            List of node IDs involved in cycles (empty if acyclic).
        """
        node_ids = [n["id"] for n in nodes]
        adjacency: dict[str, list[str]] = defaultdict(list)
        in_degree: dict[str, int] = {nid: 0 for nid in node_ids}

        for edge in edges:
            src, tgt = edge["source"], edge["target"]
            adjacency[src].append(tgt)
            in_degree[tgt] = in_degree.get(tgt, 0) + 1

        # Kahn's algorithm — nodes remaining after processing are in cycles
        queue: deque[str] = deque(
            nid for nid, deg in in_degree.items() if deg == 0
        )
        visited_count = 0

        while queue:
            node = queue.popleft()
            visited_count += 1
            for neighbour in adjacency[node]:
                in_degree[neighbour] -= 1
                if in_degree[neighbour] == 0:
                    queue.append(neighbour)

        # Nodes not visited are part of cycles
        if visited_count == len(node_ids):
            return []

        return [nid for nid in node_ids if in_degree[nid] > 0]

    def topological_sort(self, nodes: list, edges: list) -> list[str]:
        """
        Topological sort using Kahn's algorithm.

        Args:
            nodes: list of dicts with ``id`` key.
            edges: list of dicts with ``source`` and ``target`` keys.

        Returns:
            List of node IDs in execution order.

        Raises:
            ValueError: If the graph contains a cycle.
        """
        node_ids = [n["id"] for n in nodes]
        adjacency: dict[str, list[str]] = defaultdict(list)
        in_degree: dict[str, int] = {nid: 0 for nid in node_ids}

        for edge in edges:
            src, tgt = edge["source"], edge["target"]
            adjacency[src].append(tgt)
            in_degree[tgt] = in_degree.get(tgt, 0) + 1

        queue: deque[str] = deque(
            nid for nid, deg in in_degree.items() if deg == 0
        )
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
