"""
Notification service factory — registry, decorator, and builder.
"""

from enum import Enum
from typing import Dict, Type

from .base import NotificationServiceBase


class NotificationServiceType(str, Enum):
    DEFAULT = "default"


NOTIFICATION_SERVICE_REGISTRY: Dict[str, Type[NotificationServiceBase]] = {}


def register_notification_service(service_type: str):
    """Decorator for auto-registration."""
    def wrapper(cls: Type[NotificationServiceBase]):
        NOTIFICATION_SERVICE_REGISTRY[service_type] = cls
        return cls
    return wrapper


def build_notification_service(service_type: str = "default") -> NotificationServiceBase:
    """Factory builder — create service instance from registry."""
    cls = NOTIFICATION_SERVICE_REGISTRY.get(service_type)
    if not cls:
        known = ", ".join(NOTIFICATION_SERVICE_REGISTRY.keys()) or "None registered"
        raise ValueError(f"Notification service type '{service_type}' not registered. Known: {known}")
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
