"""
Encryption service factory — registry, decorator, and builder.
"""

from enum import Enum
from typing import Dict, Type

from .base import EncryptionServiceBase


class EncryptionServiceType(str, Enum):
    FERNET = "fernet"
    # Future: AES_GCM = "aes_gcm", VAULT = "vault"


ENCRYPTION_SERVICE_REGISTRY: Dict[str, Type[EncryptionServiceBase]] = {}


def register_encryption_service(service_type: str):
    """Decorator for auto-registration."""
    def wrapper(cls: Type[EncryptionServiceBase]):
        ENCRYPTION_SERVICE_REGISTRY[service_type] = cls
        return cls
    return wrapper


def build_encryption_service(service_type: str = "fernet") -> EncryptionServiceBase:
    """Factory builder — create service instance from registry."""
    cls = ENCRYPTION_SERVICE_REGISTRY.get(service_type)
    if not cls:
        known = ", ".join(ENCRYPTION_SERVICE_REGISTRY.keys()) or "None registered"
        raise ValueError(f"Encryption service type '{service_type}' not registered. Known: {known}")
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
