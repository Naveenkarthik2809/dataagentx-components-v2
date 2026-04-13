# core/observability/providers.py
from abc import abstractmethod
from typing import Any
from core.providers.base import BaseProvider


class MetricsProvider(BaseProvider):
    @abstractmethod
    def increment_counter(self, name: str, value: float = 1, labels: dict[str, str] | None = None) -> None: ...
    @abstractmethod
    def set_gauge(self, name: str, value: float, labels: dict[str, str] | None = None) -> None: ...
    @abstractmethod
    def observe_histogram(self, name: str, value: float, labels: dict[str, str] | None = None) -> None: ...


class LogProvider(BaseProvider):
    @abstractmethod
    def log_structured(self, level: str, event: str, data: dict[str, Any]) -> None: ...


class TraceProvider(BaseProvider):
    @abstractmethod
    def start_span(self, name: str, parent_span: Any | None = None, attributes: dict[str, str] | None = None) -> Any: ...
    @abstractmethod
    def end_span(self, span: Any, status: str = "ok") -> None: ...
    @abstractmethod
    def inject_context(self, headers: dict) -> dict: ...
    @abstractmethod
    def extract_context(self, headers: dict) -> Any: ...
