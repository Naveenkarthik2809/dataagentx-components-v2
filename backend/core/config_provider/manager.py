# core/config_provider/manager.py
from contextlib import contextmanager
from core.providers.base import ProviderRegistry
from core.config_provider.provider import ConfigProvider


class ConfigManager:
    """Facade that delegates to the active ConfigProvider."""

    def __init__(self, provider: ConfigProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "ConfigManager":
        provider = ProviderRegistry.resolve("config", config)
        return cls(provider)

    def get(self, key): return self._provider.get(key)
    def set(self, key, value, ttl=None): self._provider.set(key, value, ttl)
    def delete(self, key): self._provider.delete(key)
    def watch(self, key_prefix, callback): self._provider.watch(key_prefix, callback)

    @contextmanager
    def distributed_lock(self, lock_name, ttl=30):
        with self._provider.distributed_lock(lock_name, ttl) as acquired:
            yield acquired

    def store_secret(self, key, encrypted_value): self._provider.store_secret(key, encrypted_value)
    def get_secret(self, key): return self._provider.get_secret(key)
    def health_check(self) -> bool: return self._provider.health_check()
