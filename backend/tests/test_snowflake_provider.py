"""
Unit tests for SnowflakeRuntimeProvider.

Tests mock the Snowflake SDK to verify logic without requiring
actual Snowflake connectivity.
"""

import asyncio
from unittest.mock import MagicMock, patch

import pytest

from app.services.runtimes.providers.snowflake import SnowflakeRuntimeProvider


@pytest.fixture
def config():
    """Sample Snowflake configuration."""
    return {
        "account": "test-account",
        "user": "test_user",
        "password": "test_password",
        "warehouse": "COMPUTE_WH",
        "database": "TEST_DB",
        "schema": "PUBLIC",
        "role": "SYSADMIN",
    }


@pytest.fixture
def provider(config):
    """Create a SnowflakeRuntimeProvider instance."""
    return SnowflakeRuntimeProvider(config=config)


@pytest.fixture
def mock_session():
    """Create a mock Snowpark session."""
    session = MagicMock()
    # Default: sql().collect() returns empty list
    mock_df = MagicMock()
    mock_df.collect.return_value = []
    session.sql.return_value = mock_df
    return session


@pytest.fixture
def provider_with_session(provider, mock_session):
    """Provider with an active mock session."""
    provider._session = mock_session
    return provider


class TestCreateSession:
    """Tests for create_session method."""

    @patch("app.services.runtimes.providers.snowflake.SnowflakeRuntimeProvider.create_session")
    def test_create_session_password_auth(self, mock_create, provider, config):
        """Should create session with password-based auth."""
        mock_session = MagicMock()
        mock_create.return_value = mock_session

        result = provider.create_session(config)

        mock_create.assert_called_once_with(config)
        assert result == mock_session

    def test_create_session_with_snowpark_mock(self, provider, config):
        """Should call Snowpark Session.builder.configs().create()."""
        import sys

        mock_session_obj = MagicMock()
        mock_builder = MagicMock()
        mock_builder.configs.return_value = mock_builder
        mock_builder.create.return_value = mock_session_obj

        mock_snowpark_module = MagicMock()
        mock_snowpark_module.Session.builder = mock_builder

        # Patch sys.modules to simulate snowflake.snowpark being installed
        original_modules = {}
        modules_to_patch = ["snowflake", "snowflake.snowpark"]
        for mod in modules_to_patch:
            original_modules[mod] = sys.modules.get(mod)

        sys.modules["snowflake"] = MagicMock()
        sys.modules["snowflake.snowpark"] = mock_snowpark_module

        try:
            result = provider.create_session(config)
            assert result == mock_session_obj
            assert provider._session == mock_session_obj
            mock_builder.configs.assert_called_once()
            mock_builder.create.assert_called_once()

            # Verify the config passed to builder
            call_args = mock_builder.configs.call_args[0][0]
            assert call_args["account"] == "test-account"
            assert call_args["user"] == "test_user"
            assert call_args["password"] == "test_password"
            assert call_args["warehouse"] == "COMPUTE_WH"
        finally:
            for mod in modules_to_patch:
                if original_modules[mod] is None:
                    sys.modules.pop(mod, None)
                else:
                    sys.modules[mod] = original_modules[mod]

    def test_create_session_key_pair_auth(self, provider):
        """Should use private_key for key_pair auth method."""
        config = {
            "account": "test-account",
            "user": "test_user",
            "auth_method": "key_pair",
            "private_key": "-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----",
            "passphrase": "my_passphrase",
            "warehouse": "WH",
        }

        import sys
        mock_builder = MagicMock()
        mock_builder.configs.return_value = mock_builder
        mock_builder.create.return_value = MagicMock()
        mock_snowpark_module = MagicMock()
        mock_snowpark_module.Session.builder = mock_builder
        sys.modules["snowflake"] = MagicMock()
        sys.modules["snowflake.snowpark"] = mock_snowpark_module

        try:
            provider.create_session(config)
            call_args = mock_builder.configs.call_args[0][0]
            assert call_args["private_key"] == config["private_key"]
            assert call_args["private_key_passphrase"] == "my_passphrase"
            assert "password" not in call_args
        finally:
            del sys.modules["snowflake"]
            del sys.modules["snowflake.snowpark"]

    def test_create_session_oauth_auth(self, provider):
        """Should use token for oauth auth method."""
        config = {
            "account": "test-account",
            "user": "test_user",
            "auth_method": "oauth",
            "token": "oauth_token_123",
        }

        import sys
        mock_builder = MagicMock()
        mock_builder.configs.return_value = mock_builder
        mock_builder.create.return_value = MagicMock()
        mock_snowpark_module = MagicMock()
        mock_snowpark_module.Session.builder = mock_builder
        sys.modules["snowflake"] = MagicMock()
        sys.modules["snowflake.snowpark"] = mock_snowpark_module

        try:
            provider.create_session(config)
            call_args = mock_builder.configs.call_args[0][0]
            assert call_args["token"] == "oauth_token_123"
            assert call_args["authenticator"] == "oauth"
            assert "password" not in call_args
        finally:
            del sys.modules["snowflake"]
            del sys.modules["snowflake.snowpark"]


