"""Runtime provider factory and registry.

Provides a decorator-based registration pattern and a factory function
for instantiating runtime providers by type string.
"""

from typing import Dict, Type

from .base import RuntimeProviderBase

RUNTIME_PROVIDER_REGISTRY: Dict[str, Type[RuntimeProviderBase]] = {}


def register_runtime_provider(runtime_type: str):
    """Decorator for auto-registration of runtime providers."""

    def wrapper(cls: Type[RuntimeProviderBase]):
        RUNTIME_PROVIDER_REGISTRY[runtime_type] = cls
        return cls

    return wrapper


def get_runtime_provider(runtime_type: str, config: dict) -> RuntimeProviderBase:
    """Factory function — instantiate a runtime provider from registry."""
    cls = RUNTIME_PROVIDER_REGISTRY.get(runtime_type)
    if not cls:
        known = ", ".join(RUNTIME_PROVIDER_REGISTRY.keys()) or "None registered"
        raise ValueError(
            f"Runtime type '{runtime_type}' not supported. Supported: {known}"
        )
    return cls(config=config)
