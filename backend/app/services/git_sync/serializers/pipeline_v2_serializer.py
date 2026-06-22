"""
PipelineV2Serializer — Standard folder-based serializer for pipelines.

Produces:
  pipelines/{slug}/
  ├── pipeline.yaml               ← Workflow graph + node references
  └── nodes/
      ├── {node-label-slug}.yaml  ← Node structure (id, type, label, position)
      └── ...

Design principles:
  - Git stores structure ONLY (what nodes exist, how they connect, canvas positions)
  - DB stores everything else (code, config, credentials, execution settings)
  - One file per node → granular diffs
  - Human-readable filenames from node labels
  - pipeline_project_id embedded for DB linkage on import
"""

import re
from typing import Any
from uuid import UUID

import yaml

from app.services.git_sync.models import SerializationResult, SerializedFile
from app.services.git_sync.serializers.base import BaseSerializer


class PipelineV2Serializer(BaseSerializer):
    """Standard folder-based serializer for pipeline entities."""

    ENTITY_TYPE = "pipeline"

    def serialize(
        self,
        entity: Any,
        path_prefix: str = "",
        components: list | None = None,
    ) -> SerializationResult:
        """Serialize a pipeline into the standard folder structure.

        Args:
            entity: Pipeline ORM model or dict with drafts.
            path_prefix: Optional path prefix (usually empty for pipeline repos).
            components: Ignored — components are DB-only, not serialized to Git.

        Returns:
            SerializationResult with all files for the pipeline folder.
        """
        entity_id = entity.id if hasattr(entity, "id") else entity.get("id")
        name = entity.name if hasattr(entity, "name") else entity.get("name", "")
        slug = self._slugify(name)
        base_path = self._build_path(path_prefix, "pipelines", slug)

        # Extract pipeline data
        data = self._extract_pipeline_data(entity)
        drafts = data.get("drafts", [])

        # Get the latest draft (nodes + connections)
        nodes: list[dict] = []
        connections: list[dict] = []
        if drafts and isinstance(drafts, list) and len(drafts) > 0:
            latest_draft = drafts[-1]
            if isinstance(latest_draft, dict):
                nodes = latest_draft.get("nodes", [])
                connections = latest_draft.get("connections", [])

        # Build all files
        files: list[SerializedFile] = []
        node_refs: list[dict] = []

        for node in nodes:
            if not isinstance(node, dict):
                continue
            node_id = node.get("id", "")
            node_type = node.get("type", "")
            node_label = node.get("label", node_id)
            node_slug = self._slugify_name(node_label)

            # Ensure unique slug
            node_slug = self._ensure_unique_slug(node_slug, [r.get("file", "") for r in node_refs])

            # Start node has no file — it's just a reference
            if node_type == "start":
                node_refs.append({
                    "id": node_id,
                    "type": node_type,
                    "label": node_label,
                    "file": None,
                })
                continue

            # Build node YAML file (structure + config, secrets excluded)
            node_data = {
                "kind": "node",
                "version": "1.0",
                "node_id": node_id,
                "type": node_type,
                "label": node_label,
                "position": node.get("position", {"x": 0, "y": 0}),
                "width": node.get("width", 180),
                "height": node.get("height", 48),
            }

            # Include node config with secrets stripped
            # Config contains things like: selectedTables, columnMappings,
            # connectionId (reference only, not the actual credentials),
            # schema, table, mappingConfig, etc.
            raw_config = node.get("config", {})
            if raw_config and isinstance(raw_config, dict):
                safe_config = self._strip_secrets_from_config(raw_config)
                if safe_config:
                    node_data["config"] = safe_config

            # Write node YAML
            node_yaml = yaml.dump(node_data, default_flow_style=False, sort_keys=False)
            files.append(
                SerializedFile(
                    relative_path=f"{base_path}/nodes/{node_slug}.yaml",
                    content=node_yaml,
                    extension=".yaml",
                )
            )

            node_refs.append({
                "id": node_id,
                "type": node_type,
                "label": node_label,
                "file": f"{node_slug}.yaml",
            })

        # Build workflow connections
        workflow: list[dict] = []
        for conn in connections:
            if not isinstance(conn, dict):
                continue
            # Handle both camelCase (from frontend/deserializer) and snake_case (from Pydantic model_dump)
            source_id = conn.get("sourceNodeId") or conn.get("source_node") or conn.get("source_node_id") or ""
            target_id = conn.get("targetNodeId") or conn.get("target_node") or conn.get("target_node_id") or ""
            source_handle = conn.get("sourceHandle") or conn.get("source_handle") or "right"
            target_handle = conn.get("targetHandle") or conn.get("target_handle") or "left"
            # Skip connections with missing source/target (invalid)
            if not source_id or not target_id:
                continue
            workflow.append({
                "source": source_id,
                "target": target_id,
                "source_handle": source_handle,
                "target_handle": target_handle,
            })

        # Build pipeline.yaml
        pipeline_project_id = ""
        if hasattr(entity, "pipeline_project_id") and entity.pipeline_project_id:
            pipeline_project_id = str(entity.pipeline_project_id)
        elif isinstance(entity, dict):
            pipeline_project_id = str(entity.get("pipeline_project_id", ""))

        pipeline_data = {
            "kind": "pipeline",
            "version": "1.0",
            "name": name,
            "slug": slug,
            "pipeline_project_id": pipeline_project_id,
            "pipeline_type": data.get("pipeline_type", "orchestration"),
            "environment": data.get("environment", "DEV"),
            "status": data.get("status", "draft"),
            "workflow": workflow,
            "node_refs": node_refs,
        }

        # Add optional description/schedule if present
        if data.get("description"):
            pipeline_data["description"] = data["description"]
        if data.get("schedule"):
            pipeline_data["schedule"] = data["schedule"]

        pipeline_yaml = yaml.dump(pipeline_data, default_flow_style=False, sort_keys=False)
        files.insert(
            0,
            SerializedFile(
                relative_path=f"{base_path}/pipeline.yaml",
                content=pipeline_yaml,
                extension=".yaml",
            ),
        )

        checksum = self._compute_checksum(files)
        return SerializationResult(
            entity_id=entity_id,
            entity_type=self.ENTITY_TYPE,
            entity_slug=slug,
            files=files,
            checksum=checksum,
        )

    def _extract_pipeline_data(self, entity: Any) -> dict:
        """Extract pipeline data from ORM model or dict."""
        if isinstance(entity, dict):
            return dict(entity)
        return {
            "name": entity.name,
            "description": getattr(entity, "description", None),
            "status": getattr(entity, "status", "draft"),
            "environment": getattr(entity, "environment", "DEV"),
            "pipeline_type": getattr(entity, "pipeline_type", "orchestration"),
            "schedule": getattr(entity, "schedule", None),
            "drafts": getattr(entity, "drafts", []) or [],
        }

    def _slugify_name(self, name: str) -> str:
        """Convert a name to a filesystem-safe slug."""
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        slug = re.sub(r"-+", "-", slug)
        return slug or "unnamed"

    def _ensure_unique_slug(self, slug: str, existing_files: list[str]) -> str:
        """Ensure the slug doesn't collide with existing file names."""
        existing_slugs = {f.replace(".yaml", "") for f in existing_files if f}
        if slug not in existing_slugs:
            return slug
        counter = 2
        while f"{slug}-{counter}" in existing_slugs:
            counter += 1
        return f"{slug}-{counter}"

    def _language_to_extension(self, language: str) -> str:
        """Map language to file extension."""
        mapping = {
            "sql": ".sql",
            "python": ".py",
            "py": ".py",
        }
        return mapping.get(language.lower(), ".sql")

    # Fields that must NEVER go to Git (actual credentials / connection details)
    SECRET_FIELD_PATTERNS = {
        "connectionAuth",
        "password",
        "secret",
        "token",
        "access_key",
        "secret_key",
        "private_key",
        "encryptionKey",
    }

    def _strip_secrets_from_config(self, config: dict) -> dict:
        """Remove secret/credential fields from node config before serializing.

        Keeps everything useful for understanding the pipeline:
        - connectionId (reference, not the actual connection details)
        - selectedTables, schema, table, columns
        - mappingConfig, columnMappings
        - transformType, ruleSet, wizardCompleted
        - etc.

        Strips:
        - connectionAuth (actual credentials object)
        - password, secret, token, access_key, secret_key, private_key
        - encryptionKey
        """
        if not isinstance(config, dict):
            return config

        cleaned = {}
        for key, value in config.items():
            # Skip known secret fields
            if key in self.SECRET_FIELD_PATTERNS:
                continue
            # Skip fields matching secret patterns (case-insensitive)
            key_lower = key.lower()
            if any(pat in key_lower for pat in ("_secret", "_token", "_password", "_key", "auth_config", "authconfig")):
                continue
            # Recurse into nested dicts
            if isinstance(value, dict):
                cleaned[key] = self._strip_secrets_from_config(value)
            elif isinstance(value, list):
                cleaned[key] = [
                    self._strip_secrets_from_config(item) if isinstance(item, dict) else item
                    for item in value
                ]
            else:
                cleaned[key] = value

        return cleaned
