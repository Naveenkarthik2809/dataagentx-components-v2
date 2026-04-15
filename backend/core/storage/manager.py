# core/storage/manager.py
from io import IOBase
from core.providers.base import ProviderRegistry
from core.storage.provider import StorageObject, StorageProvider


class StorageManager:
    """Facade that delegates to the active StorageProvider."""

    def __init__(self, provider: StorageProvider):
        self._provider = provider

    @classmethod
    def from_config(cls, config: dict) -> "StorageManager":
        provider = ProviderRegistry.resolve("storage", config)
        return cls(provider)

    def upload(self, bucket, key, data, **kwargs) -> StorageObject:
        return self._provider.upload(bucket, key, data, **kwargs)

    def download(self, bucket, key) -> IOBase:
        return self._provider.download(bucket, key)

    def delete(self, bucket, key) -> None:
        self._provider.delete(bucket, key)

    def list_objects(self, bucket, prefix) -> list[StorageObject]:
        return self._provider.list_objects(bucket, prefix)

    def generate_presigned_url(self, bucket, key, expires_seconds=3600) -> str:
        return self._provider.generate_presigned_url(bucket, key, expires_seconds)

    def delete_prefix(self, bucket, prefix) -> int:
        return self._provider.delete_prefix(bucket, prefix)

    def ensure_bucket(self, bucket) -> None:
        self._provider.ensure_bucket(bucket)

    def health_check(self) -> bool:
        return self._provider.health_check()
