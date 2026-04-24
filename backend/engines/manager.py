# engines/manager.py
"""RuntimeEngineManager — resolves the configured engine provider."""
from core.providers.base import ProviderRegistry
from core.runtime_engine.provider import RuntimeEngineProvider


class RuntimeEngineManager:
    """Resolves the runtime engine provider configured via RUNTIME_ENGINE_PROVIDER env var.

    Delegates to ProviderRegistry.resolve("runtime_engine", config) using the
    provider configuration from Django settings.
    """

    @staticmethod
    def resolve_engine() -> RuntimeEngineProvider:
        """Return the engine provider configured via RUNTIME_ENGINE_PROVIDER env var.

        Reads PROVIDER_CONFIG["runtime_engine"] from Django settings and delegates
        to ProviderRegistry.resolve("runtime_engine", config).
        """
        from django.conf import settings

        config = settings.PROVIDER_CONFIG.get("runtime_engine", {})
        return ProviderRegistry.resolve("runtime_engine", config)
