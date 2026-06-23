"""
Git Sync deserializers — parse YAML + code files back into platform entity data.

All pipelines use the standard format (pipeline.yaml + nodes/). The SmartPipelineDeserializer
retains a lightweight V1 fallback (metadata.yaml) for importing legacy repos.
"""

from app.services.git_sync.deserializers.base import BaseDeserializer
from app.services.git_sync.deserializers.pipeline_deserializer import PipelineDeserializer
from app.services.git_sync.deserializers.generic_deserializer import (
    AgentDeserializer,
    ConnectionDeserializer,
    ContractDeserializer,
    DomainModelDeserializer,
    PolicyDeserializer,
    SemanticModelDeserializer,
)
from app.services.git_sync.models import DeserializationError, DeserializationResult

import yaml


class SmartPipelineDeserializer(BaseDeserializer):
    """Pipeline deserializer that auto-detects V1 (metadata.yaml) vs standard (pipeline.yaml + nodes/) format.

    The standard format is primary. V1 fallback is kept inline for importing legacy repos
    that still have the old metadata.yaml structure. Once all repos are migrated
    (by pushing with the standard serializer), the V1 path becomes unreachable.
    """

    def __init__(self):
        self._primary = PipelineDeserializer()

    def get_entity_type(self) -> str:
        return "pipeline"

    def get_schema(self):
        return None

    def _build_entity_data(self, metadata, code_files, source_path):
        # Not used directly — deserialize() is overridden
        return None, []

    def deserialize(self, files: dict[str, str], source_path: str = "") -> DeserializationResult:
        """Detect format and delegate to the appropriate deserializer."""
        has_pipeline_yaml = any(path.endswith("pipeline.yaml") for path in files)
        has_metadata_yaml = any(
            path.endswith("metadata.yaml") or path.endswith("metadata.yml")
            for path in files
        )

        if has_pipeline_yaml:
            return self._primary.deserialize(files, source_path)
        elif has_metadata_yaml:
            return self._deserialize_v1_legacy(files, source_path)
        else:
            # Default to standard format — it produces better error messages
            return self._primary.deserialize(files, source_path)

    def _deserialize_v1_legacy(
        self, files: dict[str, str], source_path: str
    ) -> DeserializationResult:
        """Lightweight V1 fallback: parse metadata.yaml into the same output shape as standard format.

        V1 format stores everything in metadata.yaml with drafts containing
        inline nodes/connections. Code files are referenced via _code_files.
        """
        errors: list[DeserializationError] = []

        # Find metadata.yaml
        metadata_content = None
        for path, content in files.items():
            if path.endswith("metadata.yaml") or path.endswith("metadata.yml"):
                metadata_content = content
                break

        if metadata_content is None:
            errors.append(DeserializationError(
                file_path=source_path or "unknown",
                field_name=None,
                error_type="missing_file",
                message="metadata.yaml not found (V1 legacy format)",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        try:
            metadata = yaml.safe_load(metadata_content)
        except yaml.YAMLError as e:
            errors.append(DeserializationError(
                file_path=source_path,
                field_name=None,
                error_type="syntax_error",
                message=f"YAML parse error in metadata.yaml: {e}",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        if not isinstance(metadata, dict):
            errors.append(DeserializationError(
                file_path=source_path,
                field_name=None,
                error_type="invalid_value",
                message="metadata.yaml must be a YAML mapping",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        name = metadata.get("name", "")
        if not name:
            errors.append(DeserializationError(
                file_path=source_path,
                field_name="name",
                error_type="missing_field",
                message="Required field 'name' is missing",
            ))
            return DeserializationResult(
                entity_type="pipeline",
                entity_data=None,
                errors=errors,
                source_path=source_path,
            )

        # Extract nodes and connections from drafts
        drafts = metadata.get("drafts", [])
        nodes: list = []
        connections: list = []
        if drafts and isinstance(drafts, list) and len(drafts) > 0:
            latest_draft = drafts[-1]
            if isinstance(latest_draft, dict):
                nodes = latest_draft.get("nodes", [])
                connections = latest_draft.get("connections", [])

        # Re-inline code from separate files (V1 _code_files references)
        code_refs = metadata.get("_code_files", [])
        if code_refs:
            ref_map = {ref["node_id"]: ref["code_file"] for ref in code_refs if "node_id" in ref}
            code_files = {
                path: content for path, content in files.items()
                if not (path.endswith("metadata.yaml") or path.endswith("metadata.yml"))
            }
            for draft in drafts:
                if not isinstance(draft, dict):
                    continue
                for node in draft.get("nodes", []):
                    if not isinstance(node, dict):
                        continue
                    node_id = node.get("id")
                    if node_id and node_id in ref_map:
                        filename = ref_map[node_id]
                        # Find code file content
                        for fp, fc in code_files.items():
                            if fp.endswith(f"/{filename}") or fp == filename:
                                node["code"] = fc
                                break

        return DeserializationResult(
            entity_type="pipeline",
            entity_data={
                "name": name,
                "slug": "",
                "pipeline_project_id": "",
                "pipeline_type": metadata.get("pipeline_type", "orchestration"),
                "environment": metadata.get("environment", "DEV"),
                "status": metadata.get("status", "draft"),
                "description": metadata.get("description"),
                "schedule": metadata.get("schedule"),
                "nodes": nodes,
                "connections": connections,
            },
            errors=errors,
            source_path=source_path,
        )


class DeserializerRegistry:
    """Registry for entity-type-specific deserializers."""

    def __init__(self):
        self._deserializers: dict[str, BaseDeserializer] = {}

    def register(self, entity_type: str, deserializer: BaseDeserializer) -> None:
        self._deserializers[entity_type] = deserializer

    def get(self, entity_type: str) -> BaseDeserializer | None:
        return self._deserializers.get(entity_type)

    def get_or_raise(self, entity_type: str) -> BaseDeserializer:
        d = self._deserializers.get(entity_type)
        if d is None:
            raise ValueError(f"No deserializer registered for entity type: {entity_type}")
        return d

    @property
    def supported_types(self) -> list[str]:
        return list(self._deserializers.keys())


def build_default_deserializer_registry() -> DeserializerRegistry:
    """Create a DeserializerRegistry with all entity type deserializers registered."""
    registry = DeserializerRegistry()
    registry.register("pipeline", SmartPipelineDeserializer())
    registry.register("agent", AgentDeserializer())
    registry.register("semantic_model", SemanticModelDeserializer())
    registry.register("domain_model", DomainModelDeserializer())
    registry.register("connection", ConnectionDeserializer())
    registry.register("policy", PolicyDeserializer())
    registry.register("contract", ContractDeserializer())
    return registry


__all__ = [
    "BaseDeserializer",
    "DeserializerRegistry",
    "PipelineDeserializer",
    "SmartPipelineDeserializer",
    "AgentDeserializer",
    "SemanticModelDeserializer",
    "DomainModelDeserializer",
    "ConnectionDeserializer",
    "PolicyDeserializer",
    "ContractDeserializer",
    "build_default_deserializer_registry",
]
