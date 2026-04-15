# core/runtime_engine/manager.py
from core.providers.base import ProviderRegistry
from core.runtime_engine.provider import RuntimeEngineProvider


class RuntimeEngineManager:
    """Facade that resolves and delegates to RuntimeEngineProvider instances."""

    def resolve_engine(self, engine_name: str | None = None) -> RuntimeEngineProvider:
        """Resolve engine by name. Defaults to 'polars' if not specified."""
        from django.conf import settings
        config = settings.PROVIDER_CONFIG.get("runtime_engine", {})
        if engine_name:
            config = {**config, "provider": engine_name}
        return ProviderRegistry.resolve("runtime_engine", config)

    def health_check(self) -> bool:
        try:
            engine = self.resolve_engine()
            return engine.health_check()
        except Exception:
            return False
