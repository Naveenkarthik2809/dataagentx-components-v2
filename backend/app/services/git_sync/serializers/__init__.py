"""
Git Sync serializers — convert platform entities into file representations.

All pipelines use the standard folder-based format (pipeline.yaml + nodes/).
"""

from app.services.git_sync.serializers.base import BaseSerializer
from app.services.git_sync.serializers.registry import SerializerRegistry
from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer


def build_default_registry() -> SerializerRegistry:
    """Create a SerializerRegistry with the pipeline serializer registered."""
    registry = SerializerRegistry()
    registry.register("pipeline", PipelineSerializer())
    return registry


__all__ = [
    "BaseSerializer",
    "SerializerRegistry",
    "PipelineSerializer",
    "build_default_registry",
]
