"""
Pipeline service factory — registry, decorator, and builder.
"""

from enum import Enum
from typing import Dict, Type

from .base import PipelineServiceBase


class PipelineServiceType(str, Enum):
    DEFAULT = "default"
    # Future: TEMPORAL = "temporal", AIRFLOW = "airflow"


PIPELINE_SERVICE_REGISTRY: Dict[str, Type[PipelineServiceBase]] = {}


def register_pipeline_service(service_type: str):
    """Decorator for auto-registration."""
    def wrapper(cls: Type[PipelineServiceBase]):
        PIPELINE_SERVICE_REGISTRY[service_type] = cls
        return cls
    return wrapper


def build_pipeline_service(service_type: str = "default") -> PipelineServiceBase:
    """Factory builder — create service instance from registry."""
    cls = PIPELINE_SERVICE_REGISTRY.get(service_type)
    if not cls:
        known = ", ".join(PIPELINE_SERVICE_REGISTRY.keys()) or "None registered"
        raise ValueError(f"Pipeline service type '{service_type}' not registered. Known: {known}")
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
