"""
PipelineV2Deserializer — Parses the standard folder structure back into pipeline state.

Reads:
  pipelines/{slug}/
  ├── pipeline.yaml               ← Workflow graph + node references
  └── nodes/
      ├── {node-label-slug}.yaml  ← Node structure (id, type, label, position)
      └── ...

Returns:
  - nodes: list of CanvasNode dicts (for pipeline.drafts)
  - connections: list of connection dicts (for pipeline.drafts)
  - pipeline metadata (name, pipeline_project_id, etc.)

Design:
  - Git stores structure only (layout, connections)
  - All runtime data (code, config, credentials) stays in DB — not touched on import
"""

from typing import Optional

import yaml

from app.services.git_sync.models import DeserializationError, DeserializationResult


class PipelineV2DeserializationData:
    """Structured output from V2 deserialization."""

    def __init__(self):
        self.name: str = ""
        self.slug: str = ""
        self.pipeline_project_id: str = ""
        self.pipeline_type: str = "orchestration"
        self.environment: str = "DEV"
        self.status: str = "draft"
        self.description: Optional[str] = None
        self.schedule: Optional[dict] = None
        self.nodes: list[dict] = []
        self.connections: list[dict] = []

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "slug": self.slug,
            "pipeline_project_id": self.pipeline_project_id,
            "pipeline_type": self.pipeline_type,
            "environment": self.environment,
            "status": self.status,
            "description": self.description,
            "schedule": self.schedule,
            "nodes": self.nodes,
            "connections": self.connections,
        }