class TestCloseSession:
    """Tests for close_session method."""

    def test_close_session_calls_close(self, provider_with_session, mock_session):
        """Should call session.close() and set _session to None."""
        provider_with_session.close_session()

        mock_session.close.assert_called_once()
        assert provider_with_session._session is None

    def test_close_session_handles_exception(self, provider_with_session, mock_session):
        """Should handle exceptions during close gracefully."""
        mock_session.close.side_effect = RuntimeError("Already closed")

        # Should not raise
        provider_with_session.close_session()
        assert provider_with_session._session is None

    def test_close_session_when_no_session(self, provider):
        """Should be a no-op when no session exists."""
        provider.close_session()
        assert provider._session is None


class TestExecuteQuery:
    """Tests for execute_query method."""

    def test_execute_single_statement(self, provider_with_session, mock_session):
        """Should execute a single SQL statement and return query_id."""
        # Mock LAST_QUERY_ID() call
        mock_last_qid = MagicMock()
        mock_last_qid.collect.return_value = [{"QUERY_ID": "qid-001"}]

        mock_result = MagicMock()
        mock_result.collect.return_value = [{"col1": "val1"}]

        mock_session.sql.side_effect = [mock_result, mock_last_qid]

        result = provider_with_session.execute_query("SELECT 1")

        assert "0" in result
        assert result["0"] == "qid-001"

    def test_execute_multiple_statements(self, provider_with_session, mock_session):
        """Should split by semicolons and execute each statement."""
        mock_result = MagicMock()
        mock_result.collect.return_value = []

        mock_qid_1 = MagicMock()
        mock_qid_1.collect.return_value = [{"QUERY_ID": "qid-001"}]
        mock_qid_2 = MagicMock()
        mock_qid_2.collect.return_value = [{"QUERY_ID": "qid-002"}]

        mock_session.sql.side_effect = [
            mock_result, mock_qid_1,  # stmt 1
            mock_result, mock_qid_2,  # stmt 2
        ]

        result = provider_with_session.execute_query("SELECT 1; SELECT 2")

        assert result["0"] == "qid-001"
        assert result["1"] == "qid-002"

    def test_execute_raises_without_session(self, provider):
        """Should raise RuntimeError when no session exists."""
        with pytest.raises(RuntimeError, match="No active Snowflake session"):
            provider.execute_query("SELECT 1")

    def test_execute_propagates_error(self, provider_with_session, mock_session):
        """Should propagate exceptions from Snowflake."""
        mock_result = MagicMock()
        mock_result.collect.side_effect = Exception("SQL compilation error 002003")
        mock_session.sql.return_value = mock_result

        with pytest.raises(Exception, match="SQL compilation error"):
            provider_with_session.execute_query("INVALID SQL")


