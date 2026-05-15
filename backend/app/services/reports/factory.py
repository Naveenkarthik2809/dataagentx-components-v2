"""
Report service factory — registry, decorator, and builder.
"""

from enum import Enum
from typing import Dict, Type

from .base import ReportServiceBase


class ReportServiceType(str, Enum):
    DEFAULT = "default"


REPORT_SERVICE_REGISTRY: Dict[str, Type[ReportServiceBase]] = {}


def register_report_service(service_type: str):
    """Decorator for auto-registration."""
    def wrapper(cls: Type[ReportServiceBase]):
        REPORT_SERVICE_REGISTRY[service_type] = cls
        return cls
    return wrapper


def build_report_service(service_type: str = "default") -> ReportServiceBase:
    """Factory builder — create service instance from registry."""
    cls = REPORT_SERVICE_REGISTRY.get(service_type)
    if not cls:
        known = ", ".join(REPORT_SERVICE_REGISTRY.keys()) or "None registered"
        raise ValueError(f"Report service type '{service_type}' not registered. Known: {known}")
    return cls()


# Import kinds to trigger registration
from .kinds import *  # noqa: F401, F403, E402
