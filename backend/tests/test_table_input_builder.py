"""Unit tests for TableInputSQLBuilder.build_table_input_sql method."""

import pytest

from app.services.pipelines.node_executors.table_input_builder import (
    RuntimeDefaults,
    TableInputSQLBuilder,
)


@pytest.fixture()
def builder() -> TableInputSQLBuilder:
    """Create a builder with known runtime defaults."""
    defaults = RuntimeDefaults(database="DEFAULT_DB", schema="PUBLIC")
    return TableInputSQLBuilder(defaults)


class TestBuildTableInputSql:
    """Tests for build_table_input_sql method."""

    def test_basic_select_star(self, builder: TableInputSQLBuilder) -> None:
        """Empty columns produces SELECT * with fully qualified table ref."""
        config = {"table": "ORDERS", "database": "MY_DB", "schema": "RAW", "columns": ""}
        result = builder.build_table_input_sql(config)
        assert result == "SELECT *\nFROM MY_DB.RAW.ORDERS"

    def test_specific_columns(self, builder: TableInputSQLBuilder) -> None:
        """Comma-separated columns appear in SELECT clause."""
        config = {
            "table": "CUSTOMERS",
            "database": "ANALYTICS",
            "schema": "DIM",
            "columns": "id, name, email",
        }
        result = builder.build_table_input_sql(config)
        assert result == "SELECT id, name, email\nFROM ANALYTICS.DIM.CUSTOMERS"

    def test_falls_back_to_default_database(self, builder: TableInputSQLBuilder) -> None:
        """Empty database in config resolves to runtime default."""
        config = {"table": "EVENTS", "database": "", "schema": "STAGING", "columns": ""}
        result = builder.build_table_input_sql(config)
        assert result == "SELECT *\nFROM DEFAULT_DB.STAGING.EVENTS"

    def test_falls_back_to_default_schema(self, builder: TableInputSQLBuilder) -> None:
        """Empty schema in config resolves to runtime default."""
        config = {"table": "EVENTS", "database": "MY_DB", "schema": "", "columns": ""}
        result = builder.build_table_input_sql(config)
        assert result == "SELECT *\nFROM MY_DB.PUBLIC.EVENTS"

    def test_falls_back_to_both_defaults(self, builder: TableInputSQLBuilder) -> None:
        """Empty database and schema both resolve to runtime defaults."""
        config = {"table": "USERS", "database": "", "schema": "", "columns": "id"}
        result = builder.build_table_input_sql(config)
        assert result == "SELECT id\nFROM DEFAULT_DB.PUBLIC.USERS"

    def test_whitespace_only_database_uses_default(self, builder: TableInputSQLBuilder) -> None:
        """Whitespace-only database falls back to runtime default."""
        config = {"table": "LOGS", "database": "   ", "schema": "RAW", "columns": ""}
        result = builder.build_table_input_sql(config)
        assert result == "SELECT *\nFROM DEFAULT_DB.RAW.LOGS"

    def test_raises_value_error_for_empty_table(self, builder: TableInputSQLBuilder) -> None:
        """Empty table name raises ValueError."""
        config = {"table": "", "database": "DB", "schema": "SCH", "columns": ""}
        with pytest.raises(ValueError, match="Table name is required"):
            builder.build_table_input_sql(config)

    def test_raises_value_error_for_whitespace_table(self, builder: TableInputSQLBuilder) -> None:
        """Whitespace-only table name raises ValueError."""
        config = {"table": "   ", "database": "DB", "schema": "SCH", "columns": ""}
        with pytest.raises(ValueError, match="Table name is required"):
            builder.build_table_input_sql(config)

    def test_raises_value_error_for_missing_table_key(self, builder: TableInputSQLBuilder) -> None:
        """Missing table key in config raises ValueError."""
        config = {"database": "DB", "schema": "SCH", "columns": ""}
        with pytest.raises(ValueError, match="Table name is required"):
            builder.build_table_input_sql(config)

    def test_columns_with_extra_whitespace(self, builder: TableInputSQLBuilder) -> None:
        """Columns with extra whitespace are trimmed properly."""
        config = {
            "table": "PRODUCTS",
            "database": "SHOP",
            "schema": "PUBLIC",
            "columns": "  id ,  name  , price  ",
        }
        result = builder.build_table_input_sql(config)
        assert result == "SELECT id, name, price\nFROM SHOP.PUBLIC.PRODUCTS"

    def test_missing_columns_key_defaults_to_star(self, builder: TableInputSQLBuilder) -> None:
        """Missing columns key in config defaults to SELECT *."""
        config = {"table": "DATA", "database": "DB", "schema": "SCH"}
        result = builder.build_table_input_sql(config)
        assert result == "SELECT *\nFROM DB.SCH.DATA"
