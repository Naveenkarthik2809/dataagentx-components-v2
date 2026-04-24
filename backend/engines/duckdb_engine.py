# engines/duckdb_engine.py
"""DuckDB-based in-process SQL analytics engine provider."""
import logging
from typing import Any

import duckdb

from core.runtime_engine.provider import RuntimeEngineProvider

logger = logging.getLogger(__name__)


class DuckDBEngineProvider(RuntimeEngineProvider):
    """DuckDB-based in-process SQL analytics engine."""

    def __init__(self):
        self._config: dict[str, Any] = {}
        self._connection: duckdb.DuckDBPyConnection | None = None

    def initialize(self, config: dict[str, Any]) -> None:
        """Initialize DuckDB with an in-memory or file-based database."""
        self._config = config or {}
        db_path = self._config.get("database", ":memory:")
        self._connection = duckdb.connect(database=db_path)
        logger.info("DuckDBEngineProvider initialized (db=%s)", db_path)

    def health_check(self) -> bool:
        """Check that DuckDB connection is alive."""
        try:
            if self._connection is None:
                return False
            self._connection.execute("SELECT 1")
            return True
        except Exception:
            return False

    def shutdown(self) -> None:
        """Close the DuckDB connection."""
        if self._connection is not None:
            self._connection.close()
            self._connection = None
        logger.info("DuckDBEngineProvider shut down")

    def _get_connection(self) -> duckdb.DuckDBPyConnection:
        """Return the active DuckDB connection, raising if not initialized."""
        if self._connection is None:
            raise RuntimeError("DuckDBEngineProvider is not initialized. Call initialize() first.")
        return self._connection

    def execute_query(self, query: str, params: dict[str, Any] | None = None) -> Any:
        """Execute a SQL query using DuckDB and return results as a list of tuples."""
        conn = self._get_connection()
        if params:
            result = conn.execute(query, list(params.values()))
        else:
            result = conn.execute(query)
        return result.fetchdf()

    def transform_data(self, input_data: Any, transformation_config: dict) -> Any:
        """Apply SQL-based transformations on input data via DuckDB.

        Registers input_data as a temporary table and executes the SQL query
        from transformation_config["query"].
        """
        conn = self._get_connection()
        import pandas as pd

        if not isinstance(input_data, pd.DataFrame):
            input_data = pd.DataFrame(input_data)

        table_name = transformation_config.get("table_name", "input_data")
        conn.register(table_name, input_data)

        query = transformation_config["query"]
        result = conn.execute(query).fetchdf()

        conn.unregister(table_name)
        return result

    def read_data(self, source_config: dict) -> Any:
        """Read data from files using DuckDB's built-in readers.

        Supported formats: csv, parquet, json.
        """
        conn = self._get_connection()
        fmt = source_config.get("format", "csv")
        path = source_config["path"]

        if fmt == "csv":
            return conn.execute(f"SELECT * FROM read_csv_auto('{path}')").fetchdf()
        elif fmt == "parquet":
            return conn.execute(f"SELECT * FROM read_parquet('{path}')").fetchdf()
        elif fmt == "json":
            return conn.execute(f"SELECT * FROM read_json_auto('{path}')").fetchdf()
        else:
            raise ValueError(f"Unsupported read format: {fmt}")

    def write_data(self, data: Any, destination_config: dict) -> None:
        """Write data to files using DuckDB's COPY statement.

        Supported formats: csv, parquet.
        """
        conn = self._get_connection()
        import pandas as pd

        if not isinstance(data, pd.DataFrame):
            data = pd.DataFrame(data)

        conn.register("_write_data", data)
        fmt = destination_config.get("format", "csv")
        path = destination_config["path"]

        if fmt == "csv":
            conn.execute(f"COPY _write_data TO '{path}' (FORMAT CSV, HEADER)")
        elif fmt == "parquet":
            conn.execute(f"COPY _write_data TO '{path}' (FORMAT PARQUET)")
        else:
            conn.unregister("_write_data")
            raise ValueError(f"Unsupported write format: {fmt}")

        conn.unregister("_write_data")