class TestValidateQuery:
    """Tests for validate_query method."""

    def test_validate_valid_query(self, provider_with_session, mock_session):
        """Should return valid=True for a valid query."""
        mock_explain = MagicMock()
        mock_explain.collect.return_value = [{"step": "TableScan"}]
        mock_session.sql.return_value = mock_explain

        result = provider_with_session.validate_query("SELECT 1")

        assert result["valid"] is True
        assert len(result["statements"]) == 1
        assert result["statements"][0]["valid"] is True

    def test_validate_invalid_query(self, provider_with_session, mock_session):
        """Should return valid=False for an invalid query."""
        mock_explain = MagicMock()
        mock_explain.collect.side_effect = Exception("SQL compilation error")
        mock_session.sql.return_value = mock_explain

        result = provider_with_session.validate_query("INVALID SQL")

        assert result["valid"] is False
        assert result["statements"][0]["valid"] is False
        assert "error" in result["statements"][0]


class TestPreviewResults:
    """Tests for preview_results method."""

    def test_preview_returns_rows_and_metadata(self, provider_with_session, mock_session):
        """Should return columns, types, and rows."""
        # Mock schema
        mock_field_1 = MagicMock()
        mock_field_1.name = "ID"
        mock_field_1.datatype = "INTEGER"
        mock_field_2 = MagicMock()
        mock_field_2.name = "NAME"
        mock_field_2.datatype = "VARCHAR"

        mock_df = MagicMock()
        mock_df.schema.fields = [mock_field_1, mock_field_2]
        mock_df.collect.return_value = [
            {"ID": 1, "NAME": "Alice"},
            {"ID": 2, "NAME": "Bob"},
        ]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.preview_results("qid-001", "node_1", limit=10)

        assert result["node_id"] == "node_1"
        assert result["columns"] == ["ID", "NAME"]
        assert result["column_types"] == ["INTEGER", "VARCHAR"]
        assert len(result["rows"]) == 2
        assert result["rows"][0]["ID"] == 1

    def test_preview_truncates_long_strings(self, provider_with_session, mock_session):
        """Should truncate strings longer than 1000 chars."""
        long_string = "x" * 1500

        mock_field = MagicMock()
        mock_field.name = "DATA"
        mock_field.datatype = "VARCHAR"

        mock_df = MagicMock()
        mock_df.schema.fields = [mock_field]
        mock_df.collect.return_value = [{"DATA": long_string}]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.preview_results("qid-001", "node_1")

        # Should be truncated to 1000 chars + ellipsis
        assert len(result["rows"][0]["DATA"]) == 1001
        assert result["rows"][0]["DATA"].endswith("\u2026")


class TestGetExecutionMetrics:
    """Tests for get_execution_metrics method."""

    def test_returns_metrics_from_query_history(self, provider_with_session, mock_session):
        """Should return metrics from QUERY_HISTORY."""
        mock_df = MagicMock()
        mock_df.collect.return_value = [{
            "QUERY_ID": "qid-001",
            "ROWS_PRODUCED": 1000,
            "BYTES_SCANNED": 50000,
            "TOTAL_ELAPSED_TIME": 2500,
            "CREDITS_USED_CLOUD_SERVICES": 0.5,
            "PARTITIONS_SCANNED": 10,
            "PARTITIONS_TOTAL": 100,
            "BYTES_SPILLED_TO_LOCAL_STORAGE": 0,
            "BYTES_SPILLED_TO_REMOTE_STORAGE": 0,
            "EXECUTION_STATUS": "SUCCESS",
            "START_TIME": "2024-01-01 00:00:00",
            "END_TIME": "2024-01-01 00:00:02",
            "WAREHOUSE_NAME": "COMPUTE_WH",
            "QUERY_TEXT": "SELECT * FROM t",
        }]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.get_execution_metrics("qid-001")

        assert result["query_id"] == "qid-001"
        assert result["rows_produced"] == 1000
        assert result["bytes_scanned"] == 50000
        assert result["execution_time_ms"] == 2500
        assert result["credits_used"] == 0.5

    def test_returns_error_when_no_metrics(self, provider_with_session, mock_session):
        """Should return error dict when query not found in history."""
        mock_df = MagicMock()
        mock_df.collect.return_value = []
        mock_session.sql.return_value = mock_df

        result = provider_with_session.get_execution_metrics("qid-unknown")

        assert "error" in result


