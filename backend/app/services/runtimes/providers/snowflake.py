"""Snowflake runtime provider implementation using Snowpark.

Implements all 15 methods from RuntimeProviderBase using the Snowflake
Python SDK and Snowpark for query execution, result preview, metrics
retrieval, status polling, query cancellation, and connection validation.

Uses lazy imports for snowflake-snowpark-python to handle environments
where the SDK is not installed.
"""

import asyncio
import logging
import re
from datetime import datetime, timezone
from typing import Any, AsyncGenerator

from ..base import RuntimeProviderBase
from ..factory import register_runtime_provider

logger = logging.getLogger(__name__)




# Snowflake error code sets for classify_error
TRANSIENT_CODES = {"000625", "000606", "002043"}  # warehouse suspended, resource contention
PERMANENT_CODES = {"002003", "001003", "002014"}  # syntax error, permission denied, not found
TIMEOUT_CODES = {"000604"}  # query timeout


@register_runtime_provider("snowflake")
class SnowflakeRuntimeProvider(RuntimeProviderBase):
    """Snowflake implementation using Python SDK + Snowpark.

    All Snowflake SDK imports are lazy to allow the module to load even
    when snowflake-snowpark-python is not installed.
    """

    def __init__(self, config: dict):
        self.config = config
        self._session = None

    def create_session(self, config: dict) -> Any:
        """Create Snowpark session from config.

        Args:
            config: Connection parameters including account, user,
                    password/key_pair/token, warehouse, database, schema, role.

        Returns:
            A Snowpark Session object.

        Raises:
            ImportError: If snowflake-snowpark-python is not installed.
            Exception: If connection fails.
        """
        from snowflake.snowpark import Session as SnowparkSession

        connection_params = {
            "account": config["account"],
            "user": config["user"],
        }

        # Support multiple auth methods
        auth_method = config.get("auth_method", "password")
        if auth_method == "key_pair":
            connection_params["private_key"] = config.get("private_key")
            if config.get("passphrase"):
                connection_params["private_key_passphrase"] = config["passphrase"]
        elif auth_method == "oauth":
            connection_params["token"] = config.get("token")
            connection_params["authenticator"] = "oauth"
        elif auth_method == "pat":
            # Programmatic Access Token
            connection_params["token"] = config.get("pat_token")
            connection_params["authenticator"] = "programmatic_access_token"
        else:
            # Default: password-based auth
            connection_params["password"] = config.get("password")

        # Optional connection parameters
        for key in ("warehouse", "database", "schema", "role"):
            if config.get(key):
                connection_params[key] = config[key]

        builder = SnowparkSession.builder.configs(connection_params)
        self._session = builder.create()

        logger.info(
            "Snowflake session created for account=%s, user=%s",
            config["account"],
            config["user"],
        )

        # Tag the session with the pipeline run ID so QUERY_HISTORY can filter
        # by QUERY_TAG, and capture the numeric session ID so the pause endpoint
        # can call SYSTEM$CANCEL_ALL_QUERIES(session_id) immediately.
        #
        # The session ID is returned to the caller via _on_session_ready (a
        # callback injected by the Temporal activity) so this provider layer
        # stays free of application-DB imports.
        run_id = config.get("_run_id")
        if run_id:
            self.tag_session(run_id)
            on_session_ready = config.get("_on_session_ready")
            if callable(on_session_ready):
                try:
                    rows = self._session.sql("SELECT CURRENT_SESSION()").collect()
                    if rows:
                        on_session_ready(str(rows[0][0]))
                except Exception as e:
                    logger.warning(
                        "Could not capture Snowflake session ID for run %s: %s",
                        run_id[:8], e,
                    )

        return self._session

    def close_session(self) -> None:
        """Gracefully terminate the active Snowpark session."""
        if self._session is not None:
            try:
                self._session.close()
                logger.info("Snowflake session closed.")
            except Exception as e:
                logger.warning("Error closing Snowflake session: %s", e)
            finally:
                self._session = None

    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        """Execute SQL via Snowpark, return query_ids per statement.

        Splits the merged query by semicolons and executes each statement
        individually to capture per-statement query IDs.

        Args:
            query: The SQL query string (may contain multiple statements
                   separated by semicolons).
            parameters: Optional parameters dict (currently unused, reserved
                        for future parameterized query support).

        Returns:
            A dict mapping node indices (as strings) to Snowflake query IDs.
            Example: {"0": "01b2c3d4-...", "1": "01b2c3d5-..."}
        """
        self._ensure_session()

        # Split multi-statement query by semicolons, filter empty
        statements = [s.strip() for s in query.split(";") if s.strip()]

        query_ids = {}
        for idx, stmt in enumerate(statements):
            # Dialect sanitization: replace incompatible functions
            stmt = self._sanitize_snowflake_dialect(stmt)
            try:
                result = self._session.sql(stmt).collect()
                # Get the query ID from the session's last query
                query_id = self._get_last_query_id()
                query_ids[str(idx)] = query_id
                logger.debug("Statement %d executed, query_id=%s", idx, query_id)
            except KeyboardInterrupt:
                logger.error("Statement %d interrupted (worker shutdown)", idx)
                query_ids[str(idx)] = None
                raise
            except Exception as e:
                logger.error("Statement %d failed: %s", idx, e)
                # Store partial results and re-raise
                query_ids[str(idx)] = None
                raise

        return query_ids

    @staticmethod
    def _sanitize_snowflake_dialect(sql: str) -> str:
        """Replace non-Snowflake functions with Snowflake equivalents."""
        import re
        # INSTR(string, substring) → CHARINDEX(substring, string) — note arg swap
        sql = re.sub(
            r"\bINSTR\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)",
            r"CHARINDEX(\2, \1)",
            sql,
            flags=re.IGNORECASE,
        )
        # GROUP_CONCAT → LISTAGG
        sql = re.sub(r"\bGROUP_CONCAT\(", "LISTAGG(", sql, flags=re.IGNORECASE)
        return sql

    def validate_query(self, query: str) -> dict:
        """Validate a query without executing it using EXPLAIN.

        Args:
            query: The SQL query to validate.

        Returns:
            A dict with 'valid' (bool) and optionally 'error' (str) or
            'plan' (list of plan steps).
        """
        self._ensure_session()

        # Split multi-statement query, validate each
        statements = [s.strip() for s in query.split(";") if s.strip()]
        results = []

        for idx, stmt in enumerate(statements):
            try:
                explain_sql = f"EXPLAIN {stmt}"
                rows = self._session.sql(explain_sql).collect()
                results.append({
                    "statement_index": idx,
                    "valid": True,
                    "plan": [str(row) for row in rows],
                })
            except Exception as e:
                results.append({
                    "statement_index": idx,
                    "valid": False,
                    "error": str(e),
                })

        all_valid = all(r["valid"] for r in results)
        return {
            "valid": all_valid,
            "statements": results,
        }

    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        """Fetch limited result set with column metadata.

        Uses RESULT_SCAN to retrieve results from a previously executed query.

        Args:
            query_id: The Snowflake query ID to retrieve results for.
            node_id: The pipeline node ID (for context in the response).
            limit: Maximum number of rows to return (default 100).

        Returns:
            A dict containing 'columns', 'column_types', 'rows', and 'node_id'.
        """
        self._ensure_session()

        try:
            result_sql = f"SELECT * FROM TABLE(RESULT_SCAN('{query_id}')) LIMIT {limit}"
            df = self._session.sql(result_sql)

            # Get schema info
            schema = df.schema
            columns = [field.name for field in schema.fields]
            column_types = [str(field.datatype) for field in schema.fields]

            # Collect rows
            rows = df.collect()
            row_data = []
            for row in rows:
                row_dict = {}
                for col_name in columns:
                    value = row[col_name]
                    # Truncate long strings per requirement 7.6
                    if isinstance(value, str) and len(value) > 1000:
                        value = value[:1000] + "…"
                    row_dict[col_name] = value
                row_data.append(row_dict)

            return {
                "node_id": node_id,
                "columns": columns,
                "column_types": column_types,
                "rows": row_data,
                "row_count": len(row_data),
            }
        except Exception as e:
            logger.error("Failed to preview results for query_id=%s: %s", query_id, e)
            raise

    def get_execution_metrics(self, query_id: str) -> dict:
        """Query QUERY_HISTORY for execution metrics.

        Args:
            query_id: The Snowflake query ID to retrieve metrics for.

        Returns:
            A dict containing execution metrics: rows_produced, bytes_scanned,
            execution_time_ms, credits_used, partitions_scanned,
            partitions_total, bytes_spilled_to_local, bytes_spilled_to_remote.
        """
        self._ensure_session()

        metrics_sql = f"""
            SELECT
                QUERY_ID,
                ROWS_PRODUCED,
                BYTES_SCANNED,
                TOTAL_ELAPSED_TIME,
                EXECUTION_STATUS,
                START_TIME,
                END_TIME,
                WAREHOUSE_NAME
            FROM TABLE(INFORMATION_SCHEMA.QUERY_HISTORY())
            WHERE QUERY_ID = '{query_id}'
            LIMIT 1
        """

        try:
            rows = self._session.sql(metrics_sql).collect()
            if not rows:
                return {
                    "query_id": query_id,
                    "error": "No metrics found for query_id",
                }

            row = rows[0]
            return {
                "query_id": query_id,
                "rows_produced": row["ROWS_PRODUCED"],
                "bytes_scanned": row["BYTES_SCANNED"],
                "execution_time_ms": row["TOTAL_ELAPSED_TIME"],
                "credits_used": None,
                "partitions_scanned": None,
                "partitions_total": None,
                "bytes_spilled_to_local": None,
                "bytes_spilled_to_remote": None,
                "status": row["EXECUTION_STATUS"],
                "start_time": str(row["START_TIME"]) if row["START_TIME"] else None,
                "end_time": str(row["END_TIME"]) if row["END_TIME"] else None,
                "warehouse": row["WAREHOUSE_NAME"],
            }
        except Exception as e:
            logger.error("Failed to get metrics for query_id=%s: %s", query_id, e)
            raise

    def get_query_status(self, query_id: str) -> dict:
        """Poll query state from QUERY_HISTORY.

        Args:
            query_id: The Snowflake query ID to check status for.

        Returns:
            A dict with 'query_id', 'status', and 'error_message' (if failed).
        """
        self._ensure_session()

        status_sql = f"""
            SELECT
                QUERY_ID,
                EXECUTION_STATUS,
                ERROR_MESSAGE,
                START_TIME,
                END_TIME
            FROM TABLE(INFORMATION_SCHEMA.QUERY_HISTORY())
            WHERE QUERY_ID = '{query_id}'
            LIMIT 1
        """

        try:
            rows = self._session.sql(status_sql).collect()
            if not rows:
                return {
                    "query_id": query_id,
                    "status": "UNKNOWN",
                    "error_message": None,
                }

            row = rows[0]
            return {
                "query_id": query_id,
                "status": row["EXECUTION_STATUS"],
                "error_message": row["ERROR_MESSAGE"],
                "start_time": str(row["START_TIME"]) if row["START_TIME"] else None,
                "end_time": str(row["END_TIME"]) if row["END_TIME"] else None,
            }
        except Exception as e:
            logger.error("Failed to get status for query_id=%s: %s", query_id, e)
            raise

    def cancel_query(self, query_id: str) -> bool:
        """Cancel a running query via the Snowflake SDK.

        Args:
            query_id: The Snowflake query ID to cancel.

        Returns:
            True if cancellation was successfully submitted, False otherwise.
        """
        self._ensure_session()

        try:
            cancel_sql = f"SELECT SYSTEM$CANCEL_QUERY('{query_id}')"
            self._session.sql(cancel_sql).collect()
            logger.info("Cancel submitted for query_id=%s", query_id)
            return True
        except Exception as e:
            logger.error("Failed to cancel query_id=%s: %s", query_id, e)
            return False

    # ─── Run-Level Query Cancellation ────────────────────────────────────────

    def supports_query_cancellation(self) -> bool:
        return True

    def tag_session(self, run_id: str) -> None:
        """Attach a QUERY_TAG to this session so QUERY_HISTORY can filter by run.

        The tag format is 'dataagentx_run_<first16chars_of_run_id>'.
        Non-fatal if the ALTER SESSION fails (e.g. insufficient privilege).
        """
        if not self._session or not run_id:
            return
        tag = f"dataagentx_run_{run_id[:16]}"
        try:
            self._session.sql(f"ALTER SESSION SET QUERY_TAG = '{tag}'").collect()
            logger.debug("Snowflake session tagged with QUERY_TAG=%s", tag)
        except Exception as e:
            logger.warning("Could not set QUERY_TAG on Snowflake session: %s", e)

    def cancel_run_queries(
        self,
        run_id: str,
        config: dict,
        session_ids: list[str] | None = None,
    ) -> list[str]:
        """Cancel all in-flight Snowflake queries for the given pipeline run.

        Opens a SEPARATE Snowflake connection so the cancellation is never
        blocked by the running query held in the component's session.

        Strategy (in priority order):
        1. session_ids provided → SYSTEM$CANCEL_ALL_QUERIES(session_id) per session.
           Instant — no QUERY_HISTORY latency.
        2. Fallback → query INFORMATION_SCHEMA.QUERY_HISTORY for RUNNING queries
           with the run's QUERY_TAG and cancel each via SYSTEM$CANCEL_QUERY.

        Args:
            run_id:      Pipeline run ID (used as QUERY_TAG prefix in fallback).
            config:      Raw connection credentials for the cancellation session.
            session_ids: Snowflake session IDs stored in TransferRun.metrics when
                         each component's session was created. Prefer this path.

        Returns:
            List of cancelled session/query IDs (for logging).
        """
        cancelled: list[str] = []

        # Strip internal metadata keys so they don't pollute the cancel session.
        clean_config = {k: v for k, v in config.items() if not k.startswith("_")}
        cancel_provider = SnowflakeRuntimeProvider(clean_config)
        try:
            cancel_provider.create_session(clean_config)

            if session_ids:
                # ── Path 1: SYSTEM$CANCEL_ALL_QUERIES — instant ──────────────
                for sid in session_ids:
                    # Validate: Snowflake session IDs are always numeric integers.
                    if not str(sid).strip().isdigit():
                        logger.warning(
                            "cancel_run_queries: ignoring non-numeric session_id %r "
                            "for run %s",
                            sid, run_id[:8],
                        )
                        continue
                    try:
                        cancel_provider._session.sql(
                            f"SELECT SYSTEM$CANCEL_ALL_QUERIES({int(sid)})"
                        ).collect()
                        cancelled.append(sid)
                        logger.info(
                            "Cancelled all queries in Snowflake session %s for run %s",
                            sid, run_id[:8],
                        )
                    except Exception as e:
                        logger.warning(
                            "Failed to cancel session %s for run %s: %s",
                            sid, run_id[:8], e,
                        )
            else:
                # ── Path 2: QUERY_HISTORY fallback ───────────────────────────
                run_tag = f"dataagentx_run_{run_id[:16]}"
                find_sql = f"""
                    SELECT QUERY_ID
                    FROM TABLE(INFORMATION_SCHEMA.QUERY_HISTORY())
                    WHERE EXECUTION_STATUS = 'RUNNING'
                      AND QUERY_TAG = '{run_tag}'
                      AND START_TIME > DATEADD('minutes', -60, CURRENT_TIMESTAMP)
                """
                try:
                    rows = cancel_provider._session.sql(find_sql).collect()
                except Exception as e:
                    logger.warning(
                        "cancel_run_queries: QUERY_HISTORY lookup failed for run %s: %s",
                        run_id[:8], e,
                    )
                    rows = []

                for row in rows:
                    qid = row["QUERY_ID"]
                    try:
                        cancel_provider._session.sql(
                            f"SELECT SYSTEM$CANCEL_QUERY('{qid}')"
                        ).collect()
                        cancelled.append(qid)
                        logger.info(
                            "Cancelled Snowflake query %s for run %s", qid, run_id[:8]
                        )
                    except Exception as e:
                        logger.warning(
                            "Failed to cancel query %s for run %s: %s",
                            qid, run_id[:8], e,
                        )

        except Exception as e:
            logger.error(
                "cancel_run_queries: failed to open cancellation session for run %s: %s",
                run_id[:8], e,
            )
        finally:
            cancel_provider.close_session()

        return cancelled

    def validate_connection(self) -> bool:
        """Test connectivity by executing a simple query.

        Returns:
            True if the connection is valid, False otherwise.
        """
        self._ensure_session()

        try:
            result = self._session.sql("SELECT 1 AS connection_test").collect()
            return len(result) > 0
        except Exception as e:
            logger.error("Connection validation failed: %s", e)
            return False

    def discover_schema(
        self,
        level: str,
        database: str | None = None,
        schema: str | None = None,
        table: str | None = None,
    ) -> dict:
        """Introspect runtime metadata catalog at the specified level.

        Uses SHOW DATABASES/SCHEMAS/TABLES and DESCRIBE TABLE commands.

        Args:
            level: One of 'databases', 'schemas', 'tables', 'table_details'.
            database: Required for schemas, tables, and table_details levels.
            schema: Required for tables and table_details levels.
            table: Required for table_details level.

        Returns:
            A dict containing the discovered metadata at the requested level.

        Raises:
            ValueError: If required parameters are missing for the level.
        """
        self._ensure_session()

        if level == "databases":
            return self._discover_databases()
        elif level == "schemas":
            if not database:
                raise ValueError("Parameter 'database' is required for level 'schemas'")
            return self._discover_schemas(database)
        elif level == "tables":
            if not database:
                raise ValueError("Parameter 'database' is required for level 'tables'")
            if not schema:
                raise ValueError("Parameter 'schema' is required for level 'tables'")
            return self._discover_tables(database, schema)
        elif level == "table_details":
            if not database:
                raise ValueError("Parameter 'database' is required for level 'table_details'")
            if not schema:
                raise ValueError("Parameter 'schema' is required for level 'table_details'")
            if not table:
                raise ValueError("Parameter 'table' is required for level 'table_details'")
            return self._discover_table_details(database, schema, table)
        else:
            raise ValueError(
                f"Invalid level '{level}'. Must be one of: databases, schemas, tables, table_details"
            )

    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        """Generate and execute DDL SQL.

        Args:
            operation: One of 'create', 'alter', 'drop'.
            target: One of 'database', 'schema', 'table'.
            definition: DDL specification dict with target-specific fields.

        Returns:
            A dict with 'status', 'sql', and optional metadata.
        """
        self._ensure_session()

        # Generate the DDL SQL
        sql = self._generate_ddl_sql(operation, target, definition)

        # Check for dry_run
        if definition.get("dry_run"):
            return {
                "status": "dry_run",
                "sql": sql,
                "operation": operation,
                "target": target,
            }

        try:
            self._session.sql(sql).collect()
            return {
                "status": "success",
                "sql": sql,
                "operation": operation,
                "target": target,
            }
        except Exception as e:
            logger.error("DDL execution failed: %s", e)
            return {
                "status": "failed",
                "sql": sql,
                "operation": operation,
                "target": target,
                "error": str(e),
            }

    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        """Async generator polling query history for state transitions.

        Polls Snowflake QUERY_HISTORY for each query_id and yields log
        entries when state transitions are detected.

        Args:
            query_ids: Dict mapping node_id to query_id.

        Yields:
            Log entry dicts with query_id, node_id, timestamp, and state.
        """
        # Track last known state for each query
        last_states: dict[str, str] = {}
        terminal_states = {"SUCCESS", "FAILED_WITH_ERROR", "FAILED", "CANCELLED"}
        poll_interval = 2.0  # seconds

        while True:
            all_terminal = True

            for node_id, query_id in query_ids.items():
                if not query_id:
                    continue

                try:
                    status_info = self.get_query_status(query_id)
                    current_state = status_info.get("status", "UNKNOWN")

                    # Emit log entry on state change
                    if current_state != last_states.get(node_id):
                        last_states[node_id] = current_state
                        yield {
                            "query_id": query_id,
                            "node_id": node_id,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                            "state": current_state,
                            "error_message": status_info.get("error_message"),
                        }

                    if current_state not in terminal_states:
                        all_terminal = False
                except Exception as e:
                    logger.warning(
                        "Error polling status for node=%s, query_id=%s: %s",
                        node_id, query_id, e,
                    )
                    all_terminal = False

            if all_terminal:
                break

            await asyncio.sleep(poll_interval)

    def retry_query(self, query_id: str, node_id: str) -> dict:
        """Re-submit SQL for a failed node.

        Retrieves the original SQL from QUERY_HISTORY and re-executes it.

        Args:
            query_id: The original failed query ID.
            node_id: The pipeline node ID.

        Returns:
            A dict with 'node_id', 'new_query_id', and 'status'.
        """
        self._ensure_session()

        # Get the original SQL from query history
        sql_lookup = f"""
            SELECT QUERY_TEXT
            FROM TABLE(INFORMATION_SCHEMA.QUERY_HISTORY())
            WHERE QUERY_ID = '{query_id}'
            LIMIT 1
        """

        try:
            rows = self._session.sql(sql_lookup).collect()
            if not rows:
                return {
                    "node_id": node_id,
                    "new_query_id": None,
                    "status": "failed",
                    "error": f"Original query not found: {query_id}",
                }

            original_sql = rows[0]["QUERY_TEXT"]

            # Re-execute the query
            self._session.sql(original_sql).collect()
            new_query_id = self._get_last_query_id()

            return {
                "node_id": node_id,
                "new_query_id": new_query_id,
                "status": "submitted",
                "original_query_id": query_id,
            }
        except Exception as e:
            logger.error("Retry failed for query_id=%s, node=%s: %s", query_id, node_id, e)
            return {
                "node_id": node_id,
                "new_query_id": None,
                "status": "failed",
                "error": str(e),
                "original_query_id": query_id,
            }

    def classify_error(self, error: Exception) -> str:
        """Map Snowflake error codes to transient/permanent/timeout.

        Args:
            error: The exception to classify.

        Returns:
            One of 'transient', 'permanent', or 'timeout'.
        """
        code = self._extract_error_code(error)

        if code in PERMANENT_CODES:
            return "permanent"
        if code in TIMEOUT_CODES:
            return "timeout"
        # Default to transient (covers known transient codes and unrecognized codes)
        return "transient"

    def get_status(self) -> dict:
        """Return provider status information.

        Returns:
            A dict with 'provider', 'connected', 'account', and 'session_active'.
        """
        connected = False
        if self._session is not None:
            try:
                self._session.sql("SELECT 1").collect()
                connected = True
            except Exception:
                connected = False

        return {
            "provider": "snowflake",
            "connected": connected,
            "account": self.config.get("account"),
            "session_active": self._session is not None,
        }

    # ─── Staging Methods (for batch extraction) ───────────────────────────────

    def ensure_staging_area(self, stage_name: str, file_format: str = "PARQUET") -> dict:
        """Create Snowflake internal stage if it doesn't exist."""
        self._ensure_session()
        clean_name = stage_name.lstrip("@")
        try:
            self._session.sql(
                f"CREATE STAGE IF NOT EXISTS {clean_name} "
                f"FILE_FORMAT = (TYPE = '{file_format}')"
            ).collect()
            return {"status": "ok", "stage_name": stage_name}
        except Exception as e:
            logger.warning("Could not ensure stage %s: %s", stage_name, e)
            return {"status": "warning", "stage_name": stage_name, "error": str(e)}

    def stage_file(
        self,
        local_path: str,
        stage_name: str,
        overwrite: bool = True,
    ) -> dict:
        """Upload a local file to a Snowflake internal stage via PUT.

        Args:
            local_path: Absolute path to the local file.
            stage_name: Stage reference (e.g., "@my_stage" or "my_stage").
            overwrite: Whether to overwrite existing files.

        Returns:
            dict with status, stage, and file info.
        """
        self._ensure_session()

        # Normalize stage name (ensure @ prefix)
        if not stage_name.startswith("@"):
            stage_name = f"@{stage_name}"

        overwrite_clause = "OVERWRITE=TRUE" if overwrite else ""
        put_sql = (
            f"PUT file://{local_path} {stage_name} "
            f"AUTO_COMPRESS=TRUE {overwrite_clause}"
        ).strip()

        try:
            self._session.sql(put_sql).collect()
            logger.info("Staged file %s to %s", local_path, stage_name)
            return {
                "status": "staged",
                "stage": stage_name,
                "file": local_path,
            }
        except Exception as e:
            logger.error("Failed to stage file %s: %s", local_path, e)
            raise

    def load_from_stage(
        self,
        stage_name: str,
        target_table: str,
        file_format: dict,
        options: dict | None = None,
    ) -> dict:
        """Load staged files into a Snowflake table via COPY INTO.

        Handles column mappings, error reporting, and partial load detection.
        This is the single source of truth for Snowflake COPY INTO logic.

        Args:
            stage_name: Stage reference (e.g., "@my_stage" or "my_stage").
            target_table: Fully qualified table name (e.g., "RAW.customers").
            file_format: Format spec, e.g. {"type": "PARQUET"}.
            options: Additional COPY options:
                - column_mappings: list[dict] with sourceColumn/destinationColumn/targetColumn
                - on_error: "CONTINUE" | "ABORT_STATEMENT" (default: CONTINUE)
                - force: bool
                - pattern: file glob pattern

        Returns:
            dict with status, target, rows_loaded, rows_parsed, errors_seen,
            failed_files, details.
        """
        self._ensure_session()

        if not stage_name.startswith("@"):
            stage_name = f"@{stage_name}"

        fmt_type = file_format.get("type", "PARQUET")
        options = options or {}
        column_mappings = options.get("column_mappings", [])
        on_error = options.get("on_error", "CONTINUE")

        # Quote each part of the fully-qualified table name to preserve case
        def _quote_table_ref(table_ref: str) -> str:
            parts = table_ref.split(".")
            return ".".join(f'"{p}"' if not p.startswith('"') else p for p in parts)

        quoted_target = _quote_table_ref(target_table)

        # Filter to only active mappings
        active_mappings = [m for m in column_mappings if m.get("mapped", True)]

        if active_mappings:
            # Use COPY INTO with column mapping via SELECT from stage
            def _get_target_col(m: dict) -> str:
                return m.get("destinationColumn") or m.get("targetColumn") or ""

            target_cols = ", ".join(
                f'"{_get_target_col(m)}"' for m in active_mappings
                if _get_target_col(m)
            )
            # For Parquet: $1:"col_name" accesses the column as VARIANT.
            # Snowflake auto-converts VARIANT to the target column type.
            # If data types are incompatible, ABORT_STATEMENT stops the pipeline
            # with a clear error instead of silently loading NULLs.
            source_exprs = ", ".join(
                f'$1:"{m["sourceColumn"]}"' for m in active_mappings
                if _get_target_col(m)
            )

            if target_cols and source_exprs:
                copy_sql = (
                    f"COPY INTO {quoted_target} ({target_cols}) "
                    f"FROM (SELECT {source_exprs} FROM {stage_name}) "
                    f"FILE_FORMAT=(TYPE='{fmt_type}') "
                    f"ON_ERROR='ABORT_STATEMENT'"
                )
            else:
                # Fallback if no valid mappings resolved
                copy_sql = (
                    f"COPY INTO {quoted_target} FROM {stage_name} "
                    f"FILE_FORMAT=(TYPE='{fmt_type}') "
                    f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                    f"ON_ERROR='{on_error}'"
                )
        else:
            # No mappings — use MATCH_BY_COLUMN_NAME
            copy_sql = (
                f"COPY INTO {quoted_target} FROM {stage_name} "
                f"FILE_FORMAT=(TYPE='{fmt_type}') "
                f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                f"ON_ERROR='{on_error}'"
            )

        # Additional options
        if options.get("force"):
            copy_sql += " FORCE=TRUE"
        if options.get("pattern"):
            copy_sql += f" PATTERN='{options['pattern']}'"

        try:
            logger.info("COPY INTO SQL:\n%s", copy_sql)
            result = self._session.sql(copy_sql).collect()
            logger.info("COPY INTO %s from %s executed", target_table, stage_name)

            # Parse COPY INTO result rows
            actual_rows_loaded = 0
            total_rows_parsed = 0
            total_errors_seen = 0
            failed_files: list[dict] = []

            for row in result:
                try:
                    if hasattr(row, "asDict"):
                        row_dict = row.asDict()
                    elif hasattr(row, "as_dict"):
                        row_dict = row.as_dict()
                    else:
                        row_dict = row.__dict__
                except Exception:
                    row_dict = {}

                row_lower = {k.lower(): v for k, v in row_dict.items()}
                rows_loaded_val = int(row_lower.get("rows_loaded", 0) or 0)
                rows_parsed_val = int(row_lower.get("rows_parsed", 0) or 0)
                errors_seen_val = int(row_lower.get("errors_seen", 0) or 0)
                status_val = str(row_lower.get("status", "")).upper()
                first_error = row_lower.get("first_error", None)
                file_name = row_lower.get("file", "unknown")

                actual_rows_loaded += rows_loaded_val
                total_rows_parsed += rows_parsed_val
                total_errors_seen += errors_seen_val

                if status_val == "LOAD_FAILED" or errors_seen_val > 0:
                    failed_files.append({
                        "file": file_name,
                        "status": status_val,
                        "rows_parsed": rows_parsed_val,
                        "rows_loaded": rows_loaded_val,
                        "errors_seen": errors_seen_val,
                        "first_error": first_error,
                    })

            # Determine overall status
            if actual_rows_loaded == 0 and total_rows_parsed > 0:
                status = "failed"
            elif total_errors_seen > 0:
                status = "partial"
            else:
                status = "success"

            return {
                "status": status,
                "target": target_table,
                "stage": stage_name,
                "rows_loaded": actual_rows_loaded,
                "rows_parsed": total_rows_parsed,
                "errors_seen": total_errors_seen,
                "failed_files": failed_files,
                "details": [str(row) for row in result] if result else [],
            }
        except Exception as e:
            logger.error("Failed to load from %s into %s: %s", stage_name, target_table, e)
            return {
                "status": "failed",
                "target": target_table,
                "stage": stage_name,
                "rows_loaded": 0,
                "error": str(e),
            }

    def cleanup_stage(
        self,
        stage_name: str,
        pattern: str = "*",
    ) -> dict:
        """Remove files from a Snowflake stage after successful load.

        Args:
            stage_name: Stage reference.
            pattern: Glob pattern for files to remove.

        Returns:
            dict with status and stage info.
        """
        self._ensure_session()

        if not stage_name.startswith("@"):
            stage_name = f"@{stage_name}"

        # Build REMOVE path
        remove_path = stage_name
        if pattern and pattern != "*":
            remove_path = f"{stage_name}/{pattern}"

        try:
            self._session.sql(f"REMOVE {remove_path}").collect()
            logger.info("Cleaned stage %s (pattern=%s)", stage_name, pattern)
            return {
                "status": "cleaned",
                "stage": stage_name,
                "pattern": pattern,
            }
        except Exception as e:
            logger.warning("Failed to clean stage %s: %s", stage_name, e)
            return {
                "status": "cleanup_failed",
                "stage": stage_name,
                "error": str(e),
            }

    # ─── Component Orchestration Methods ──────────────────────────────────────

    def create_staging_table(
        self,
        staging_table_name: str,
        select_sql: str,
    ) -> dict[str, Any]:
        """Create a Snowflake TABLE from a SELECT statement.
        
        Uses a regular table (not TEMPORARY) in the session's current schema
        so it's accessible across sessions. Qualified with the configured
        database/schema to avoid context-dependent resolution.
        Cleaned up after pipeline completes via drop_staging_table().
        """
        self._ensure_session()

        # Fully qualify with the session's database/schema to ensure
        # other sessions can find it regardless of their context
        db = self.config.get("database", "")
        schema = self.config.get("schema", "PUBLIC")
        if db and schema:
            qualified_name = f'{self.quote_identifier(db)}.{self.quote_identifier(schema)}.{self.quote_identifier(staging_table_name)}'
        elif schema:
            qualified_name = f'{self.quote_identifier(schema)}.{self.quote_identifier(staging_table_name)}'
        else:
            qualified_name = self.quote_identifier(staging_table_name)

        sql = f"CREATE OR REPLACE TABLE {qualified_name} AS {select_sql}"
        try:
            self._session.sql(sql).collect()
            count_result = self._session.sql(f"SELECT COUNT(*) AS cnt FROM {qualified_name}").collect()
            row_count = int(count_result[0][0]) if count_result else 0
            logger.info("Created staging table %s (%d rows)", qualified_name, row_count)
            return {"status": "ok", "table_name": qualified_name, "row_count": row_count}
        except Exception as e:
            logger.error("Failed to create staging table %s: %s", qualified_name, e)
            raise

    def drop_staging_table(self, staging_table_name: str) -> None:
        """Drop a Snowflake temporary staging table."""
        self._ensure_session()
        quoted_name = self.quote_identifier(staging_table_name)
        try:
            self._session.sql(f"DROP TABLE IF EXISTS {quoted_name}").collect()
            logger.info("Dropped staging table %s", staging_table_name)
        except Exception as e:
            logger.warning("Failed to drop staging table %s: %s", staging_table_name, e)

    def insert_into_table(
        self,
        target_table: str,
        select_sql: str,
        target_columns: list[str] | None = None,
        write_mode: str = "append",
    ) -> dict[str, Any]:
        """
        Insert into a Snowflake table from a SELECT statement.

        Handles write modes:
        - "append": INSERT INTO target SELECT ...
        - "overwrite": CREATE OR REPLACE TABLE target AS SELECT ...
        - "truncate": TRUNCATE + INSERT
        """
        self._ensure_session()

        if write_mode == "overwrite":
            sql = f"CREATE OR REPLACE TABLE {target_table} AS {select_sql}"
        elif write_mode == "truncate":
            self._session.sql(f"TRUNCATE TABLE IF EXISTS {target_table}").collect()
            if target_columns:
                cols = ", ".join(target_columns)
                sql = f"INSERT INTO {target_table} ({cols}) {select_sql}"
            else:
                sql = f"INSERT INTO {target_table} {select_sql}"
        else:
            # append
            if target_columns:
                cols = ", ".join(target_columns)
                sql = f"INSERT INTO {target_table} ({cols}) {select_sql}"
            else:
                sql = f"INSERT INTO {target_table} {select_sql}"

        try:
            self._session.sql(sql).collect()
            logger.info("insert_into_table: %s (mode=%s) executed", target_table, write_mode)
            return {"status": "ok", "rows_affected": 0}  # Snowflake doesn't easily return affected rows here
        except Exception as e:
            logger.error("insert_into_table failed for %s: %s", target_table, e)
            raise

    def recreate_table_from_parquet(
        self,
        target_table: str,
        parquet_path: str,
        stage_name: str,
    ) -> dict[str, Any]:
        """
        Drop and recreate a Snowflake table from parquet schema, then COPY INTO.

        Infers column types from the parquet file and creates the table with
        appropriate Snowflake types.
        """
        import polars as pl

        self._ensure_session()

        df_schema = pl.read_parquet_schema(parquet_path)

        type_map = {
            pl.Int8: "NUMBER", pl.Int16: "NUMBER", pl.Int32: "NUMBER",
            pl.Int64: "NUMBER", pl.UInt8: "NUMBER", pl.UInt16: "NUMBER",
            pl.UInt32: "NUMBER", pl.UInt64: "NUMBER",
            pl.Float32: "FLOAT", pl.Float64: "FLOAT",
            pl.Boolean: "BOOLEAN",
            pl.Date: "DATE",
            pl.Datetime: "TIMESTAMP_NTZ", pl.Duration: "VARCHAR",
            pl.Time: "TIME",
            pl.Utf8: "VARCHAR", pl.String: "VARCHAR",
            pl.Binary: "BINARY",
        }

        col_defs = []
        for col_name, col_type in df_schema.items():
            sf_type = type_map.get(col_type, "VARCHAR")
            col_defs.append(f'{self.quote_identifier(col_name)} {sf_type}')

        self._session.sql(f"DROP TABLE IF EXISTS {target_table}").collect()
        create_sql = f"CREATE TABLE {target_table} ({', '.join(col_defs)})"
        self._session.sql(create_sql).collect()

        logger.info("recreate_table_from_parquet: created %s (%d cols)", target_table, len(col_defs))

        if not stage_name.startswith("@"):
            stage_name = f"@{stage_name}"

        copy_sql = (
            f"COPY INTO {target_table} FROM {stage_name} "
            f"FILE_FORMAT=(TYPE='PARQUET') "
            f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
            f"ON_ERROR='ABORT_STATEMENT'"
        )
        self._session.sql(copy_sql).collect()
        logger.info("recreate_table_from_parquet: loaded data into %s", target_table)

        return {"status": "ok", "rows_loaded": 0, "columns_created": len(col_defs)}

    def build_create_table_ddl(self, config: dict[str, Any]) -> str:
        """Generate Snowflake-specific CREATE TABLE DDL from config."""
        database = config.get("database", "")
        schema = config.get("schema", "")
        table_name = config.get("table_name") or config.get("tableName", "")
        columns = config.get("columns") or config.get("create_table_columns") or config.get("createTableColumns") or []
        if_not_exists = config.get("if_not_exists") if config.get("if_not_exists") is not None else config.get("ifNotExists", True)
        table_type = config.get("table_type") or config.get("tableType", "permanent")
        clustering_keys = config.get("clustering_keys") or config.get("clusteringKeys", "")
        primary_keys = config.get("primary_keys") or config.get("primaryKeys", "")
        comment = config.get("comment", "")
        data_retention = config.get("data_retention") or config.get("dataRetention")
        ddl_collation = config.get("ddl_collation") or config.get("ddlCollation", "")
        masking_policy = config.get("masking_policy") or config.get("maskingPolicy", "")

        # Build fully qualified table name
        parts = [p for p in (database, schema, table_name) if p]
        full_table_name = ".".join(self.quote_identifier(p) for p in parts)

        # Create method (CREATE, CREATE OR REPLACE, CREATE IF NOT EXISTS)
        create_method = config.get("create_method") or config.get("createMethod", "")
        create_prefix = "CREATE"
        if create_method == "create_or_replace":
            create_prefix = "CREATE OR REPLACE"

        # Table type modifier
        type_modifier = ""
        if table_type == "temporary":
            type_modifier = "TEMPORARY "
        elif table_type == "transient":
            type_modifier = "TRANSIENT "

        ine_clause = ""
        if if_not_exists and create_method != "create_or_replace":
            ine_clause = "IF NOT EXISTS "

        # Column definitions
        col_lines = []
        for col in columns:
            name = col.get("name", "")
            if not name:
                continue
            col_type = col.get("type") or col.get("data_type", "VARCHAR")

            size = col.get("size", "")
            precision = col.get("precision", "")
            if size and precision:
                col_type = f"{col_type}({size}, {precision})"
            elif size:
                col_type = f"{col_type}({size})"

            parts_col = [f"  {self.quote_identifier(name)} {col_type}"]

            not_null = col.get("notNull") or col.get("not_null", False)
            nullable = col.get("nullable", True)
            if not_null or not nullable:
                parts_col.append("NOT NULL")

            default_val = col.get("defaultValue") or col.get("default_value", "")
            if default_val:
                parts_col.append(f"DEFAULT {default_val}")

            unique = col.get("unique", False)
            if unique:
                parts_col.append("UNIQUE")

            col_comment = col.get("comment") or col.get("description", "")
            if col_comment:
                safe_comment = col_comment.replace("'", "''")
                parts_col.append(f"COMMENT '{safe_comment}'")

            col_mask = col.get("maskingPolicy") or col.get("masking_policy", "")
            if col_mask and col_mask.lower() not in ("", "none"):
                if database and schema:
                    qualified_policy = f'{self.quote_identifier(database)}.{self.quote_identifier(schema)}.{self.quote_identifier(col_mask)}'
                elif schema:
                    qualified_policy = f'{self.quote_identifier(schema)}.{self.quote_identifier(col_mask)}'
                else:
                    qualified_policy = self.quote_identifier(col_mask)
                parts_col.append(f"WITH MASKING POLICY {qualified_policy}")
            elif masking_policy and masking_policy.lower() not in ("", "none"):
                # Table-level masking policy applies to all columns
                if database and schema:
                    qualified_policy = f'{self.quote_identifier(database)}.{self.quote_identifier(schema)}.{self.quote_identifier(masking_policy)}'
                elif schema:
                    qualified_policy = f'{self.quote_identifier(schema)}.{self.quote_identifier(masking_policy)}'
                else:
                    qualified_policy = self.quote_identifier(masking_policy)
                parts_col.append(f"WITH MASKING POLICY {qualified_policy}")

            col_lines.append(" ".join(parts_col))

        column_defs = ",\n".join(col_lines) if col_lines else "  -- no columns defined"

        pk_clause = ""
        if primary_keys:
            pk_parts = [self.quote_identifier(k.strip()) for k in primary_keys.split(",") if k.strip()]
            pk_clause = f",\n  PRIMARY KEY ({', '.join(pk_parts)})"

        stmt_parts = [f"{create_prefix} {type_modifier}TABLE {ine_clause}{full_table_name} (\n{column_defs}{pk_clause}\n)"]

        if clustering_keys:
            ck_parts = [self.quote_identifier(k.strip()) for k in clustering_keys.split(",") if k.strip()]
            stmt_parts.append(f"CLUSTER BY ({', '.join(ck_parts)})")
        if ddl_collation:
            safe_collation = ddl_collation.replace("'", "''")
            stmt_parts.append(f"DEFAULT_DDL_COLLATION = '{safe_collation}'")
        if data_retention:
            # Transient/temporary tables only support 0 or 1 days retention
            retention_val = int(data_retention)
            if table_type in ("transient", "temporary") and retention_val > 1:
                retention_val = 1
            stmt_parts.append(f"DATA_RETENTION_TIME_IN_DAYS = {retention_val}")
        if comment:
            safe_comment = comment.replace("'", "''")
            stmt_parts.append(f"COMMENT = '{safe_comment}'")

        return "\n".join(stmt_parts) + ";"

    # ─── Python/DataFrame Execution ───────────────────────────────────────────

    def get_python_execution_context(self) -> dict[str, Any]:
        """Return Snowpark-specific globals for Python node execution.

        Provides: session, F (functions module), and common function shortcuts.
        """
        self._ensure_session()
        import snowflake.snowpark.functions as _spF

        return {
            "session": self._session,
            "F": _spF,
            "lit": _spF.lit,
            "col": _spF.col,
            "when": _spF.when,
            "sum_": _spF.sum,
            "avg_": _spF.avg,
            "count": _spF.count,
            "max_": _spF.max,
            "min_": _spF.min,
        }

    def write_dataframe_to_table(
        self,
        df: Any,
        target_table: str,
        mode: str = "overwrite",
    ) -> dict:
        """Write a Snowpark DataFrame to a Snowflake table."""
        self._ensure_session()
        try:
            if mode == "append":
                df.write.mode("append").save_as_table(target_table)
            else:
                df.write.mode("overwrite").save_as_table(target_table)
            row_count = df.count()
            logger.info("Wrote %d rows to %s (mode=%s)", row_count, target_table, mode)
            return {"status": "success", "target_table": target_table, "rows_written": row_count}
        except Exception as e:
            logger.error("Failed to write DataFrame to %s: %s", target_table, e)
            raise

    def execute_scalar_query(self, sql: str) -> Any:
        """Execute SQL and return the first row's first column value."""
        self._ensure_session()
        rows = self._session.sql(sql).collect()
        if rows:
            return rows[0][0]
        return None

    def execute_query_to_rows(self, sql: str) -> list[dict[str, Any]]:
        """Execute SQL and return all rows as list of dicts."""
        self._ensure_session()
        rows = self._session.sql(sql).collect()
        result = []
        for row in rows:
            try:
                result.append(row.asDict())
            except Exception:
                try:
                    result.append(row.as_dict())
                except Exception:
                    try:
                        result.append(dict(zip(row.__fields__, row)))
                    except Exception:
                        result.append({str(i): v for i, v in enumerate(row)})
        return result

    # ─── Direct Load Support ──────────────────────────────────────────────────

    def supports_direct_load(self, source_type: str) -> bool:
        """Snowflake supports direct load from S3, GCS, and Azure Blob."""
        return source_type in ("s3", "gcs", "azure_blob")

    def direct_load_from_source(
        self,
        source_type: str,
        source_config: dict[str, Any],
        target_table: str,
        extraction_config: dict[str, Any],
    ) -> dict[str, Any]:
        """Load directly from external storage into Snowflake via COPY INTO.

        Bypasses the extract → Parquet → stage → COPY loop entirely.
        Snowflake reads from the external source natively.
        """
        self._ensure_session()

        def _quote_table_ref(table_ref: str) -> str:
            parts = table_ref.split(".")
            return ".".join(f'"{p}"' if not p.startswith('"') else p for p in parts)

        quoted_target = _quote_table_ref(target_table)

        if source_type == "s3":
            bucket = source_config.get("bucket", "")
            prefix = extraction_config.get("prefix", "")
            pattern = extraction_config.get("pattern", "")
            file_format = extraction_config.get("file_format", "parquet")
            aws_key = source_config.get("access_key_id", "")
            aws_secret = source_config.get("secret_access_key", "")

            s3_path = f"s3://{bucket}/{prefix}".rstrip("/") + "/"

            copy_sql = (
                f"COPY INTO {quoted_target} "
                f"FROM '{s3_path}' "
                f"CREDENTIALS=(AWS_KEY_ID='{aws_key}' AWS_SECRET_KEY='{aws_secret}') "
                f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                f"ON_ERROR='CONTINUE'"
            )
            if pattern:
                copy_sql += f" PATTERN='{pattern}'"

        elif source_type == "gcs":
            bucket = source_config.get("bucket", "")
            prefix = extraction_config.get("prefix", "")
            file_format = extraction_config.get("file_format", "parquet")
            gcs_path = f"gcs://{bucket}/{prefix}".rstrip("/") + "/"

            # GCS requires a storage integration (pre-configured in Snowflake)
            integration = source_config.get("storage_integration", "")
            copy_sql = (
                f"COPY INTO {quoted_target} "
                f"FROM '{gcs_path}' "
                f"STORAGE_INTEGRATION={integration} "
                f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                f"ON_ERROR='CONTINUE'"
            )

        elif source_type == "azure_blob":
            container = source_config.get("container", "")
            account = source_config.get("storage_account", "")
            prefix = extraction_config.get("prefix", "")
            file_format = extraction_config.get("file_format", "parquet")
            sas_token = source_config.get("sas_token", "")
            azure_path = f"azure://{account}.blob.core.windows.net/{container}/{prefix}".rstrip("/") + "/"

            copy_sql = (
                f"COPY INTO {quoted_target} "
                f"FROM '{azure_path}' "
                f"CREDENTIALS=(AZURE_SAS_TOKEN='{sas_token}') "
                f"FILE_FORMAT=(TYPE='{file_format.upper()}') "
                f"MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE "
                f"ON_ERROR='CONTINUE'"
            )
        else:
            return {"status": "failed", "error": f"Direct load not supported for source_type={source_type}"}

        try:
            result = self._session.sql(copy_sql).collect()
            logger.info("Direct load from %s into %s complete", source_type, target_table)

            # Parse result
            rows_loaded = 0
            for row in result:
                try:
                    row_dict = row.asDict() if hasattr(row, "asDict") else row.as_dict()
                    row_lower = {k.lower(): v for k, v in row_dict.items()}
                    rows_loaded += int(row_lower.get("rows_loaded", 0) or 0)
                except Exception:
                    pass

            return {
                "status": "success",
                "target_table": target_table,
                "rows_loaded": rows_loaded,
                "details": [str(r) for r in result],
            }
        except Exception as e:
            logger.error("Direct load from %s failed: %s", source_type, e)
            return {"status": "failed", "target_table": target_table, "error": str(e)}

    # ─── Stage/Storage Discovery ──────────────────────────────────────────────

    def list_stages(
        self,
        database: str | None = None,
        schema: str | None = None,
    ) -> list[dict[str, Any]]:
        """List Snowflake stages via SHOW STAGES."""
        self._ensure_session()

        if database and schema:
            show_sql = f'SHOW STAGES IN SCHEMA "{database}"."{schema}"'
        elif database:
            show_sql = f'SHOW STAGES IN DATABASE "{database}"'
        else:
            show_sql = "SHOW STAGES IN ACCOUNT"

        rows = self._session.sql(show_sql).collect()
        stages = []
        for row in rows:
            row_dict = row.asDict() if hasattr(row, "asDict") else {}
            stages.append({
                "name": row_dict.get("name") or "",
                "database_name": row_dict.get("database_name") or "",
                "schema_name": row_dict.get("schema_name") or "",
                "url": row_dict.get("url") or "",
                "stage_type": row_dict.get("type") or "",
                "cloud": row_dict.get("cloud") or "",
                "comment": row_dict.get("comment") or "",
            })
        return stages

    def infer_schema_from_stage(
        self,
        stage_name: str,
        file_format: str = "PARQUET",
        prefix: str = "",
        database: str | None = None,
        schema: str | None = None,
    ) -> dict[str, Any]:
        """Infer column schema from staged files using Snowflake INFER_SCHEMA."""
        self._ensure_session()
        import uuid as _uuid

        # Build stage location
        stage_name_quoted = f'"{stage_name}"' if not stage_name.startswith('"') else stage_name
        if database and schema:
            stage_location = f'@"{database}"."{schema}".{stage_name_quoted}'
        elif database:
            stage_location = f'@"{database}"."PUBLIC".{stage_name_quoted}'
        else:
            stage_location = f"@{stage_name_quoted}"

        if prefix:
            stage_location = f"{stage_location}/{prefix}"

        # Create temporary file format
        temp_format_name = f"INFER_TMP_{_uuid.uuid4().hex[:8].upper()}"
        create_fmt_sql = f"CREATE TEMPORARY FILE FORMAT {temp_format_name} TYPE = '{file_format}'"
        self._session.sql(create_fmt_sql).collect()

        # Run INFER_SCHEMA
        infer_sql = f"SELECT * FROM TABLE(INFER_SCHEMA(LOCATION => '{stage_location}', FILE_FORMAT => '{temp_format_name}'))"
        rows = self._session.sql(infer_sql).collect()

        columns = []
        for i, row in enumerate(rows):
            row_dict = row.asDict() if hasattr(row, "asDict") else {}
            columns.append({
                "name": row_dict.get("COLUMN_NAME") or row_dict.get("column_name") or f"col_{i}",
                "data_type": row_dict.get("TYPE") or row_dict.get("type") or "VARCHAR",
                "nullable": row_dict.get("NULLABLE") if row_dict.get("NULLABLE") is not None else True,
                "order": row_dict.get("ORDER_ID") or row_dict.get("order_id") or i,
            })

        # Get file count
        file_count = 0
        try:
            list_sql = f"LIST {stage_location}"
            list_rows = self._session.sql(list_sql).collect()
            file_count = len(list_rows)
        except Exception:
            pass

        return {"columns": columns, "file_count": file_count}

    # ─── Private Helper Methods ───────────────────────────────────────────

    def _ensure_session(self) -> None:
        """Ensure an active session exists, raise if not."""
        if self._session is None:
            raise RuntimeError(
                "No active Snowflake session. Call create_session() first."
            )

    def _get_last_query_id(self) -> str | None:
        """Retrieve the query ID of the last executed query.

        Uses the session's query history to get the most recent query ID.
        """
        try:
            rows = self._session.sql(
                "SELECT LAST_QUERY_ID() AS query_id"
            ).collect()
            if rows:
                return rows[0]["QUERY_ID"]
        except Exception as e:
            logger.warning("Could not retrieve last query ID: %s", e)
        return None

    def _extract_error_code(self, error: Exception) -> str:
        """Extract a Snowflake-style error code from an exception.

        Looks for a numeric 'errno' attribute first, then falls back to
        parsing the error message for a 6-digit code pattern.
        """
        # Check for errno attribute (Snowflake connector errors)
        errno = getattr(error, "errno", None)
        if errno is not None:
            try:
                return str(int(errno)).zfill(6)
            except (ValueError, TypeError):
                pass

        # Check for msg attribute with embedded code
        msg = getattr(error, "msg", None) or str(error)

        # Look for 6-digit numeric code pattern
        match = re.search(r"\b(\d{6})\b", msg)
        if match:
            return match.group(1)

        return ""

    def _discover_databases(self) -> dict:
        """List all accessible databases."""
        rows = self._session.sql("SHOW DATABASES").collect()
        databases = [row["name"] for row in rows]
        return {"level": "databases", "items": databases}

    def _discover_schemas(self, database: str) -> dict:
        """List all schemas in a database."""
        rows = self._session.sql(f"SHOW SCHEMAS IN DATABASE \"{database}\"").collect()
        schemas = [row["name"] for row in rows]
        return {"level": "schemas", "database": database, "items": schemas}

    def _discover_tables(self, database: str, schema: str) -> dict:
        """List all tables in a schema."""
        rows = self._session.sql(
            f"SHOW TABLES IN \"{database}\".\"{schema}\""
        ).collect()
        tables = [row["name"] for row in rows]
        return {"level": "tables", "database": database, "schema": schema, "items": tables}

    def _discover_table_details(self, database: str, schema: str, table: str) -> dict:
        """Get full table details including columns."""
        rows = self._session.sql(
            f"DESCRIBE TABLE \"{database}\".\"{schema}\".\"{table}\""
        ).collect()

        columns = []
        for row in rows:
            row_dict = row.asDict()
            columns.append({
                "name": row_dict.get("name", ""),
                "data_type": row_dict.get("type", ""),
                "nullable": row_dict.get("null?", "Y") == "Y",
                "primary_key": row_dict.get("primary key", "N") == "Y",
                "default": row_dict.get("default"),
                "comment": row_dict.get("comment"),
            })

        return {
            "level": "table_details",
            "database": database,
            "schema": schema,
            "table": table,
            "columns": columns,
        }

    def _generate_ddl_sql(self, operation: str, target: str, definition: dict) -> str:
        """Generate DDL SQL from operation, target, and definition.

        Args:
            operation: 'create', 'alter', or 'drop'.
            target: 'database', 'schema', or 'table'.
            definition: DDL specification.

        Returns:
            The generated SQL string.

        Raises:
            ValueError: If the operation/target combination is invalid.
        """
        if operation == "create":
            return self._generate_create_sql(target, definition)
        elif operation == "alter":
            return self._generate_alter_sql(target, definition)
        elif operation == "drop":
            return self._generate_drop_sql(target, definition)
        else:
            raise ValueError(f"Invalid operation '{operation}'. Must be: create, alter, drop")

    def _generate_create_sql(self, target: str, definition: dict) -> str:
        """Generate CREATE DDL SQL."""
        if target == "database":
            name = definition.get("database") or definition.get("name")
            return f'CREATE DATABASE IF NOT EXISTS "{name}"'
        elif target == "schema":
            db = definition.get("database", "")
            name = definition.get("schema") or definition.get("name")
            if db:
                return f'CREATE SCHEMA IF NOT EXISTS "{db}"."{name}"'
            return f'CREATE SCHEMA IF NOT EXISTS "{name}"'
        elif target == "table":
            db = definition.get("database", "")
            schema = definition.get("schema", "")
            table_name = definition.get("table_name")
            columns = definition.get("columns", [])
            table_type = definition.get("table_type", "permanent")
            if_not_exists = definition.get("if_not_exists", False)

            col_defs = []
            for col in columns:
                # Build data type with precision/scale (only for types that support it)
                data_type = col["data_type"]
                precision = col.get("precision")
                scale = col.get("scale")
                # Types that support precision/scale in Snowflake
                precision_types = {"NUMBER", "NUMERIC", "DECIMAL", "FLOAT", "DOUBLE", "VARCHAR", "CHAR", "STRING", "BINARY", "VARBINARY"}
                base_type_upper = data_type.upper().split("(")[0]  # Handle if type already has parens
                if precision and base_type_upper in precision_types:
                    data_type = f'{data_type}({precision}{f",{scale}" if scale else ""})'

                col_def = f'"{col["name"]}" {data_type}'
                if not col.get("nullable", True):
                    col_def += " NOT NULL"
                if col.get("default"):
                    col_def += f" DEFAULT {col['default']}"
                if col.get("unique"):
                    col_def += " UNIQUE"
                if col.get("masking_policy"):
                    mp_db = definition.get("database", "")
                    mp_schema = definition.get("schema", "")
                    mp_name = col["masking_policy"]
                    col_def += f' WITH MASKING POLICY "{mp_db}"."{mp_schema}"."{mp_name}"'
                elif definition.get("masking_policy"):
                    # Table-level masking policy applies to all columns
                    mp_db = definition.get("database", "")
                    mp_schema = definition.get("schema", "")
                    mp_name = definition["masking_policy"]
                    col_def += f' WITH MASKING POLICY "{mp_db}"."{mp_schema}"."{mp_name}"'
                col_defs.append(col_def)

            cols_sql = ", ".join(col_defs)

            # Build CREATE prefix
            create_prefix = "CREATE"
            create_method = definition.get("create_method") or definition.get("createMethod", "")
            if create_method == "create_or_replace":
                create_prefix = "CREATE OR REPLACE"
            table_type_clause = ""
            if table_type and table_type != "permanent":
                table_type_clause = f" {table_type.upper()}"
            if_not_exists_clause = ""
            if if_not_exists and create_method != "create_or_replace":
                if_not_exists_clause = " IF NOT EXISTS"

            fqn = self._build_fqn(db, schema, table_name)
            sql = f"{create_prefix}{table_type_clause} TABLE{if_not_exists_clause} {fqn} ({cols_sql}"

            # Primary key constraint — quote column names to match column definitions
            primary_keys = definition.get("primary_keys", "")
            if primary_keys:
                pk_cols = ", ".join(f'"{pk.strip()}"' for pk in primary_keys.split(","))
                sql += f", PRIMARY KEY ({pk_cols})"
            sql += ")"

            # Table-level options
            clustering_keys = definition.get("clustering_keys", "")
            if clustering_keys:
                ck_cols = ", ".join(f'"{ck.strip()}"' for ck in clustering_keys.split(","))
                sql += f" CLUSTER BY ({ck_cols})"
            data_retention = definition.get("data_retention")
            if data_retention is not None:
                # Transient/temporary tables only support 0 or 1 days retention
                retention_val = int(data_retention)
                if table_type in ("transient", "temporary") and retention_val > 1:
                    retention_val = 1
                sql += f" DATA_RETENTION_TIME_IN_DAYS = {retention_val}"
            comment = definition.get("comment", "")
            if comment:
                sql += f" COMMENT = '{comment.replace(chr(39), chr(39)+chr(39))}'"
            # masking_policy is applied at column level (not table level)
            # — handled in the column loop above

            return sql
        else:
            raise ValueError(f"Invalid target '{target}' for CREATE")

    def _generate_alter_sql(self, target: str, definition: dict) -> str:
        """Generate ALTER DDL SQL."""
        if target != "table":
            raise ValueError(f"ALTER is only supported for 'table', got '{target}'")

        db = definition.get("database", "")
        schema = definition.get("schema", "")
        table_name = definition.get("table_name")
        alterations = definition.get("alterations", [])

        fqn = self._build_fqn(db, schema, table_name)
        alter_clauses = []

        for alt in alterations:
            alt_type = alt.get("type")
            if alt_type == "add_column":
                col_def = f'"{alt["name"]}" {alt["data_type"]}'
                if not alt.get("nullable", True):
                    col_def += " NOT NULL"
                alter_clauses.append(f"ADD COLUMN {col_def}")
            elif alt_type == "drop_column":
                alter_clauses.append(f'DROP COLUMN "{alt["name"]}"')
            elif alt_type == "rename_column":
                alter_clauses.append(
                    f'RENAME COLUMN "{alt["old_name"]}" TO "{alt["new_name"]}"'
                )
            elif alt_type == "modify_column":
                col_def = f'"{alt["name"]}" {alt["data_type"]}'
                alter_clauses.append(f"MODIFY COLUMN {col_def}")

        # Snowflake supports one ALTER at a time, so join with separate statements
        if len(alter_clauses) == 1:
            return f"ALTER TABLE {fqn} {alter_clauses[0]}"
        # For multiple alterations, return the first one (caller should handle batching)
        return f"ALTER TABLE {fqn} {alter_clauses[0]}"

    def _generate_drop_sql(self, target: str, definition: dict) -> str:
        """Generate DROP DDL SQL."""
        if target == "database":
            name = definition.get("database") or definition.get("name")
            return f'DROP DATABASE IF EXISTS "{name}"'
        elif target == "schema":
            db = definition.get("database", "")
            name = definition.get("schema") or definition.get("name")
            if db:
                return f'DROP SCHEMA IF EXISTS "{db}"."{name}"'
            return f'DROP SCHEMA IF EXISTS "{name}"'
        elif target == "table":
            db = definition.get("database", "")
            schema = definition.get("schema", "")
            table_name = definition.get("table_name")
            fqn = self._build_fqn(db, schema, table_name)
            return f"DROP TABLE IF EXISTS {fqn}"
        else:
            raise ValueError(f"Invalid target '{target}' for DROP")

    def _build_fqn(self, database: str, schema: str, table: str) -> str:
        """Build a fully qualified name for a table."""
        parts = []
        if database:
            parts.append(f'"{database}"')
        if schema:
            parts.append(f'"{schema}"')
        parts.append(f'"{table}"')
        return ".".join(parts)

    def get_supported_data_types(self) -> list[str]:
        return [
            "VARCHAR", "CHAR", "TEXT",
            "INTEGER", "BIGINT", "SMALLINT", "NUMBER", "DECIMAL", "FLOAT", "DOUBLE",
            "BOOLEAN",
            "TIMESTAMP", "DATE", "TIME",
            "BINARY", "VARIANT", "OBJECT", "ARRAY",
            "UUID", "JSON",
        ]

    # ─── Masking Policy Methods ───────────────────────────────────────────────

    def fetch_masking_policies(
        self,
        database: str | None = None,
        schema_name: str | None = None,
    ) -> list[dict[str, Any]]:
        """List masking policies via SHOW MASKING POLICIES.

        Scopes the query to a specific schema, database, or entire account
        depending on which parameters are provided.
        """
        if database and schema_name:
            sql = f'SHOW MASKING POLICIES IN SCHEMA "{database}"."{schema_name}"'
        elif database:
            sql = f'SHOW MASKING POLICIES IN DATABASE "{database}"'
        else:
            sql = "SHOW MASKING POLICIES IN ACCOUNT"

        rows = self.execute_query_to_rows(sql)
        return [
            {
                "name": row.get("name", ""),
                "database_name": row.get("database_name", ""),
                "schema_name": row.get("schema_name", ""),
                "kind": row.get("kind", "MASKING_POLICY"),
                "return_type": row.get("return_type", ""),
                "comment": row.get("comment", ""),
            }
            for row in rows
        ]

    def create_masking_policy(
        self,
        database: str,
        schema_name: str,
        policy_name: str,
        data_type: str,
        mask_type: str,
        visible_roles: list[str],
        comment: str = "",
        custom_expression: str = "",
    ) -> dict[str, Any]:
        """Create a masking policy via CREATE OR REPLACE MASKING POLICY."""
        qualified_name = f'"{database}"."{schema_name}"."{policy_name}"'
        roles_list = ", ".join(f"'{r}'" for r in visible_roles)

        if mask_type == "partial_mask":
            mask_expr = "CONCAT(LEFT(val, 2), REPEAT('*', GREATEST(LENGTH(val) - 4, 0)), RIGHT(val, 2))"
        elif mask_type == "hash":
            mask_expr = "SHA2(val, 256)"
        elif mask_type == "custom" and custom_expression:
            mask_expr = custom_expression
        else:
            mask_expr = "'***MASKED***'"

        sql = (
            f"CREATE OR REPLACE MASKING POLICY {qualified_name}\n"
            f"  AS (val {data_type})\n"
            f"  RETURNS {data_type} ->\n"
            f"    CASE\n"
            f"      WHEN CURRENT_ROLE() IN ({roles_list}) THEN val\n"
            f"      ELSE {mask_expr}\n"
            f"    END"
        )

        if comment:
            sql += f"\n  COMMENT = '{comment.replace(chr(39), chr(39)+chr(39))}'"

        sql += ";"

        self.execute_query(sql)

        return {
            "status": "success",
            "sql": sql,
            "policy_name": policy_name,
            "qualified_name": qualified_name,
        }

    # ─── Time Travel ──────────────────────────────────────────────────────────

    def build_time_travel_clause(self, time_offset: str) -> str:  # satisfies abstract base
        """Build a Snowflake Time Travel AT(...) clause from a time_offset value.

        Supports three formats:
          - Numeric offset (seconds): e.g. "-3600"          → AT(OFFSET => -3600)
          - Timestamp:                e.g. "2024-01-15 …"   → AT(TIMESTAMP => '...'::TIMESTAMP)
          - Statement ID (UUID):      e.g. "01c4cd58-…"     → AT(STATEMENT => '...')

        Args:
            time_offset: The user-provided time offset string. Empty/None returns "".

        Returns:
            A Snowflake AT(...) clause string (with leading space), or "".
        """
        if not time_offset:
            return ""

        stripped = time_offset.strip()
        if not stripped:
            return ""

        # Numeric offset (negative integer = seconds in the past)
        try:
            offset_val = int(stripped)
            return f" AT(OFFSET => {offset_val})"
        except ValueError:
            pass

        # UUID / statement ID: hex chars + dashes, length >= 20
        if len(stripped) >= 20 and all(c in "0123456789abcdef-" for c in stripped.lower()):
            return f" AT(STATEMENT => '{stripped}')"

        # Otherwise treat as a timestamp
        return f" AT(TIMESTAMP => '{stripped}'::TIMESTAMP)"


# ── Module-level helper (for callers that don't hold a provider instance) ────

def build_time_travel_clause(time_offset: str) -> str:
    """Standalone wrapper around SnowflakeRuntimeProvider.build_time_travel_clause.

    Callers that resolve a provider at runtime should call
    ``provider.build_time_travel_clause(time_offset)`` directly.
    This function exists for callers that need the Snowflake implementation
    without constructing a full provider (e.g. SQL builders).
    """
    return SnowflakeRuntimeProvider({}).build_time_travel_clause(time_offset)
