"""
Contract service factory — registry, decorator, and builder.
"""

from enum import Enum
from typing import Dict, Type

from .base import ContractServiceBase


class ContractServiceType(str, Enum):
    DEFAULT = "default"


CONTRACT_SERVICE_REGISTRY: Dict[str, Type[ContractServiceBase]] = {}


def register_contract_service(service_type: str):
    """Decorator for auto-registration."""
    def wrapper(cls: Type[ContractServiceBase]):
        CONTRACT_SERVICE_REGISTRY[service_type] = cls
        return cls
    return wrapper


def build_contract_service(service_type: str = "default") -> ContractServiceBase:
    """Factory builder — create service instance from registry."""
    cls = CONTRACT_SERVICE_REGISTRY.get(service_type)
    if not cls:
        known = ", ".join(CONTRACT_SERVICE_REGISTRY.keys()) or "None registered"
        raise ValueError(f"Contract service type '{service_type}' not registered. Known: {known}")
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
