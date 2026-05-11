"""
Data endpoint service factory — registry, decorator, and builder.
"""

from enum import Enum
from typing import Dict, Type

from .base import DataEndpointServiceBase


class DataEndpointServiceType(str, Enum):
    DEFAULT = "default"


DATA_ENDPOINT_SERVICE_REGISTRY: Dict[str, Type[DataEndpointServiceBase]] = {}


def register_data_endpoint_service(service_type: str):
    """Decorator for auto-registration."""
    def wrapper(cls: Type[DataEndpointServiceBase]):
        DATA_ENDPOINT_SERVICE_REGISTRY[service_type] = cls
        return cls
    return wrapper


def build_data_endpoint_service(service_type: str = "default") -> DataEndpointServiceBase:
    """Factory builder — create service instance from registry."""
    cls = DATA_ENDPOINT_SERVICE_REGISTRY.get(service_type)
    if not cls:
        known = ", ".join(DATA_ENDPOINT_SERVICE_REGISTRY.keys()) or "None registered"
        raise ValueError(
            f"Data endpoint service type '{service_type}' not registered. Known: {known}"
        )
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
