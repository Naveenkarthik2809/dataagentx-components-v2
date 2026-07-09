"""
Unit tests for S3LoadExecutor.

Tests cover:
- Required field validation
- COPY INTO SQL generation with all clause types
- FILE_FORMAT clause construction
- Credential resolution and decryption
- Dry run behavior (no credential resolution, no execution)
- Execution with runtime provider
- Error cases (missing credential, deleted credential, no db session)
"""

import uuid
from unittest.mock import MagicMock, patch

import pytest

from app.services.pipelines.node_executors.s3_load_executor import S3LoadExecutor


@pytest.fixture
def base_config():
    """Minimal valid S3 Load node configuration."""
    return {
        "targetTable": "my_table",
        "warehouse": "MY_WH",
        "database": "MY_DB",
        "schema": "PUBLIC",
        "stageName": "my_stage",
    }


@pytest.fixture
def full_config(base_config):
    """Full S3 Load node configuration with all optional fields."""
    return {
        **base_config,
        "s3Prefix": "data/2024/",
        "pattern": ".*\\.csv",
        "credentialId": str(uuid.uuid4()),
        "loadColumns": "col1, col2, col3",
        "fileType": "CSV",
        "compression": "GZIP",
        "recordDelimiter": "\\n",
        "fieldDelimiter": ",",
        "skipHeader": 1,
        "skipBlankLines": True,
        "dateFormat": "YYYY-MM-DD",
        "timeFormat": "HH24:MI:SS",
        "timestampFormat": "YYYY-MM-DD HH24:MI:SS",
        "escape": "\\\\",
        "escapeUnenclosedField": "\\\\",
        "trimSpace": True,
        "fieldOptionallyEnclosed": '"',
        "nullIf": "NULL",
        "onError": "CONTINUE",
        "sizeLimit": 10485760,
        "purge": True,
        "truncateColumns": True,
        "force": False,
        "errorOnColumnCountMismatch": True,
        "emptyFieldAsNull": True,
        "replaceInvalidCharacters": True,
        "encodingType": "UTF8",
    }


@pytest.fixture
def mock_runtime():
    """Mock runtime provider."""
    runtime = MagicMock()
    runtime.execute_query.return_value = {
        "rows_loaded": 1500,
        "files_processed": 3,
    }
    return runtime


@pytest.fixture
def mock_credential():
    """Mock CloudCredential model instance."""
    cred = MagicMock()
    cred.id = uuid.uuid4()
    cred.aws_access_key_id = "AKIAIOSFODNN7EXAMPLE"
    cred.encrypted_aws_secret_access_key = "encrypted_secret_value"
    cred.deleted_at = None
    return cred


class TestS3LoadExecutorValidation:
    """Tests for required field validation."""

    def test_raises_when_target_table_missing(self, base_config):
        del base_config["targetTable"]
        executor = S3LoadExecutor()
        with pytest.raises(ValueError, match="targetTable"):
            executor.execute(base_config)

    def test_raises_when_warehouse_missing(self, base_config):
        del base_config["warehouse"]
        executor = S3LoadExecutor()
        with pytest.raises(ValueError, match="warehouse"):
            executor.execute(base_config)

    def test_raises_when_database_missing(self, base_config):
        del base_config["database"]
        executor = S3LoadExecutor()
        with pytest.raises(ValueError, match="database"):
            executor.execute(base_config)

    def test_raises_when_schema_missing(self, base_config):
        del base_config["schema"]
        executor = S3LoadExecutor()
        with pytest.raises(ValueError, match="schema"):
            executor.execute(base_config)

    def test_raises_when_stage_name_missing(self, base_config):
        del base_config["stageName"]
        executor = S3LoadExecutor()
        with pytest.raises(ValueError, match="stageName"):
            executor.execute(base_config)

    def test_raises_with_multiple_missing_fields(self):
        executor = S3LoadExecutor()
        with pytest.raises(ValueError, match="targetTable.*warehouse"):
            executor.execute({})


class TestS3LoadExecutorDryRun:
    """Tests for dry run behavior."""

    def test_dry_run_returns_sql_without_execution(self, base_config):
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)

        assert result["executed"] is False
        assert result["status"] == "validated"
        assert "COPY INTO" in result["sql"]
        assert "MY_DB.PUBLIC.my_table" in result["sql"]

    def test_dry_run_does_not_require_credential_id(self, base_config):
        executor = S3LoadExecutor()
        # No credentialId in config — should still work in dry_run
        result = executor.execute(base_config, dry_run=True)
        assert result["status"] == "validated"

    def test_dry_run_sql_contains_placeholders(self, base_config):
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)

        assert "{{AWS_KEY_ID}}" in result["sql"]
        assert "{{AWS_SECRET_KEY}}" in result["sql"]

    def test_dry_run_does_not_call_runtime(self, base_config, mock_runtime):
        executor = S3LoadExecutor(runtime_provider=mock_runtime)
        executor.execute(base_config, dry_run=True)
        mock_runtime.execute_query.assert_not_called()


