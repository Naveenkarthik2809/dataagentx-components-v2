"""
S3LoadExecutor — generates and executes Snowflake COPY INTO SQL for S3 Load nodes.

This executor handles "s3-load" nodes in pipelines. When a pipeline reaches
an s3-load node, this executor:
1. Validates required configuration fields
2. Generates a COPY INTO SQL statement with credential placeholders
3. Resolves the referenced cloud credential from the database
4. Decrypts the AWS secret access key via EncryptionService
5. Injects decrypted credentials into the SQL
6. Executes the final SQL against the Snowflake runtime

Follows the common executor interface pattern (execute method) so it can be
registered in the NODE_EXECUTOR_MAP dispatch and used by the execution engine.
"""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.cloud_credentials import CloudCredential
from app.services.encryption_service import EncryptionService

logger = logging.getLogger(__name__)


class S3LoadExecutor:
    """Executor for s3-load nodes — generates and runs COPY INTO SQL.

    This executor generates a Snowflake COPY INTO statement from the node
    configuration, resolves AWS credentials from the cloud_credentials table,
    decrypts the secret key, and executes the final SQL against the runtime.

    Args:
        runtime_provider: An object implementing the RuntimeProvider protocol
            with an execute_query method.
        runtime_config: Workspace runtime configuration dict.
        db: SQLAlchemy database session for credential resolution.

    Example:
        >>> executor = S3LoadExecutor(
        ...     runtime_provider=runtime,
        ...     runtime_config=config,
        ...     db=session,
        ... )
        >>> result = executor.execute(
        ...     config={"targetTable": "my_table", "warehouse": "WH", ...},
        ...     dry_run=False,
        ... )
    """

    def __init__(
        self,
        runtime_provider: Any = None,
        runtime_config: dict[str, Any] | None = None,
        db: Session | None = None,
    ) -> None:
        self.runtime = runtime_provider
        self.runtime_config = runtime_config or {}
        self.db = db

    def execute(self, config: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
        """Execute or validate an S3 Load node.

        Args:
            config: Node configuration containing stage, target, format,
                    credential_id, and option fields.
            dry_run: If True, return generated SQL without executing and
                     without resolving credentials.

        Returns:
            Dict with sql, status, and execution metadata.

        Raises:
            ValueError: If required config fields are missing or credentialId
                        is absent for non-dry-run execution.
            RuntimeError: If credential not found, deleted, or db session
                          unavailable.
        """
        # Validate required fields
        target_table = config.get("targetTable")
        warehouse = config.get("warehouse")
        database = config.get("targetDatabase") or config.get("database")
        schema = config.get("targetSchema") or config.get("schema")
        stage_name = config.get("stageName")

        missing = []
        if not target_table:
            missing.append("targetTable")
        if not database:
            missing.append("database/targetDatabase")
        if not schema:
            missing.append("schema/targetSchema")
        if not stage_name:
            missing.append("stageName")

        if missing:
            raise ValueError(
                f"S3 Load node requires: {', '.join(missing)}"
            )

        # Generate SQL from config (with credential placeholders)
        sql = self._generate_copy_into_sql(config)

        if dry_run:
            return {
                "sql": sql,
                "executed": False,
                "status": "validated",
            }

        # Resolve credentials for execution
        credential_id = config.get("credentialId")
        if not credential_id:
            raise ValueError(
                "S3 Load node requires a credentialId for execution"
            )

        credential = self._resolve_credential(credential_id)

        # Decrypt the secret key
        encryption_service = EncryptionService()
        secret_key = encryption_service.decrypt(
            credential.encrypted_aws_secret_access_key
        )

        # Inject credentials into SQL
        final_sql = sql.replace(
            "{{AWS_KEY_ID}}", credential.aws_access_key_id
        ).replace(
            "{{AWS_SECRET_KEY}}", secret_key
        )

        # Execute against Snowflake runtime
        result = self.runtime.execute_query(final_sql)

        rows_loaded = result.get("rows_loaded", 0)
        files_processed = result.get("files_processed", 0)

        logger.info(
            "S3 Load completed: %d rows loaded from %d files",
            rows_loaded,
            files_processed,
        )

        return {
            "sql": sql,  # Return template SQL (no secrets)
            "executed": True,
            "status": "completed",
            "rows_loaded": rows_loaded,
            "files_processed": files_processed,
        }

    def _resolve_credential(self, credential_id: str) -> CloudCredential:
        """Fetch and validate the referenced cloud credential.

        Args:
            credential_id: UUID string of the credential to resolve.

        Returns:
            The CloudCredential model instance.

        Raises:
            RuntimeError: If db session is unavailable, credential not found,
                          or credential has been soft-deleted.
        """
        if not self.db:
            raise RuntimeError(
                "Database session required for credential resolution"
            )

        credential = (
            self.db.query(CloudCredential)
            .filter(
                CloudCredential.id == UUID(credential_id),
                CloudCredential.deleted_at.is_(None),
            )
            .first()
        )
        if credential is None:
            raise RuntimeError(
                f"Cloud credential '{credential_id}' not found or has been deleted"
            )
        return credential

    def _generate_copy_into_sql(self, config: dict[str, Any]) -> str:
        """Generate COPY INTO SQL from node configuration.

        Produces a Snowflake COPY INTO statement with {{AWS_KEY_ID}} and
        {{AWS_SECRET_KEY}} placeholders in the CREDENTIALS clause. These
        are resolved at execution time with decrypted credential values.

        Args:
            config: Node configuration dict with stage, target, format,
                    and option fields.

        Returns:
            Complete COPY INTO SQL string with credential placeholders.
        """
        database = config.get("targetDatabase") or config.get("database")
        schema = config.get("targetSchema") or config.get("schema")
        target_table = config["targetTable"]
        stage_name = config["stageName"]
        prefix = config.get("s3Prefix", "")
        load_columns = config.get("loadColumns", "")
        match_by_column_name = config.get("matchByColumnName", False)

        # Target specification — quote identifiers with special characters
        target = f'"{database}"."{schema}"."{target_table}"'
        if load_columns:
            target = f"{target} ({load_columns})"

        # FROM clause with stage and optional prefix — quote stage name
        from_path = f'@"{database}"."{schema}"."{stage_name}"'
        if prefix:
            from_path = f"{from_path}/{prefix}"

        # Build SQL parts
        parts = [f"COPY INTO {target}", f"FROM '{from_path}'"]

        # Credentials clause with placeholders
        parts.append(
            "CREDENTIALS = (AWS_KEY_ID = '{{AWS_KEY_ID}}' "
            "AWS_SECRET_KEY = '{{AWS_SECRET_KEY}}')"
        )

        # File format clause
        format_parts = self._build_file_format(config)
        if format_parts:
            parts.append(f"FILE_FORMAT = ({', '.join(format_parts)})")

        # Match by column name (important for Parquet)
        if match_by_column_name:
            parts.append("MATCH_BY_COLUMN_NAME = 'CASE_INSENSITIVE'")

        # Pattern clause
        pattern = config.get("pattern")
        if pattern:
            parts.append(f"PATTERN = '{pattern}'")

        # Encryption clause
        encryption_type = config.get("encryptionType")
        if encryption_type:
            encryption_key = config.get("encryptionKey", "")
            if encryption_key:
                parts.append(
                    f"ENCRYPTION = (TYPE = '{encryption_type}' "
                    f"MASTER_KEY = '{encryption_key}')"
                )
            else:
                parts.append(f"ENCRYPTION = (TYPE = '{encryption_type}')")

        # Optional clauses
        file_type = (config.get("fileType") or "").upper()
        is_csv = file_type in ("CSV", "")

        optional_map = {
            "onError": "ON_ERROR",
            "sizeLimit": "SIZE_LIMIT",
            "purge": "PURGE",
            "truncateColumns": "TRUNCATECOLUMNS",
            "force": "FORCE",
            "errorOnColumnCountMismatch": "ERROR_ON_COLUMN_COUNT_MISMATCH",
            "emptyFieldAsNull": "EMPTY_FIELD_AS_NULL",
            "replaceInvalidCharacters": "REPLACE_INVALID_CHARACTERS",
            "encodingType": "ENCODING_TYPE",
        }
        for config_key, sql_key in optional_map.items():
            if not is_csv and config_key in self._CSV_ONLY_COPY_KEYS:
                continue
            value = config.get(config_key)
            if value is None or value == "":
                continue
            # SIZE_LIMIT must be a positive integer; skip 0 (Snowflake rejects it)
            if config_key == "sizeLimit" and isinstance(value, int) and value <= 0:
                continue
            if isinstance(value, bool):
                parts.append(f"{sql_key} = {str(value).upper()}")
            elif isinstance(value, int):
                parts.append(f"{sql_key} = {value}")
            else:
                parts.append(f"{sql_key} = '{value}'")

        return "\n".join(parts) + ";"

    # FILE_FORMAT keys valid for CSV only
    _CSV_ONLY_FORMAT_KEYS = frozenset({
        "recordDelimiter",
        "fieldDelimiter",
        "skipHeader",
        "skipBlankLines",
        "escape",
        "escapeUnenclosedField",
        "trimSpace",
        "fieldOptionallyEnclosed",
        "nullIf",           # CSV only in FILE_FORMAT
    })

    # FILE_FORMAT keys valid for CSV and JSON but NOT for PARQUET/AVRO/ORC
    _CSV_JSON_FORMAT_KEYS = frozenset({
        "dateFormat",
        "timeFormat",
        "timestampFormat",
    })

    # Top-level COPY options invalid for PARQUET/AVRO/ORC
    # replaceInvalidCharacters moves to FILE_FORMAT for those types
    _CSV_ONLY_COPY_KEYS = frozenset({
        "errorOnColumnCountMismatch",
        "emptyFieldAsNull",
        "replaceInvalidCharacters",
        "encodingType",     # ENCODING is a FILE_FORMAT param for CSV, not a COPY option
    })

    def _build_file_format(self, config: dict[str, Any]) -> list[str]:
        """Build FILE_FORMAT clause parts from config.

        Maps node configuration format fields to their Snowflake SQL
        equivalents. String values are quoted, numeric and boolean values
        are rendered unquoted. CSV-only options are suppressed for non-CSV
        file types (PARQUET, AVRO, ORC, JSON, XML).

        Args:
            config: Node configuration dict containing format fields.

        Returns:
            List of "KEY = value" strings for the FILE_FORMAT clause.
            Empty list if no format fields are configured.
        """
        file_type = (config.get("fileType") or "").upper()
        is_csv = file_type in ("CSV", "")
        is_csv_or_json = is_csv or file_type == "JSON"

        parts: list[str] = []
        format_map = {
            "fileType": ("TYPE", True),
            "compression": ("COMPRESSION", True),
            "recordDelimiter": ("RECORD_DELIMITER", True),
            "fieldDelimiter": ("FIELD_DELIMITER", True),
            "skipHeader": ("SKIP_HEADER", False),
            "skipBlankLines": ("SKIP_BLANK_LINES", False),
            "dateFormat": ("DATE_FORMAT", True),
            "timeFormat": ("TIME_FORMAT", True),
            "timestampFormat": ("TIMESTAMP_FORMAT", True),
            "escape": ("ESCAPE", True),
            "escapeUnenclosedField": ("ESCAPE_UNENCLOSED_FIELD", True),
            "trimSpace": ("TRIM_SPACE", False),
            "fieldOptionallyEnclosed": ("FIELD_OPTIONALLY_ENCLOSED_BY", True),
            "nullIf": ("NULL_IF", True),
        }
        for config_key, (sql_key, is_string) in format_map.items():
            if not is_csv and config_key in self._CSV_ONLY_FORMAT_KEYS:
                continue
            if not is_csv_or_json and config_key in self._CSV_JSON_FORMAT_KEYS:
                continue
            value = config.get(config_key)
            if value is not None and value != "":
                if is_string:
                    parts.append(f"{sql_key} = '{value}'")
                elif isinstance(value, bool):
                    parts.append(f"{sql_key} = {str(value).upper()}")
                else:
                    parts.append(f"{sql_key} = {value}")

        # REPLACE_INVALID_CHARACTERS is a FILE_FORMAT param for PARQUET/AVRO/ORC/JSON
        if not is_csv:
            replace_invalid = config.get("replaceInvalidCharacters")
            if replace_invalid is not None:
                parts.append(f"REPLACE_INVALID_CHARACTERS = {str(replace_invalid).upper()}")

        return parts
