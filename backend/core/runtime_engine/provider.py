# core/runtime_engine/provider.py
from abc import abstractmethod
from typing import Any
from core.providers.base import BaseProvider


class RuntimeEngineProvider(BaseProvider):
    """Abstract interface for data processing engine backends (Polars, DuckDB, Pandas, Spark)."""

    @abstractmethod
    def execute_query(self, query: str, params: dict[str, Any] | None = None) -> Any: ...

    @abstractmethod
    def transform_data(self, input_data: Any, transformation_config: dict) -> Any: ...

    @abstractmethod
    def read_data(self, source_config: dict) -> Any: ...

    @abstractmethod
    def write_data(self, data: Any, destination_config: dict) -> None: ...
