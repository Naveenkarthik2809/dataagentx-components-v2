# core/config_provider/provider.py
from abc import abstractmethod
from contextlib import contextmanager
from typing import Any, Callable, Generator
from core.providers.base import BaseProvider


class ConfigProvider(BaseProvider):
    """Abstract interface for config/state store backends."""

    @abstractmethod
    def get(self, key: str) -> Any: ...

    @abstractmethod
    def set(self, key: str, value: Any, ttl: int | None = None) -> None: ...

    @abstractmethod
    def delete(self, key: str) -> None: ...

    @abstractmethod
    def watch(self, key_prefix: str, callback: Callable) -> None: ...

    @abstractmethod
    @contextmanager
    def distributed_lock(self, lock_name: str, ttl: int = 30) -> Generator[bool, None, None]: ...

    @abstractmethod
    def store_secret(self, key: str, encrypted_value: str) -> None: ...

    @abstractmethod
    def get_secret(self, key: str) -> str: ...
