"""
Git Sync serializers — convert platform entities into file representations
(YAML metadata + native code files).
"""

from app.services.git_sync.serializers.base import BaseSerializer
from app.services.git_sync.serializers.registry import SerializerRegistry
from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer
from app.services.git_sync.serializers.pipeline_v2_serializer import PipelineV2Serializer
from app.services.git_sync.serializers.agent_serializer import AgentSerializer
from app.services.git_sync.serializers.semantic_model_serializer import SemanticModelSerializer
from app.services.git_sync.serializers.generic_serializer import (
    ConnectionSerializer,
    ContractSerializer,
    DomainModelSerializer,
    PolicySerializer,
)


def build_default_registry() -> SerializerRegistry:
    """Create a SerializerRegistry with all entity type serializers registered."""
    registry = SerializerRegistry()
    registry.register("pipeline", PipelineV2Serializer())
    registry.register("agent", AgentSerializer())
    registry.register("semantic_model", SemanticModelSerializer())
    registry.register("domain_model", DomainModelSerializer())
    registry.register("connection", ConnectionSerializer())
    registry.register("policy", PolicySerializer())
    registry.register("contract", ContractSerializer())
    return registry


__all__ = [
    "BaseSerializer",
    "SerializerRegistry",
    "PipelineSerializer",
    "PipelineV2Serializer",
    "AgentSerializer",
    "SemanticModelSerializer",
    "DomainModelSerializer",
    "ConnectionSerializer",
    "PolicySerializer",
    "ContractSerializer",
    "build_default_registry",
]
