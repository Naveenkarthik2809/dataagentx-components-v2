# engines/polars_engine.py
"""Polars-based high-performance columnar engine provider."""
import logging
from typing import Any

import polars as pl

from core.runtime_engine.provider import RuntimeEngineProvider

logger = logging.getLogger(__name__)


class PolarsEngineProvider(RuntimeEngineProvider):
    """Polars-based high-performance columnar data processing engine."""

    def __init__(self):
        self._config: dict[str, Any] = {}

    def initialize(self, config: dict[str, Any]) -> None:
        """Initialize the Polars engine with configuration."""
        self._config = config or {}
        logger.info("PolarsEngineProvider initialized")

    def health_check(self) -> bool:
        """Check that polars is available and functional."""
        try:
            pl.DataFrame({"check": [1]})
            return True
        except Exception:
            return False

    def shutdown(self) -> None:
        """Shutdown the Polars engine (no-op for polars)."""
        logger.info("PolarsEngineProvider shut down")

    def execute_query(self, query: str, params: dict[str, Any] | None = None) -> Any:
        """Execute a SQL query using Polars SQLContext."""
        ctx = pl.SQLContext()
        # Register any tables from config
        tables = self._config.get("tables", {})
        for name, df in tables.items():
            ctx.register(name, df)
        result = ctx.execute(query)
        return result.collect()

    def transform_data(self, input_data: Any, transformation_config: dict) -> Any:
        """Apply LazyFrame-based transformations on input data.

        Supported operations: filter, select, rename, sort, groupby, drop_duplicates.
        """
        if isinstance(input_data, pl.LazyFrame):
            lf = input_data
        elif isinstance(input_data, pl.DataFrame):
            lf = input_data.lazy()
        else:
            lf = pl.DataFrame(input_data).lazy()

        operation = transformation_config.get("operation")

        if operation == "filter":
            expr = transformation_config["expression"]
            lf = lf.filter(pl.Expr.deserialize(expr.encode()) if isinstance(expr, str) and expr.startswith("col") else eval(expr))
        elif operation == "select":
            columns = transformation_config["columns"]
            lf = lf.select(columns)
        elif operation == "rename":
            mapping = transformation_config["mapping"]
            lf = lf.rename(mapping)
        elif operation == "sort":
            by = transformation_config["by"]
            descending = transformation_config.get("descending", False)
            lf = lf.sort(by, descending=descending)
        elif operation == "groupby":
            by = transformation_config["by"]
            agg_exprs = transformation_config["agg"]
            lf = lf.group_by(by).agg(agg_exprs)
        elif operation == "unique":
            subset = transformation_config.get("subset")
            lf = lf.unique(subset=subset)
        else:
            raise ValueError(f"Unsupported transformation operation: {operation}")

        return lf.collect()

    def read_data(self, source_config: dict) -> Any:
        """Read data from various sources using polars.

        Supported formats: csv, json, parquet. Uses scan_ (lazy) where possible.
        """
        fmt = source_config.get("format", "csv")
        path = source_config["path"]

        if fmt == "csv":
            return pl.read_csv(path, **source_config.get("options", {}))
        elif fmt == "json":
            return pl.read_json(path, **source_config.get("options", {}))
        elif fmt == "parquet":
            return pl.read_parquet(path, **source_config.get("options", {}))
        else:
            raise ValueError(f"Unsupported read format: {fmt}")

    def write_data(self, data: Any, destination_config: dict) -> None:
        """Write data to various destinations using polars.

        Supported formats: csv, json, parquet.
        """
        df = data if isinstance(data, pl.DataFrame) else pl.DataFrame(data)
        fmt = destination_config.get("format", "csv")
        path = destination_config["path"]

        if fmt == "csv":
            df.write_csv(path)
        elif fmt == "json":
            df.write_json(path)
        elif fmt == "parquet":
            df.write_parquet(path)
        else:
            raise ValueError(f"Unsupported write format: {fmt}")