class PipelineV2Deserializer:
    """Deserializes the standard pipeline folder structure from Git.

    Only reads structural data (nodes layout, connections). Does NOT touch
    runtime config or code — those live exclusively in the DB.

    Usage:
        deserializer = PipelineV2Deserializer()
        result = deserializer.deserialize(files)
        # result.entity_data contains {nodes, connections, name, ...}
    """

    def deserialize(
        self, files: dict[str, str], source_path: str = ""
    ) -> DeserializationResult:
        """Parse all files in a pipeline folder into structured data.

        Args:
            files: dict of relative_path → file content (from Git API)
            source_path: Base path of the pipeline folder (for error reporting)

        Returns:
            DeserializationResult with entity_data containing nodes and connections.
        """
        errors: list[DeserializationError] = []
        data = PipelineV2DeserializationData()

        # ── Find and parse pipeline.yaml ──────────────────────────────────
        pipeline_yaml_content = None
        pipeline_yaml_path = None
        for path, content in files.items():
            if path.endswith("pipeline.yaml"):
                pipeline_yaml_content = content
                pipeline_yaml_path = path
                break

        if pipeline_yaml_content is None:
            errors.append(DeserializationError(
                file_path=source_path or "unknown",
                field_name=None,
                error_type="missing_file",
                message="pipeline.yaml not found in pipeline folder",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        try:
            pipeline_meta = yaml.safe_load(pipeline_yaml_content)
        except yaml.YAMLError as e:
            errors.append(DeserializationError(
                file_path=pipeline_yaml_path or source_path,
                field_name=None,
                error_type="syntax_error",
                message=f"YAML parse error in pipeline.yaml: {e}",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        if not isinstance(pipeline_meta, dict):
            errors.append(DeserializationError(
                file_path=pipeline_yaml_path or source_path,
                field_name=None,
                error_type="invalid_value",
                message="pipeline.yaml must be a YAML mapping",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        # ── Extract pipeline-level fields ─────────────────────────────────
        data.name = pipeline_meta.get("name", "")
        data.slug = pipeline_meta.get("slug", "")
        data.pipeline_project_id = pipeline_meta.get("pipeline_project_id", "")
        data.pipeline_type = pipeline_meta.get("pipeline_type", "orchestration")
        data.environment = pipeline_meta.get("environment", "DEV")
        data.status = pipeline_meta.get("status", "draft")
        data.description = pipeline_meta.get("description")
        data.schedule = pipeline_meta.get("schedule")

        if not data.name:
            errors.append(DeserializationError(
                file_path=pipeline_yaml_path or source_path,
                field_name="name",
                error_type="missing_field",
                message="Required field 'name' is missing from pipeline.yaml",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        # ── Parse node references ─────────────────────────────────────────
        node_refs = pipeline_meta.get("node_refs", [])
        workflow = pipeline_meta.get("workflow", [])

        # Collect node YAML files
        node_files: dict[str, str] = {}  # filename → content
        for path, content in files.items():
            if "/nodes/" in path and path.endswith(".yaml"):
                filename = path.rsplit("/", 1)[-1]
                node_files[filename] = content

        # ── Build nodes from refs ─────────────────────────────────────────
        for ref in node_refs:
            if not isinstance(ref, dict):
                continue

            node_id = ref.get("id", "")
            node_type = ref.get("type", "")
            node_label = ref.get("label", "")
            node_file = ref.get("file")

            # Start node — build directly from ref (no separate file)
            if node_type == "start" or node_file is None:
                data.nodes.append({
                    "id": node_id,
                    "type": node_type or "start",
                    "label": node_label or "Start",
                    "position": {"x": 100, "y": 200},
                    "width": 180,
                    "height": 48,
                    "selected": False,
                    "config": {"nodeMode": "output-only"},
                })
                continue

            # Look up the node YAML file
            node_content = node_files.get(node_file)
            if node_content is None:
                errors.append(DeserializationError(
                    file_path=f"{source_path}/nodes/{node_file}",
                    field_name=None,
                    error_type="missing_file",
                    message=f"Node file '{node_file}' referenced but not found",
                ))
                # Still add a minimal node so the workflow doesn't break
                data.nodes.append({
                    "id": node_id,
                    "type": node_type,
                    "label": node_label,
                    "position": {"x": 300, "y": 200},
                    "width": 180,
                    "height": 48,
                    "selected": False,
                    "config": {},
                })
                continue

            # Parse node YAML
            try:
                node_data = yaml.safe_load(node_content)
            except yaml.YAMLError:
                errors.append(DeserializationError(
                    file_path=f"{source_path}/nodes/{node_file}",
                    field_name=None,
                    error_type="syntax_error",
                    message=f"YAML parse error in node file '{node_file}'",
                ))
                data.nodes.append({
                    "id": node_id,
                    "type": node_type,
                    "label": node_label,
                    "position": {"x": 300, "y": 200},
                    "width": 180,
                    "height": 48,
                    "selected": False,
                    "config": {},
                })
                continue

            if not isinstance(node_data, dict):
                continue

            # Build CanvasNode from node YAML (structure + config)
            position = node_data.get("position", {"x": 300, "y": 200})
            canvas_node = {
                "id": node_data.get("node_id", node_id),
                "type": node_data.get("type", node_type),
                "label": node_data.get("label", node_label),
                "position": position if isinstance(position, dict) else {"x": 300, "y": 200},
                "width": node_data.get("width", 180),
                "height": node_data.get("height", 48),
                "selected": False,
                "config": node_data.get("config", {}),  # Restored config from Git
            }
            data.nodes.append(canvas_node)

        # ── Build connections from workflow ────────────────────────────────
        for idx, conn in enumerate(workflow):
            if not isinstance(conn, dict):
                continue
            source_id = conn.get("source", "")
            target_id = conn.get("target", "")
            # Skip invalid connections with missing source or target
            if not source_id or not target_id:
                continue
            data.connections.append({
                "id": f"conn-{idx}-{source_id}-{target_id}",
                "sourceNodeId": source_id,
                "targetNodeId": target_id,
                "sourceHandle": conn.get("source_handle", "right"),
                "targetHandle": conn.get("target_handle", "left"),
            })

        # ── Return result ─────────────────────────────────────────────────
        return DeserializationResult(
            entity_type="pipeline",
            entity_data=data.to_dict(),
            errors=errors,
            source_path=source_path,
        )
