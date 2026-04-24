# pipeline/service.py
import uuid

from pipeline.dag_validator import DAGValidator, ValidationResult


class PipelineService:
    """Service layer for pipeline operations."""

    def __init__(self) -> None:
        self._validator = DAGValidator()

    def validate_dag(self, definition: dict) -> ValidationResult:
        """Validate a pipeline DAG definition."""
        return self._validator.validate(definition)

    def preview_dag(self, definition: dict) -> dict:
        """
        Return a DAG preview with node positions, edges, and execution order.

        The preview includes a simple auto-layout: nodes are positioned
        according to their topological order.
        """
        nodes = definition.get("nodes", [])
        edges = definition.get("edges", [])

        validation = self._validator.validate(definition)
        if not validation.valid:
            return {
                "valid": False,
                "errors": validation.errors,
                "nodes": [],
                "edges": [],
                "execution_order": [],
            }

        execution_order = self._validator.topological_sort(nodes, edges)

        # Simple horizontal layout based on topological order
        positioned_nodes = []
        for idx, node_id in enumerate(execution_order):
            node_data = next((n for n in nodes if n["id"] == node_id), {})
            positioned_nodes.append(
                {
                    "id": node_id,
                    "label": node_data.get("label", node_id),
                    "position": {"x": idx * 200, "y": 100},
                    "data": {k: v for k, v in node_data.items() if k != "id"},
                }
            )

        return {
            "valid": True,
            "errors": [],
            "nodes": positioned_nodes,
            "edges": [
                {"source": e["source"], "target": e["target"]} for e in edges
            ],
            "execution_order": execution_order,
        }

    def generate_dag(self, description: str, workspace_id: str) -> dict:
        """
        Generate a DAG from a natural language description.

        LLM integration is deferred — returns a placeholder DAG.
        """
        placeholder_id = str(uuid.uuid4())[:8]
        return {
            "nodes": [
                {"id": f"source_{placeholder_id}", "label": "Source", "type": "source"},
                {"id": f"transform_{placeholder_id}", "label": "Transform", "type": "transform"},
                {"id": f"destination_{placeholder_id}", "label": "Destination", "type": "destination"},
            ],
            "edges": [
                {"source": f"source_{placeholder_id}", "target": f"transform_{placeholder_id}"},
                {"source": f"transform_{placeholder_id}", "target": f"destination_{placeholder_id}"},
            ],
            "description": description,
            "workspace_id": workspace_id,
            "generated": True,
            "stub": True,
        }

    def trigger_pipeline(self, pipeline_id: str, params: dict) -> str:
        """
        Trigger pipeline execution.

        Temporal/WorkflowManager integration is deferred — returns a
        placeholder workflow run ID.
        """
        workflow_run_id = f"wf-{uuid.uuid4()}"
        return workflow_run_id
