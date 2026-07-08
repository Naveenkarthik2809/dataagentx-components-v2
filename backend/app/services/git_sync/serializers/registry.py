"""
SerializerRegistry — maps entity type strings to serializer instances.
"""

from typing import Optional

from app.services.git_sync.serializers.base import BaseSerializer


class SerializerRegistry:
    """Registry for entity-type-specific serializers."""

    def __init__(self):
        self._serializers: dict[str, BaseSerializer] = {}

    def register(self, entity_type: str, serializer: BaseSerializer) -> None:
        """Register a serializer for an entity type."""
        self._serializers[entity_type] = serializer

    def get(self, entity_type: str) -> Optional[BaseSerializer]:
        """Get the serializer for an entity type."""
        return self._serializers.get(entity_type)

    def get_or_raise(self, entity_type: str) -> BaseSerializer:
        """Get the serializer for an entity type, raising if not found."""
        serializer = self._serializers.get(entity_type)
        if serializer is None:
            raise ValueError(f"No serializer registered for entity type: {entity_type}")
        return serializer

    @property
    def supported_types(self) -> list[str]:
        """Return all registered entity types."""
        return list(self._serializers.keys())
