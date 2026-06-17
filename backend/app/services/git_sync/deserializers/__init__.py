"""
Git Sync deserializers — parse YAML + code files back into platform entity data.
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
    registry.register("pipeline", PipelineDeserializer())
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
    "AgentDeserializer",
    "SemanticModelDeserializer",
    "DomainModelDeserializer",
    "ConnectionDeserializer",
    "PolicyDeserializer",
    "ContractDeserializer",
    "build_default_deserializer_registry",
]
