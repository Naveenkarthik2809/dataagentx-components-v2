from collections import defaultdict, deque
from dataclasses import dataclass, field


@dataclass
class ValidationResult:
    valid: bool
    errors: list[str] = field(default_factory=list)
    cycle_nodes: list[str] = field(default_factory=list)


class DAGValidator:
    """Validates pipeline DAG definitions for cycles and structural integrity."""

    def validate(self, dag: dict) -> ValidationResult:
        errors: list[str] = []
        nodes = dag.get("nodes", [])
        edges = dag.get("edges", [])

        if not nodes:
            errors.append("DAG must contain at least one node")
            return ValidationResult(valid=False, errors=errors)

        node_ids = {n["id"] for n in nodes}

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

        cycle_nodes = self.detect_cycles(nodes, edges)
        if cycle_nodes:
            errors.append(f"Cycle detected involving nodes: {', '.join(cycle_nodes)}")
            return ValidationResult(valid=False, errors=errors, cycle_nodes=cycle_nodes)

        return ValidationResult(valid=True)

    def detect_cycles(self, nodes: list, edges: list) -> list[str]:
        node_ids = [n["id"] for n in nodes]
        adjacency: dict[str, list[str]] = defaultdict(list)
        in_degree: dict[str, int] = {nid: 0 for nid in node_ids}

        for edge in edges:
            src, tgt = edge["source"], edge["target"]
            adjacency[src].append(tgt)
            in_degree[tgt] = in_degree.get(tgt, 0) + 1

        queue: deque[str] = deque(nid for nid, deg in in_degree.items() if deg == 0)
        visited_count = 0

        while queue:
            node = queue.popleft()
            visited_count += 1
            for neighbour in adjacency[node]:
                in_degree[neighbour] -= 1
                if in_degree[neighbour] == 0:
                    queue.append(neighbour)

        if visited_count == len(node_ids):
            return []
        return [nid for nid in node_ids if in_degree[nid] > 0]

    def topological_sort(self, nodes: list, edges: list) -> list[str]:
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
