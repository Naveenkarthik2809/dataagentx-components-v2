# core/storage/provider.py
from abc import abstractmethod
from io import IOBase
from dataclasses import dataclass
from core.providers.base import BaseProvider


@dataclass
class StorageObject:
    bucket: str
    key: str
    size: int
    content_type: str
    metadata: dict[str, str]


class StorageProvider(BaseProvider):
    """Abstract interface for object storage backends."""

    @abstractmethod
    def upload(self, bucket: str, key: str, data: IOBase,
               content_type: str = "application/octet-stream",
               metadata: dict | None = None) -> StorageObject: ...

    @abstractmethod
    def download(self, bucket: str, key: str) -> IOBase: ...

    @abstractmethod
    def delete(self, bucket: str, key: str) -> None: ...

    @abstractmethod
    def list_objects(self, bucket: str, prefix: str) -> list[StorageObject]: ...

    @abstractmethod
    def generate_presigned_url(self, bucket: str, key: str,
                                expires_seconds: int = 3600) -> str: ...

    @abstractmethod
    def delete_prefix(self, bucket: str, prefix: str) -> int: ...

    @abstractmethod
    def ensure_bucket(self, bucket: str) -> None: ...