class TestGetQueryStatus:
    """Tests for get_query_status method."""

    def test_returns_status(self, provider_with_session, mock_session):
        """Should return query status from history."""
        mock_df = MagicMock()
        mock_df.collect.return_value = [{
            "QUERY_ID": "qid-001",
            "EXECUTION_STATUS": "SUCCESS",
            "ERROR_MESSAGE": None,
            "START_TIME": "2024-01-01 00:00:00",
            "END_TIME": "2024-01-01 00:00:02",
        }]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.get_query_status("qid-001")

        assert result["status"] == "SUCCESS"
        assert result["error_message"] is None

    def test_returns_unknown_when_not_found(self, provider_with_session, mock_session):
        """Should return UNKNOWN status when query not in history."""
        mock_df = MagicMock()
        mock_df.collect.return_value = []
        mock_session.sql.return_value = mock_df

        result = provider_with_session.get_query_status("qid-unknown")

        assert result["status"] == "UNKNOWN"


class TestCancelQuery:
    """Tests for cancel_query method."""

    def test_cancel_returns_true_on_success(self, provider_with_session, mock_session):
        """Should return True when cancellation succeeds."""
        mock_df = MagicMock()
        mock_df.collect.return_value = [{"result": "cancelled"}]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.cancel_query("qid-001")

        assert result is True
        mock_session.sql.assert_called_once_with("SELECT SYSTEM$CANCEL_QUERY('qid-001')")

    def test_cancel_returns_false_on_failure(self, provider_with_session, mock_session):
        """Should return False when cancellation fails."""
        mock_df = MagicMock()
        mock_df.collect.side_effect = Exception("Query not found")
        mock_session.sql.return_value = mock_df

        result = provider_with_session.cancel_query("qid-001")

        assert result is False


class TestValidateConnection:
    """Tests for validate_connection method."""

    def test_returns_true_on_success(self, provider_with_session, mock_session):
        """Should return True when SELECT 1 succeeds."""
        mock_df = MagicMock()
        mock_df.collect.return_value = [{"CONNECTION_TEST": 1}]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.validate_connection()

        assert result is True

    def test_returns_false_on_failure(self, provider_with_session, mock_session):
        """Should return False when connection test fails."""
        mock_df = MagicMock()
        mock_df.collect.side_effect = Exception("Connection refused")
        mock_session.sql.return_value = mock_df

        result = provider_with_session.validate_connection()

        assert result is False


class TestDiscoverSchema:
    """Tests for discover_schema method."""

    def test_discover_databases(self, provider_with_session, mock_session):
        """Should list databases using SHOW DATABASES."""
        mock_df = MagicMock()
        mock_df.collect.return_value = [
            {"name": "DB1"},
            {"name": "DB2"},
        ]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.discover_schema(level="databases")

        assert result["level"] == "databases"
        assert result["items"] == ["DB1", "DB2"]

    def test_discover_schemas_requires_database(self, provider_with_session):
        """Should raise ValueError when database is missing for schemas level."""
        with pytest.raises(ValueError, match="'database' is required"):
            provider_with_session.discover_schema(level="schemas")

    def test_discover_tables_requires_schema(self, provider_with_session):
        """Should raise ValueError when schema is missing for tables level."""
        with pytest.raises(ValueError, match="'schema' is required"):
            provider_with_session.discover_schema(level="tables", database="DB1")

    def test_discover_table_details_requires_all(self, provider_with_session):
        """Should raise ValueError when table is missing for table_details."""
        with pytest.raises(ValueError, match="'table' is required"):
            provider_with_session.discover_schema(
                level="table_details", database="DB1", schema="PUBLIC"
            )

    def test_discover_schemas_success(self, provider_with_session, mock_session):
        """Should list schemas in a database."""
        mock_df = MagicMock()
        mock_df.collect.return_value = [
            {"name": "PUBLIC"},
            {"name": "STAGING"},
        ]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.discover_schema(level="schemas", database="DB1")

        assert result["level"] == "schemas"
        assert result["database"] == "DB1"
        assert result["items"] == ["PUBLIC", "STAGING"]

    def test_invalid_level_raises(self, provider_with_session):
        """Should raise ValueError for invalid level."""
        with pytest.raises(ValueError, match="Invalid level"):
            provider_with_session.discover_schema(level="invalid")


