# engines/pandas_engine.py
"""Pandas-based data processing engine provider."""
import logging
from typing import Any

import pandas as pd

from core.runtime_engine.provider import RuntimeEngineProvider

logger = logging.getLogger(__name__)


class PandasEngineProvider(RuntimeEngineProvider):
    """Pandas-based data processing engine."""

    def __init__(self):
        self._config: dict[str, Any] = {}

    def initialize(self, config: dict[str, Any]) -> None:
        """Initialize the Pandas engine with configuration."""
        self._config = config or {}
        logger.info("PandasEngineProvider initialized")

    def health_check(self) -> bool:
        """Check that pandas is available and functional."""
        try:
            pd.DataFrame({"check": [1]})
            return True
        except Exception:
            return False

    def shutdown(self) -> None:
        """Shutdown the Pandas engine (no-op for pandas)."""
        logger.info("PandasEngineProvider shut down")

    def execute_query(self, query: str, params: dict[str, Any] | None = None) -> Any:
        """Execute a SQL query using pandas read_sql (requires a connection string in config)."""
        connection_string = self._config.get("connection_string")
        if connection_string:
            return pd.read_sql(query, connection_string, params=params)
        # Fallback: execute against in-memory DataFrames via pandasql-style eval
        raise ValueError(
            "PandasEngineProvider.execute_query requires 'connection_string' in config "
            "for SQL execution."
        )

    def transform_data(self, input_data: Any, transformation_config: dict) -> Any:
        """Apply DataFrame transformations based on configuration.

        Supported operations: filter, select, rename, sort, groupby, drop_duplicates.
        """
        df = input_data if isinstance(input_data, pd.DataFrame) else pd.DataFrame(input_data)

        operation = transformation_config.get("operation")

        if operation == "filter":
            expr = transformation_config["expression"]
            return df.query(expr)
        elif operation == "select":
            columns = transformation_config["columns"]
            return df[columns]
        elif operation == "rename":
            mapping = transformation_config["mapping"]
            return df.rename(columns=mapping)
        elif operation == "sort":
            by = transformation_config["by"]
            ascending = transformation_config.get("ascending", True)
            return df.sort_values(by=by, ascending=ascending)
        elif operation == "groupby":
            by = transformation_config["by"]
            agg = transformation_config["agg"]
            return df.groupby(by).agg(agg).reset_index()
        elif operation == "drop_duplicates":
            subset = transformation_config.get("subset")
            return df.drop_duplicates(subset=subset)
        else:
            raise ValueError(f"Unsupported transformation operation: {operation}")

    def read_data(self, source_config: dict) -> Any:
        """Read data from various sources using pandas.

        Supported formats: csv, json, parquet, excel.
        """
        fmt = source_config.get("format", "csv")
        path = source_config["path"]

        if fmt == "csv":
            return pd.read_csv(path, **source_config.get("options", {}))
        elif fmt == "json":
            return pd.read_json(path, **source_config.get("options", {}))
        elif fmt == "parquet":
            return pd.read_parquet(path, **source_config.get("options", {}))
        elif fmt == "excel":
            return pd.read_excel(path, **source_config.get("options", {}))
        else:
            raise ValueError(f"Unsupported read format: {fmt}")

    def write_data(self, data: Any, destination_config: dict) -> None:
        """Write data to various destinations using pandas.

        Supported formats: csv, json, parquet.
        """
        df = data if isinstance(data, pd.DataFrame) else pd.DataFrame(data)
        fmt = destination_config.get("format", "csv")
        path = destination_config["path"]

        if fmt == "csv":
            df.to_csv(path, index=False, **destination_config.get("options", {}))
        elif fmt == "json":
            df.to_json(path, **destination_config.get("options", {}))
        elif fmt == "parquet":
            df.to_parquet(path, index=False, **destination_config.get("options", {}))
        else:
            raise ValueError(f"Unsupported write format: {fmt}")
