# engines/spark_engine.py
"""PySpark engine provider with Polars integration via Arrow interchange."""
import logging
from typing import Any

import polars as pl

from core.runtime_engine.provider import RuntimeEngineProvider

logger = logging.getLogger(__name__)


class SparkEngineProvider(RuntimeEngineProvider):
    """PySpark engine with Polars integration via Arrow interchange."""

    def __init__(self):
        self._config: dict[str, Any] = {}
        self._spark = None  # SparkSession, lazily created

    def _get_spark(self):
        """Return the active SparkSession, creating one if needed."""
        if self._spark is None:
            raise RuntimeError(
                "SparkEngineProvider is not initialized. Call initialize() first."
            )
        return self._spark

    def initialize(self, config: dict[str, Any]) -> None:
        """Initialize PySpark with a SparkSession."""
        self._config = config or {}
        try:
            from pyspark.sql import SparkSession

            app_name = self._config.get("app_name", "DataAgentX")
            master = self._config.get("master", "local[*]")

            builder = SparkSession.builder.appName(app_name).master(master)

            # Enable Arrow-based columnar data transfers
            builder = builder.config(
                "spark.sql.execution.arrow.pyspark.enabled", "true"
            )

            # Apply any extra Spark config
            for key, value in self._config.get("spark_config", {}).items():
                builder = builder.config(key, value)

            self._spark = builder.getOrCreate()
            logger.info("SparkEngineProvider initialized (master=%s)", master)
        except ImportError:
            logger.warning(
                "PySpark is not installed. SparkEngineProvider will not be functional."
            )
            self._spark = None

    def health_check(self) -> bool:
        """Check that SparkSession is alive."""
        try:
            if self._spark is None:
                return False
            # Simple operation to verify the session is active
            self._spark.sql("SELECT 1")
            return True
        except Exception:
            return False

    def shutdown(self) -> None:
        """Stop the SparkSession."""
        if self._spark is not None:
            self._spark.stop()
            self._spark = None
        logger.info("SparkEngineProvider shut down")

    def execute_query(self, query: str, params: dict[str, Any] | None = None) -> Any:
        """Execute a SQL query using Spark SQL."""
        spark = self._get_spark()
        result = spark.sql(query)
        return result

    def transform_data(self, input_data: Any, transformation_config: dict) -> Any:
        """Apply Spark DataFrame transformations based on configuration.

        Supports Polars DataFrames as input (auto-converted via Arrow).
        Supported operations: filter, select, sql.
        """
        spark = self._get_spark()
        from pyspark.sql import DataFrame as SparkDataFrame

        # Auto-convert Polars input to Spark
        if isinstance(input_data, pl.DataFrame):
            df = self.polars_to_spark(input_data)
        elif isinstance(input_data, SparkDataFrame):
            df = input_data
        else:
            # Assume dict/list — convert via Polars then to Spark
            pl_df = pl.DataFrame(input_data)
            df = self.polars_to_spark(pl_df)

        operation = transformation_config.get("operation")

        if operation == "filter":
            condition = transformation_config["condition"]
            return df.filter(condition)
        elif operation == "select":
            columns = transformation_config["columns"]
            return df.select(*columns)
        elif operation == "sql":
            table_name = transformation_config.get("table_name", "input_data")
            df.createOrReplaceTempView(table_name)
            query = transformation_config["query"]
            return spark.sql(query)
        else:
            raise ValueError(f"Unsupported transformation operation: {operation}")

    def read_data(self, source_config: dict) -> Any:
        """Read data from various sources using Spark.

        Supported formats: csv, json, parquet.
        """
        spark = self._get_spark()
        fmt = source_config.get("format", "csv")
        path = source_config["path"]
        options = source_config.get("options", {})

        reader = spark.read.format(fmt)
        for key, value in options.items():
            reader = reader.option(key, value)

        if fmt == "csv":
            reader = reader.option("header", options.get("header", "true"))

        return reader.load(path)

    def write_data(self, data: Any, destination_config: dict) -> None:
        """Write data to various destinations using Spark.

        Supports Polars DataFrames as input (auto-converted via Arrow).
        Supported formats: csv, json, parquet.
        """
        from pyspark.sql import DataFrame as SparkDataFrame

        if isinstance(data, pl.DataFrame):
            df = self.polars_to_spark(data)
        elif isinstance(data, SparkDataFrame):
            df = data
        else:
            pl_df = pl.DataFrame(data)
            df = self.polars_to_spark(pl_df)

        fmt = destination_config.get("format", "parquet")
        path = destination_config["path"]
        mode = destination_config.get("mode", "overwrite")
        options = destination_config.get("options", {})

        writer = df.write.format(fmt).mode(mode)
        for key, value in options.items():
            writer = writer.option(key, value)

        writer.save(path)

    def polars_to_spark(self, pl_df: pl.DataFrame):
        """Convert a Polars DataFrame to a Spark DataFrame via Arrow interchange.

        Args:
            pl_df: A Polars DataFrame.

        Returns:
            A PySpark DataFrame.
        """
        spark = self._get_spark()
        arrow_table = pl_df.to_arrow()
        # Use pandas as intermediate for broad Spark version compatibility
        return spark.createDataFrame(arrow_table.to_pandas())

    def spark_to_polars(self, spark_df) -> pl.DataFrame:
        """Convert a Spark DataFrame to a Polars DataFrame via Arrow interchange.

        Args:
            spark_df: A PySpark DataFrame.

        Returns:
            A Polars DataFrame.
        """
        # Convert Spark → Pandas → Polars (Arrow-backed under the hood)
        pandas_df = spark_df.toPandas()
        return pl.from_pandas(pandas_df)