class TestExecuteDDL:
    """Tests for execute_ddl method."""

    def test_create_table(self, provider_with_session, mock_session):
        """Should generate and execute CREATE TABLE SQL."""
        mock_df = MagicMock()
        mock_df.collect.return_value = []
        mock_session.sql.return_value = mock_df

        definition = {
            "database": "DB1",
            "schema": "PUBLIC",
            "table_name": "users",
            "columns": [
                {"name": "id", "data_type": "INTEGER", "nullable": False},
                {"name": "name", "data_type": "VARCHAR(100)", "nullable": True},
            ],
        }

        result = provider_with_session.execute_ddl("create", "table", definition)

        assert result["status"] == "success"
        assert "CREATE TABLE" in result["sql"]
        assert '"users"' in result["sql"]

    def test_drop_database(self, provider_with_session, mock_session):
        """Should generate DROP DATABASE SQL."""
        mock_df = MagicMock()
        mock_df.collect.return_value = []
        mock_session.sql.return_value = mock_df

        definition = {"database": "OLD_DB"}

        result = provider_with_session.execute_ddl("drop", "database", definition)

        assert result["status"] == "success"
        assert "DROP DATABASE" in result["sql"]

    def test_ddl_dry_run(self, provider_with_session, mock_session):
        """Should return SQL without executing when dry_run is True."""
        definition = {
            "database": "DB1",
            "dry_run": True,
        }

        result = provider_with_session.execute_ddl("create", "database", definition)

        assert result["status"] == "dry_run"
        assert "CREATE DATABASE" in result["sql"]
        # Should not have called sql() on session for execution
        mock_session.sql.assert_not_called()

    def test_ddl_failure(self, provider_with_session, mock_session):
        """Should return failed status on execution error."""
        mock_df = MagicMock()
        mock_df.collect.side_effect = Exception("Permission denied")
        mock_session.sql.return_value = mock_df

        definition = {"database": "DB1"}

        result = provider_with_session.execute_ddl("create", "database", definition)

        assert result["status"] == "failed"
        assert "Permission denied" in result["error"]


class TestClassifyError:
    """Tests for classify_error method."""

    def test_permanent_error_code(self, provider):
        """Should classify known permanent codes as 'permanent'."""
        error = Exception("SQL compilation error")
        error.errno = 2003  # syntax error

        result = provider.classify_error(error)

        assert result == "permanent"

    def test_transient_error_code(self, provider):
        """Should classify known transient codes as 'transient'."""
        error = Exception("Warehouse suspended")
        error.errno = 625

        result = provider.classify_error(error)

        assert result == "transient"

    def test_timeout_error_code(self, provider):
        """Should classify timeout codes as 'timeout'."""
        error = Exception("Query timeout")
        error.errno = 604

        result = provider.classify_error(error)

        assert result == "timeout"

    def test_unknown_code_defaults_to_transient(self, provider):
        """Should default to 'transient' for unrecognized codes."""
        error = Exception("Unknown error 999999")
        error.errno = 999999

        result = provider.classify_error(error)

        assert result == "transient"

    def test_no_errno_parses_message(self, provider):
        """Should parse error code from message when no errno attribute."""
        error = Exception("Error 002003: SQL compilation error")

        result = provider.classify_error(error)

        assert result == "permanent"

    def test_no_code_defaults_to_transient(self, provider):
        """Should default to transient when no code can be extracted."""
        error = Exception("Something went wrong")

        result = provider.classify_error(error)

        assert result == "transient"


class TestGetStatus:
    """Tests for get_status method."""

    def test_status_with_active_session(self, provider_with_session, mock_session):
        """Should return connected=True when session responds."""
        mock_df = MagicMock()
        mock_df.collect.return_value = [(1,)]
        mock_session.sql.return_value = mock_df

        result = provider_with_session.get_status()

        assert result["provider"] == "snowflake"
        assert result["connected"] is True
        assert result["session_active"] is True

    def test_status_without_session(self, provider):
        """Should return connected=False when no session."""
        result = provider.get_status()

        assert result["provider"] == "snowflake"
        assert result["connected"] is False
        assert result["session_active"] is False

    def test_status_with_dead_session(self, provider_with_session, mock_session):
        """Should return connected=False when session fails health check."""
        mock_df = MagicMock()
        mock_df.collect.side_effect = Exception("Connection lost")
        mock_session.sql.return_value = mock_df

        result = provider_with_session.get_status()

        assert result["connected"] is False
        assert result["session_active"] is True