class TestS3LoadExecutorSQLGeneration:
    """Tests for COPY INTO SQL generation."""

    def test_basic_sql_structure(self, base_config):
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert sql.startswith("COPY INTO MY_DB.PUBLIC.my_table")
        assert "FROM '@my_stage'" in sql
        assert "CREDENTIALS = (AWS_KEY_ID = '{{AWS_KEY_ID}}' AWS_SECRET_KEY = '{{AWS_SECRET_KEY}}')" in sql
        assert sql.endswith(";")

    def test_sql_with_s3_prefix(self, base_config):
        base_config["s3Prefix"] = "data/2024/"
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)

        assert "FROM '@my_stage/data/2024/'" in result["sql"]

    def test_sql_with_load_columns(self, base_config):
        base_config["loadColumns"] = "col1, col2, col3"
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)

        assert "COPY INTO MY_DB.PUBLIC.my_table (col1, col2, col3)" in result["sql"]

    def test_sql_with_pattern(self, base_config):
        base_config["pattern"] = ".*\\.csv"
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)

        assert "PATTERN = '.*\\.csv'" in result["sql"]

    def test_sql_with_file_format(self, base_config):
        base_config["fileType"] = "CSV"
        base_config["fieldDelimiter"] = ","
        base_config["skipHeader"] = 1
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert "FILE_FORMAT = (" in sql
        assert "TYPE = 'CSV'" in sql
        assert "FIELD_DELIMITER = ','" in sql
        assert "SKIP_HEADER = 1" in sql

    def test_sql_with_boolean_options(self, base_config):
        base_config["purge"] = True
        base_config["force"] = False
        base_config["truncateColumns"] = True
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert "PURGE = TRUE" in sql
        assert "FORCE = FALSE" in sql
        assert "TRUNCATECOLUMNS = TRUE" in sql

    def test_sql_with_string_options(self, base_config):
        base_config["onError"] = "CONTINUE"
        base_config["encodingType"] = "UTF8"
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert "ON_ERROR = 'CONTINUE'" in sql
        assert "ENCODING_TYPE = 'UTF8'" in sql

    def test_sql_with_numeric_options(self, base_config):
        base_config["sizeLimit"] = 10485760
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)

        assert "SIZE_LIMIT = 10485760" in result["sql"]

    def test_sql_omits_empty_optional_fields(self, base_config):
        base_config["onError"] = ""
        base_config["pattern"] = ""
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert "ON_ERROR" not in sql
        assert "PATTERN" not in sql

    def test_sql_omits_none_optional_fields(self, base_config):
        base_config["onError"] = None
        base_config["sizeLimit"] = None
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert "ON_ERROR" not in sql
        assert "SIZE_LIMIT" not in sql


class TestS3LoadExecutorFileFormat:
    """Tests for FILE_FORMAT clause construction."""

    def test_empty_format_produces_no_clause(self, base_config):
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        assert "FILE_FORMAT" not in result["sql"]

    def test_boolean_format_fields(self, base_config):
        base_config["skipBlankLines"] = True
        base_config["trimSpace"] = False
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert "SKIP_BLANK_LINES = TRUE" in sql
        assert "TRIM_SPACE = FALSE" in sql

    def test_all_format_fields(self, base_config):
        base_config.update({
            "fileType": "CSV",
            "compression": "GZIP",
            "recordDelimiter": "\\n",
            "fieldDelimiter": ",",
            "skipHeader": 2,
            "dateFormat": "YYYY-MM-DD",
            "timeFormat": "HH24:MI:SS",
            "timestampFormat": "YYYY-MM-DD HH24:MI:SS",
            "escape": "\\\\",
            "escapeUnenclosedField": "\\\\",
            "fieldOptionallyEnclosed": '"',
            "nullIf": "NULL",
        })
        executor = S3LoadExecutor()
        result = executor.execute(base_config, dry_run=True)
        sql = result["sql"]

        assert "TYPE = 'CSV'" in sql
        assert "COMPRESSION = 'GZIP'" in sql
        assert "RECORD_DELIMITER = '\\n'" in sql
        assert "FIELD_DELIMITER = ','" in sql
        assert "SKIP_HEADER = 2" in sql
        assert "DATE_FORMAT = 'YYYY-MM-DD'" in sql
        assert "TIME_FORMAT = 'HH24:MI:SS'" in sql
        assert "TIMESTAMP_FORMAT = 'YYYY-MM-DD HH24:MI:SS'" in sql
        assert "ESCAPE = '\\\\'" in sql
        assert "ESCAPE_UNENCLOSED_FIELD = '\\\\'" in sql
        assert "FIELD_OPTIONALLY_ENCLOSED_BY = '\"'" in sql
        assert "NULL_IF = 'NULL'" in sql


