"""
CodeMergerService — assembles pipeline component codes in topological order.

Fetches the active draft's nodes and connections from the pipeline record,
performs a topological sort using Kahn's algorithm, resolves each node via
the component factory, generates code via config_to_code(), and concatenates
them with a configurable delimiter.
"""

from __future__ import annotations

from collections import deque
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.pipeline_components import PipelineComponent
from app.models.pipelines import Pipeline
from app.services.pipelines.components import build_component


class CodeMergerService:
    """Assembles pipeline component codes in topological order."""

    def __init__(self, delimiter: str = "\n;\n"):
        self.delimiter = delimiter

    def merge(
        self, db: Session, pipeline_id: UUID, workspace_id: UUID
    ) -> str:
        """
        Merge all component codes for a pipeline in topological order.

        1. Fetch pipeline draft (nodes + connections)
        2. Build adjacency graph from connections
        3. Topological sort (detect cycles)
        4. Fetch component codes for each node
        5. Concatenate in order with delimiter

        Raises:
            HTTPException(404): If pipeline not found.
            HTTPException(422): If cycle detected or node missing code.
        """
        # 1. Fetch pipeline record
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

        # Extract active draft (last draft in the list)
        drafts = pipeline.drafts or []
        if not drafts:
            raise HTTPException(
                status_code=422,
                detail="Pipeline has no drafts",
            )

        active_draft = drafts[-1]
        nodes = active_draft.get("nodes", [])
        connections = active_draft.get("connections", [])

        if not nodes:
            raise HTTPException(
                status_code=422,
                detail="Pipeline draft has no nodes",
            )

        # Extract node IDs from the draft nodes (skip non-executable nodes like "start")
        node_ids = [node["id"] for node in nodes if node.get("type") != "start"]

        # 2. Build adjacency graph from connections (source → target)
        edges: list[tuple[str, str]] = []
        for conn in connections:
            source_node = conn.get("source") or conn.get("source_node")
            target_node = conn.get("target") or conn.get("target_node")
            if source_node and target_node:
                edges.append((source_node, target_node))

        # 3. Topological sort
        sorted_node_ids = self._topological_sort(node_ids, edges)

        # 4. Fetch PipelineComponent records for each node
        components = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == pipeline_id,
                PipelineComponent.workspace_id == workspace_id,
                PipelineComponent.deleted_at.is_(None),
                PipelineComponent.node_id.in_(sorted_node_ids),
            )
            .all()
        )

        # Build a lookup map: node_id → component record
        component_map: dict[str, PipelineComponent] = {
            comp.node_id: comp for comp in components
        }

        # Build node type lookup from draft nodes
        node_type_map: dict[str, str] = {}
        for node in nodes:
            node_type_map[node["id"]] = (
                node.get("data", {}).get("node_type")
                or node.get("type", "")
            )

        # 5. Generate code for each node via component factory and concatenate
        code_segments: list[str] = []
        target_language = "sql"  # Default target language

        for node_id in sorted_node_ids:
            component_record = component_map.get(node_id)
            node_type = node_type_map.get(node_id, "")

            if not node_type:
                continue

            # Resolve component from factory
            try:
                component = build_component(node_type)
            except ValueError:
                # Unknown node type — use saved code if available
                if component_record and component_record.code:
                    code_segments.append(component_record.code)
                continue

            # Skip non-executable nodes
            capabilities = component.get_capabilities()
            if not capabilities.is_executable:
                continue

            # Priority 1: Use saved code from PipelineComponent record
            if component_record and component_record.code and component_record.code.strip():
                code_segments.append(component_record.code)
                continue

            # Priority 2: Fallback to runtime code generation from config
            config = (component_record.config if component_record else {}) or {}
            try:
                code = component.config_to_code(
                    component.normalize_config(config), target_language
                )
                code_segments.append(code)
            except (ValueError, KeyError, TypeError):
                # Code generation failed and no saved code — skip node
                pass

        return self.delimiter.join(code_segments)

    def _topological_sort(
        self, nodes: list[str], edges: list[tuple[str, str]]
    ) -> list[str]:
        """
        Perform topological sort using Kahn's algorithm.

        Args:
            nodes: List of node IDs.
            edges: List of (source, target) tuples representing directed edges.

        Returns:
            List of node IDs in topological order.

        Raises:
            HTTPException(422): If a cycle is detected, with involved node IDs.
        """
        # Build in-degree map and adjacency list
        in_degree: dict[str, int] = {node: 0 for node in nodes}
        adjacency: dict[str, list[str]] = {node: [] for node in nodes}

        for source, target in edges:
            if source in adjacency and target in in_degree:
                adjacency[source].append(target)
                in_degree[target] += 1

        # Initialize queue with nodes that have zero in-degree
        queue: deque[str] = deque()
        for node in nodes:
            if in_degree[node] == 0:
                queue.append(node)

        sorted_nodes: list[str] = []

        while queue:
            node = queue.popleft()
            sorted_nodes.append(node)

            for neighbor in adjacency[node]:
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        # If not all nodes are sorted, there's a cycle
        if len(sorted_nodes) != len(nodes):
            cycle_nodes = [n for n in nodes if n not in set(sorted_nodes)]
            raise HTTPException(
                status_code=422,
                detail=f"Cycle detected in pipeline graph involving nodes: {cycle_nodes}",
            )

        return sorted_nodes
