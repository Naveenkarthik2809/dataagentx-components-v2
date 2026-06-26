"""
Git Sync deserializers — parse YAML + code files back into platform entity data.

All pipelines use the standard format (pipeline.yaml + nodes/). The SmartPipelineDeserializer
retains a lightweight V1 fallback (metadata.yaml) for importing legacy repos.
"""

from app.services.git_sync.deserializers.base import BaseDeserializer
from app.services.git_sync.deserializers.pipeline_deserializer import PipelineDeserializer
from app.services.git_sync.models import DeserializationError, DeserializationResult

import yaml


class SmartPipelineDeserializer(BaseDeserializer):
    """Pipeline deserializer that auto-detects V1 (metadata.yaml) vs standard (pipeline.yaml + nodes/) format."""

    def __init__(self):
        self._primary = PipelineDeserializer()

    def get_entity_type(self) -> str:
        return "pipeline"

    def get_schema(self):
        return None

    def _build_entity_data(self, metadata, code_files, source_path):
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
            return self._primary.deserialize(files, source_path)

    def _deserialize_v1_legacy(
        self, files: dict[str, str], source_path: str
    ) -> DeserializationResult:
        """Lightweight V1 fallback for legacy repos with metadata.yaml."""
        errors: list[DeserializationError] = []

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
                entity_type="pipeline", entity_data=None, errors=errors, source_path=source_path,
            )

        try:
            metadata = yaml.safe_load(metadata_content)
        except yaml.YAMLError as e:
            errors.append(DeserializationError(
                file_path=source_path, field_name=None,
                error_type="syntax_error", message=f"YAML parse error: {e}",
            ))
            return DeserializationResult(
                entity_type="pipeline", entity_data=None, errors=errors, source_path=source_path,
            )

        if not isinstance(metadata, dict):
            return DeserializationResult(
                entity_type="pipeline", entity_data=None, errors=errors, source_path=source_path,
            )

        name = metadata.get("name", "")
        if not name:
            errors.append(DeserializationError(
                file_path=source_path, field_name="name",
                error_type="missing_field", message="Required field 'name' is missing",
            ))
            return DeserializationResult(
                entity_type="pipeline", entity_data=None, errors=errors, source_path=source_path,
            )

        drafts = metadata.get("drafts", [])
        nodes: list = []
        connections: list = []
        if drafts and isinstance(drafts, list) and len(drafts) > 0:
            latest_draft = drafts[-1]
            if isinstance(latest_draft, dict):
                nodes = latest_draft.get("nodes", [])
                connections = latest_draft.get("connections", [])

        return DeserializationResult(
            entity_type="pipeline",
            entity_data={
                "name": name, "slug": "", "pipeline_project_id": "",
                "pipeline_type": metadata.get("pipeline_type", "orchestration"),
                "environment": metadata.get("environment", "DEV"),
                "status": metadata.get("status", "draft"),
                "description": metadata.get("description"),
                "schedule": metadata.get("schedule"),
                "nodes": nodes, "connections": connections,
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
    """Create a DeserializerRegistry with the pipeline deserializer registered."""
    registry = DeserializerRegistry()
    registry.register("pipeline", SmartPipelineDeserializer())
    return registry


__all__ = [
    "BaseDeserializer",
    "DeserializerRegistry",
    "PipelineDeserializer",
    "SmartPipelineDeserializer",
    "build_default_deserializer_registry",
]