class TestS3LoadExecutorCredentialResolution:
    """Tests for credential resolution and execution."""

    def test_raises_when_no_credential_id_for_execution(self, base_config, mock_runtime):
        executor = S3LoadExecutor(runtime_provider=mock_runtime)
        with pytest.raises(ValueError, match="credentialId"):
            executor.execute(base_config, dry_run=False)

    def test_raises_when_no_db_session(self, base_config, mock_runtime):
        base_config["credentialId"] = str(uuid.uuid4())
        executor = S3LoadExecutor(runtime_provider=mock_runtime, db=None)
        with pytest.raises(RuntimeError, match="Database session required"):
            executor.execute(base_config, dry_run=False)

    def test_raises_when_credential_not_found(self, base_config, mock_runtime):
        base_config["credentialId"] = str(uuid.uuid4())
        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_query.filter.return_value.first.return_value = None
        mock_db.query.return_value = mock_query

        executor = S3LoadExecutor(
            runtime_provider=mock_runtime, db=mock_db
        )
        with pytest.raises(RuntimeError, match="not found or has been deleted"):
            executor.execute(base_config, dry_run=False)

    @patch("app.services.pipelines.node_executors.s3_load_executor.EncryptionService")
    def test_successful_execution(
        self, mock_enc_cls, base_config, mock_runtime, mock_credential
    ):
        base_config["credentialId"] = str(mock_credential.id)

        # Setup mock db
        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_query.filter.return_value.first.return_value = mock_credential
        mock_db.query.return_value = mock_query

        # Setup mock encryption service
        mock_enc = MagicMock()
        mock_enc.decrypt.return_value = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
        mock_enc_cls.return_value = mock_enc

        executor = S3LoadExecutor(
            runtime_provider=mock_runtime, db=mock_db
        )
        result = executor.execute(base_config, dry_run=False)

        assert result["executed"] is True
        assert result["status"] == "completed"
        assert result["rows_loaded"] == 1500
        assert result["files_processed"] == 3
        # SQL in result should have placeholders (not real credentials)
        assert "{{AWS_KEY_ID}}" in result["sql"]
        assert "{{AWS_SECRET_KEY}}" in result["sql"]

    @patch("app.services.pipelines.node_executors.s3_load_executor.EncryptionService")
    def test_execution_injects_credentials_into_sql(
        self, mock_enc_cls, base_config, mock_runtime, mock_credential
    ):
        base_config["credentialId"] = str(mock_credential.id)

        mock_db = MagicMock()
        mock_query = MagicMock()
        mock_query.filter.return_value.first.return_value = mock_credential
        mock_db.query.return_value = mock_query

        mock_enc = MagicMock()
        mock_enc.decrypt.return_value = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
        mock_enc_cls.return_value = mock_enc

        executor = S3LoadExecutor(
            runtime_provider=mock_runtime, db=mock_db
        )
        executor.execute(base_config, dry_run=False)

        # Verify the runtime received SQL with real credentials injected
        call_args = mock_runtime.execute_query.call_args[0][0]
        assert "AKIAIOSFODNN7EXAMPLE" in call_args
        assert "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" in call_args
        assert "{{AWS_KEY_ID}}" not in call_args
        assert "{{AWS_SECRET_KEY}}" not in call_args


class TestS3LoadExecutorDispatchRegistration:
    """Tests for executor registration in NODE_EXECUTOR_MAP."""

    def test_s3_load_registered_in_dispatch_map(self):
        from app.services.pipelines.node_executors import NODE_EXECUTOR_MAP

        assert "s3-load" in NODE_EXECUTOR_MAP
        assert NODE_EXECUTOR_MAP["s3-load"] is S3LoadExecutor

    def test_executor_satisfies_protocol(self):
        from app.services.pipelines.node_executors import NodeExecutor

        executor = S3LoadExecutor()
        assert isinstance(executor, NodeExecutor)
