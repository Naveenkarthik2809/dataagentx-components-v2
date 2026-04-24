# engines/tests/test_spark_engine.py
"""Property test for Spark-Polars Arrow interchange round-trip.

**Validates: Requirements 17.4**
"""
import pytest
import polars as pl
from hypothesis import given, settings, HealthCheck
from hypothesis import strategies as st
from unittest.mock import MagicMock, patch


# Strategy: generate simple Polars DataFrames with int/float/string columns
@st.composite
def polars_dataframes(draw):
    """Generate random Polars DataFrames with various column types."""
    n_rows = draw(st.integers(min_value=1, max_value=20))
    n_cols = draw(st.integers(min_value=1, max_value=5))

    data = {}
    for col_idx in range(n_cols):
        col_name = f"col_{col_idx}"
        col_type = draw(st.sampled_from(["int", "float", "str"]))

        if col_type == "int":
            values = draw(
                st.lists(
                    st.integers(min_value=-1_000_000, max_value=1_000_000),
                    min_size=n_rows,
                    max_size=n_rows,
                )
            )
        elif col_type == "float":
            values = draw(
                st.lists(
                    st.floats(
                        min_value=-1e6,
                        max_value=1e6,
                        allow_nan=False,
                        allow_infinity=False,
                    ),
                    min_size=n_rows,
                    max_size=n_rows,
                )
            )
        else:
            values = draw(
                st.lists(
                    st.text(
                        alphabet=st.characters(
                            whitelist_categories=("L", "N", "P", "Z"),
                            blacklist_characters="\x00",
                        ),
                        min_size=0,
                        max_size=20,
                    ),
                    min_size=n_rows,
                    max_size=n_rows,
                )
            )

        data[col_name] = values

    return pl.DataFrame(data)


class TestSparkPolarsArrowInterchange:
    """Property 11: Spark-Polars Arrow Interchange Round-Trip.

    For any valid Polars DataFrame, converting it to a Spark DataFrame via
    Arrow interchange (polars_to_spark) and then converting back to Polars
    (spark_to_polars) SHALL produce a DataFrame with equivalent data
    (same column names, data types, and values).

    **Validates: Requirements 17.4**
    """

    @given(df=polars_dataframes())
    @settings(max_examples=100, suppress_health_check=[HealthCheck.too_slow])
    def test_round_trip_preserves_data(self, df: pl.DataFrame):
        """Test that polars_to_spark -> spark_to_polars produces equivalent data.

        Since PySpark may not be available in the test environment, we test the
        conversion logic by mocking the Spark session and verifying the Arrow
        interchange path preserves data through pandas as the intermediate format.
        """
        # The SparkEngineProvider converts:
        #   polars_to_spark: pl_df.to_arrow() -> arrow_table.to_pandas() -> spark.createDataFrame(pandas_df)
        #   spark_to_polars: spark_df.toPandas() -> pl.from_pandas(pandas_df)
        #
        # We can verify the round-trip by simulating the intermediate pandas path:
        #   Polars -> Arrow -> Pandas -> (mock Spark stores pandas) -> Pandas -> Polars

        # Step 1: Polars -> Arrow -> Pandas (what polars_to_spark does internally)
        arrow_table = df.to_arrow()
        pandas_df = arrow_table.to_pandas()

        # Step 2: Pandas -> Polars (what spark_to_polars does internally)
        result_df = pl.from_pandas(pandas_df)

        # Verify column names match
        assert result_df.columns == df.columns, (
            f"Column names differ: {result_df.columns} != {df.columns}"
        )

        # Verify row count matches
        assert result_df.shape[0] == df.shape[0], (
            f"Row count differs: {result_df.shape[0]} != {df.shape[0]}"
        )

        # Verify data values match for each column
        for col in df.columns:
            original = df[col].to_list()
            roundtripped = result_df[col].to_list()
            assert original == roundtripped, (
                f"Column '{col}' values differ after round-trip"
            )

    @given(df=polars_dataframes())
    @settings(max_examples=100, suppress_health_check=[HealthCheck.too_slow])
    def test_round_trip_with_mocked_spark(self, df: pl.DataFrame):
        """Test the full SparkEngineProvider round-trip with mocked SparkSession.

        **Validates: Requirements 17.4**
        """
        from engines.spark_engine import SparkEngineProvider

        provider = SparkEngineProvider()

        # Mock SparkSession
        mock_spark = MagicMock()

        # polars_to_spark calls: spark.createDataFrame(arrow_table.to_pandas())
        # We capture the pandas df passed to createDataFrame and store it
        captured_pandas = {}

        def mock_create_dataframe(pandas_input):
            captured_pandas["df"] = pandas_input
            mock_spark_df = MagicMock()
            # spark_to_polars calls: spark_df.toPandas()
            mock_spark_df.toPandas.return_value = pandas_input
            return mock_spark_df

        mock_spark.createDataFrame.side_effect = mock_create_dataframe
        provider._spark = mock_spark

        # Execute round-trip
        spark_df = provider.polars_to_spark(df)
        result_df = provider.spark_to_polars(spark_df)

        # Verify column names match
        assert result_df.columns == df.columns

        # Verify row count matches
        assert result_df.shape[0] == df.shape[0]

        # Verify data values match
        for col in df.columns:
            original = df[col].to_list()
            roundtripped = result_df[col].to_list()
            assert original == roundtripped, (
                f"Column '{col}' values differ after round-trip"
            )
