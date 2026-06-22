"""
Git Sync deserializers — parse YAML + code files back into platform entity data.
"""

from app.services.git_sync.deserializers.base import BaseDeserializer
from app.services.git_sync.deserializers.pipeline_deserializer import PipelineDeserializer
from app.services.git_sync.deserializers.pipeline_v2_deserializer import PipelineV2Deserializer
from app.services.git_sync.deserializers.generic_deserializer import (
    AgentDeserializer,
    ConnectionDeserializer,
    ContractDeserializer,
    DomainModelDeserializer,
    PolicyDeserializer,
    SemanticModelDeserializer,
)
from app.services.git_sync.models import DeserializationResult


class SmartPipelineDeserializer(BaseDeserializer):
    """Pipeline deserializer that auto-detects V1 (metadata.yaml) vs V2 (pipeline.yaml + nodes/) format.

    Tries V2 first (if pipeline.yaml exists), falls back to V1 (metadata.yaml).
    """

    def __init__(self):
        self._v1 = PipelineDeserializer()
        self._v2 = PipelineV2Deserializer()

    def get_entity_type(self) -> str:
        return "pipeline"

    def get_schema(self):
        return None

    def _build_entity_data(self, metadata, code_files, source_path):
        # Not used directly — deserialize() is overridden
        return None, []

    def deserialize(self, files: dict[str, str], source_path: str = "") -> DeserializationResult:
        """Detect format and delegate to the appropriate deserializer."""
        # Check if any file matches the V2 pattern (pipeline.yaml)
        has_pipeline_yaml = any(
            path.endswith("pipeline.yaml") for path in files
        )
        # Check if any file matches the V1 pattern (metadata.yaml)
        has_metadata_yaml = any(
            path.endswith("metadata.yaml") or path.endswith("metadata.yml")
            for path in files
        )

        if has_pipeline_yaml:
            return self._v2.deserialize(files, source_path)
        elif has_metadata_yaml:
            return self._v1.deserialize(files, source_path)
        else:
            # Try V2 first, it produces better error messages
            return self._v2.deserialize(files, source_path)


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
