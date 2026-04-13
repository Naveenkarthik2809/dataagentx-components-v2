# core/providers/base.py
from abc import ABC, abstractmethod
from typing import Any, TypeVar, Type

T = TypeVar("T", bound="BaseProvider")


class BaseProvider(ABC):
    """Abstract base for all infrastructure providers."""

    @abstractmethod
    def initialize(self, config: dict[str, Any]) -> None:
        """Initialize the provider with configuration."""
        ...

    @abstractmethod
    def health_check(self) -> bool:
        """Check if the provider is healthy and reachable."""
        ...

    @abstractmethod
    def shutdown(self) -> None:
        """Gracefully shut down the provider."""
        ...


class ProviderNotFoundError(Exception):
    """Raised when a requested provider is not registered."""

    def __init__(self, provider_type: str, provider_name: str, available: list[str]):
        self.provider_type = provider_type
        self.provider_name = provider_name
        self.available = available
        super().__init__(
            f"Provider '{provider_name}' not found for type '{provider_type}'. "
            f"Available: {available}"
        )


class ProviderInitializationError(Exception):
    """Raised when a provider fails to initialize."""

    def __init__(self, provider_type: str, provider_name: str, cause: Exception):
        self.provider_type = provider_type
        self.provider_name = provider_name
        self.cause = cause
        super().__init__(
            f"Failed to initialize provider '{provider_name}' "
            f"for type '{provider_type}': {cause}"
        )


class ProviderRegistry:
    """
    Singleton registry that maps provider types to implementations.
    Providers are registered at startup and resolved by managers at runtime.
    Instances are cached by (type, name) for reuse.
    """
    _providers: dict[str, dict[str, Type[BaseProvider]]] = {}
    _instances: dict[str, BaseProvider] = {}

    @classmethod
    def register(cls, provider_type: str, name: str, provider_class: Type[BaseProvider]) -> None:
        """Register a provider class under a type and name."""
        if provider_type not in cls._providers:
            cls._providers[provider_type] = {}
        cls._providers[provider_type][name] = provider_class

    @classmethod
    def resolve(cls, provider_type: str, config: dict[str, Any]) -> BaseProvider:
        """
        Resolve and return the configured provider for a given type.

        Reads 'provider' key from config to determine which implementation.
        Caches instances by (type, name) — same type+name always returns same instance.

        Preconditions:
          - config contains a 'provider' key with a string value
          - The named provider is registered for the given type

        Postconditions:
          - Returns an initialized BaseProvider instance
          - Instance is cached: subsequent calls with same type+name return same object
          - Raises ProviderNotFoundError if provider name not registered
          - Raises ProviderInitializationError if initialize() fails
        """
        provider_name = config.get("provider", "")
        cache_key = f"{provider_type}:{provider_name}"

        if cache_key in cls._instances:
            return cls._instances[cache_key]

        type_providers = cls._providers.get(provider_type, {})
        if provider_name not in type_providers:
            raise ProviderNotFoundError(
                provider_type, provider_name, list(type_providers.keys())
            )

        provider_class = type_providers[provider_name]
        instance = provider_class()

        try:
            provider_config = config.get(provider_name, {})
            instance.initialize(provider_config)
        except Exception as e:
            raise ProviderInitializationError(provider_type, provider_name, e)

        cls._instances[cache_key] = instance
        return instance

    @classmethod
    def get_available(cls, provider_type: str) -> list[str]:
        """List all registered provider names for a type."""
        return list(cls._providers.get(provider_type, {}).keys())

    @classmethod
    def reset(cls) -> None:
        """Reset registry — clears all cached instances and registrations. For testing."""
        cls._providers.clear()
        cls._instances.clear()
