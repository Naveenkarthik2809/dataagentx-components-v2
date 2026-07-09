"""
Agent service factory — registry, decorator, and builder.
"""

from enum import Enum
from typing import Dict, Type

from .base import AgentServiceBase


class AgentServiceType(str, Enum):
    DEFAULT = "default"


AGENT_SERVICE_REGISTRY: Dict[str, Type[AgentServiceBase]] = {}


def register_agent_service(service_type: str):
    """Decorator for auto-registration."""
    def wrapper(cls: Type[AgentServiceBase]):
        AGENT_SERVICE_REGISTRY[service_type] = cls
        return cls
    return wrapper


def build_agent_service(service_type: str = "default") -> AgentServiceBase:
    """Factory builder — create service instance from registry."""
    cls = AGENT_SERVICE_REGISTRY.get(service_type)
    if not cls:
        known = ", ".join(AGENT_SERVICE_REGISTRY.keys()) or "None registered"
        raise ValueError(f"Agent service type '{service_type}' not registered. Known: {known}")
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