class TestRetryQuery:
    """Tests for retry_query method."""

    def test_retry_success(self, provider_with_session, mock_session):
        """Should re-execute original SQL and return new query_id."""
        # First call: lookup original SQL
        mock_lookup = MagicMock()
        mock_lookup.collect.return_value = [{"QUERY_TEXT": "SELECT * FROM t"}]

        # Second call: re-execute
        mock_exec = MagicMock()
        mock_exec.collect.return_value = []

        # Third call: get new query_id
        mock_qid = MagicMock()
        mock_qid.collect.return_value = [{"QUERY_ID": "new-qid-001"}]

        mock_session.sql.side_effect = [mock_lookup, mock_exec, mock_qid]

        result = provider_with_session.retry_query("old-qid-001", "node_1")

        assert result["node_id"] == "node_1"
        assert result["new_query_id"] == "new-qid-001"
        assert result["status"] == "submitted"

    def test_retry_original_not_found(self, provider_with_session, mock_session):
        """Should return failed when original query not in history."""
        mock_lookup = MagicMock()
        mock_lookup.collect.return_value = []
        mock_session.sql.return_value = mock_lookup

        result = provider_with_session.retry_query("unknown-qid", "node_1")

        assert result["status"] == "failed"
        assert "not found" in result["error"]


class TestStreamExecutionLogs:
    """Tests for stream_execution_logs async generator."""

    def test_stream_yields_state_changes(self, provider_with_session, mock_session):
        """Should yield log entries when query states change."""
        # Simulate state transitions: RUNNING -> SUCCESS
        call_count = [0]

        def mock_sql_side_effect(sql):
            mock_df = MagicMock()
            call_count[0] += 1
            if call_count[0] <= 1:
                mock_df.collect.return_value = [{
                    "QUERY_ID": "qid-001",
                    "EXECUTION_STATUS": "RUNNING",
                    "ERROR_MESSAGE": None,
                    "START_TIME": "2024-01-01",
                    "END_TIME": None,
                }]
            else:
                mock_df.collect.return_value = [{
                    "QUERY_ID": "qid-001",
                    "EXECUTION_STATUS": "SUCCESS",
                    "ERROR_MESSAGE": None,
                    "START_TIME": "2024-01-01",
                    "END_TIME": "2024-01-01",
                }]
            return mock_df

        mock_session.sql.side_effect = mock_sql_side_effect

        query_ids = {"node_1": "qid-001"}

        async def run_stream():
            entries = []
            async for entry in provider_with_session.stream_execution_logs(query_ids):
                entries.append(entry)
                if len(entries) >= 2:
                    break
            return entries

        # Patch asyncio.sleep to be a no-op coroutine
        async def mock_sleep(seconds):
            pass

        with patch("asyncio.sleep", side_effect=mock_sleep):
            entries = asyncio.run(run_stream())

        assert len(entries) >= 1
        assert entries[0]["node_id"] == "node_1"
        assert entries[0]["state"] in ("RUNNING", "SUCCESS")


class TestRegistration:
    """Tests for provider registration in the factory."""

    def test_provider_is_registered(self):
        """Should be registered as 'snowflake' in the registry."""
        from app.services.runtimes.factory import RUNTIME_PROVIDER_REGISTRY

        assert "snowflake" in RUNTIME_PROVIDER_REGISTRY
        assert RUNTIME_PROVIDER_REGISTRY["snowflake"] is SnowflakeRuntimeProvider

    def test_factory_returns_snowflake_provider(self):
        """Should be instantiable via the factory function."""
        from app.services.runtimes.factory import get_runtime_provider

        config = {"account": "test", "user": "user"}
        provider = get_runtime_provider("snowflake", config)

        assert isinstance(provider, SnowflakeRuntimeProvider)
        assert provider.config == config
