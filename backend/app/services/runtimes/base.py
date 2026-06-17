"""Abstract base class for runtime provider implementations."""

from abc import ABC, abstractmethod
from typing import Any, AsyncGenerator


class RuntimeProviderBase(ABC):
    """Abstract base for runtime provider implementations."""

    @abstractmethod
    def validate_query(self, query: str) -> dict:
        """Validate a query without executing it."""
        ...

    @abstractmethod
    def execute_query(self, query: str, parameters: dict | None = None) -> dict:
        """Execute a query against the runtime. Returns query_ids mapping."""
        ...

    @abstractmethod
    def get_status(self) -> dict:
        """Get the current status of the runtime provider."""
        ...

    @abstractmethod
    def preview_results(self, query_id: str, node_id: str, limit: int = 100) -> dict:
        """Retrieve a limited result set for a specific node's query."""
        ...

    @abstractmethod
    def get_execution_metrics(self, query_id: str) -> dict:
        """Retrieve execution metrics for a completed query."""
        ...

    @abstractmethod
    def get_query_status(self, query_id: str) -> dict:
        """Get the current state of a specific query."""
        ...

    @abstractmethod
    def cancel_query(self, query_id: str) -> bool:
        """Cancel a running query. Returns True if cancellation submitted."""
        ...

    # ─── Run-Level Query Cancellation (non-abstract, opt-in per provider) ────────

    def supports_query_cancellation(self) -> bool:
        """Return True if this provider can cancel all in-flight queries for a run.

        Providers that support this must also implement tag_session() and
        cancel_run_queries(). Defaults to False — providers opt in by overriding.
        """
        return False

    def tag_session(self, run_id: str) -> None:
        """Tag the active session with a run identifier for query-level tracking.

        Called after create_session() when a run_id is available. Allows the
        provider to attach metadata (e.g. QUERY_TAG in Snowflake) so that
        cancel_run_queries() can filter running queries by run_id.

        Default is a no-op. Override in providers that support session tagging.

        Args:
            run_id: The pipeline run ID to attach to the session.
        """

    def cancel_run_queries(
        self,
        run_id: str,
        config: dict,
        session_ids: list[str] | None = None,
    ) -> list[str]:
        """Cancel all in-flight queries belonging to the given pipeline run.

        Must open a SEPARATE connection from any existing session, because the
        main session is blocked waiting for the running query to complete.

        Args:
            run_id:      The pipeline run ID (used for query-tag filtering as fallback).
            config:      Raw connection credentials to open the cancellation session.
            session_ids: Provider-specific session identifiers captured when each
                         component's session was created. When provided, providers
                         should prefer a direct session-level cancel over query
                         history lookups (no lag).

        Returns:
            List of cancelled query / session IDs (for logging/auditing).

        Raises:
            NotImplementedError: If provider does not support run-level cancellation.
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support run-level query cancellation. "
            "Override supports_query_cancellation(), tag_session(), and cancel_run_queries() to enable."
        )

    @abstractmethod
    def validate_connection(self) -> bool:
        """Test whether the runtime is reachable with current credentials."""
        ...

    @abstractmethod
    def discover_schema(
        self,
        level: str,
        database: str | None = None,
        schema: str | None = None,
        table: str | None = None,
    ) -> dict:
        """Introspect runtime metadata catalog at the specified level."""
        ...

    @abstractmethod
    def execute_ddl(self, operation: str, target: str, definition: dict) -> dict:
        """Execute a DDL operation (create/alter/drop) on a schema object."""
        ...

    @abstractmethod
    async def stream_execution_logs(self, query_ids: dict) -> AsyncGenerator:
        """Yield log entries as queries transition between states."""
        ...

    @abstractmethod
    def retry_query(self, query_id: str, node_id: str) -> dict:
        """Re-execute a failed query and return new query_id."""
        ...

    @abstractmethod
    def create_session(self, config: dict) -> Any:
        """Establish a connection session with the runtime."""
        ...

    @abstractmethod
    def close_session(self) -> None:
        """Gracefully terminate the active session."""
        ...

    @abstractmethod
    def classify_error(self, error: Exception) -> str:
        """Classify an error as 'transient', 'permanent', or 'timeout'."""
        ...

    @abstractmethod
    def build_time_travel_clause(self, time_offset: str) -> str:
        """Build a runtime-native time travel clause from a user-provided offset.

        Called when a Table Input node has a time_offset configured.
        Returns an empty string if the runtime does not support time travel or
        the offset is empty/None.

        Offset formats differ per runtime:
          - Snowflake: AT(OFFSET => -N) / AT(TIMESTAMP => '...'::TIMESTAMP) / AT(STATEMENT => '...')
          - Databricks: VERSION AS OF <n> / TIMESTAMP AS OF '<ts>'
          - Others: return ""

        Args:
            time_offset: The raw user-provided offset string (seconds, timestamp, or ID).

        Returns:
            A ready-to-append clause string (with leading space), or "".
        """
        ...

    @abstractmethod
    def get_supported_data_types(self) -> list[str]:
        """Return the list of column data types supported by this runtime.

        Each provider returns its own well-known set — no network call required.
        Used by the frontend column editor to populate the data type dropdown
        with only the types valid for the connected runtime.
        """
        ...

    # ─── Staging Methods (non-abstract, opt-in for batch extraction) ──────────

    def ensure_staging_area(self, stage_name: str, file_format: str = "PARQUET") -> dict:
        """
        Ensure the staging area exists on the runtime.

        Each runtime implements this differently:
        - Snowflake: CREATE STAGE IF NOT EXISTS
        - Databricks: CREATE VOLUME / ensure DBFS path
        - BigQuery: ensure GCS bucket/prefix exists

        Args:
            stage_name: Logical name for the staging area.
            file_format: Default file format for staged files.

        Returns:
            dict with keys: status, stage_name
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support staging. "
            "Implement ensure_staging_area() to enable batch extraction."
        )

    def stage_file(
        self,
        local_path: str,
        stage_name: str,
        overwrite: bool = True,
    ) -> dict:
        """
        Upload a local file to the runtime's internal staging area.

        Used by the batch extraction flow to stage Parquet/CSV files
        before bulk loading into the target table.

        Args:
            local_path: Absolute path to the local file to upload.
            stage_name: Name of the stage (e.g., "@pipeline_stage").
            overwrite: Whether to overwrite existing files with the same name.

        Returns:
            dict with keys: status, stage, file
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support file staging. "
            "Implement stage_file() to enable batch extraction."
        )

    def load_from_stage(
        self,
        stage_name: str,
        target_table: str,
        file_format: dict,
        options: dict | None = None,
    ) -> dict:
        """
        Load all staged files into the target table.

        Executes the runtime-specific bulk load command:
        - Snowflake: COPY INTO with MATCH_BY_COLUMN_NAME
        - Databricks: COPY INTO or CREATE TABLE USING
        - BigQuery: bq load from GCS

        Args:
            stage_name: Name of the stage containing files.
            target_table: Fully qualified target table name.
            file_format: Format specification, e.g. {"type": "PARQUET"}.
            options: Additional options:
                - column_mappings: list[dict] with sourceColumn/destinationColumn
                - on_error: error handling strategy ("CONTINUE", "ABORT")
                - force: bool to force reload
                - pattern: file pattern to match

        Returns:
            dict with keys: status, target, rows_loaded, files_loaded, errors, details
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support stage loading. "
            "Implement load_from_stage() to enable batch extraction."
        )

    def cleanup_stage(
        self,
        stage_name: str,
        pattern: str = "*",
    ) -> dict:
        """
        Remove files from the staging area after successful load.

        Should be called after load_from_stage() succeeds to free
        storage on the runtime's staging area.

        Args:
            stage_name: Name of the stage to clean.
            pattern: Glob pattern for files to remove (default: all).

        Returns:
            dict with keys: status, stage, pattern
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support stage cleanup. "
            "Implement cleanup_stage() to enable batch extraction."
        )

    # ─── Python/DataFrame Execution (non-abstract, opt-in) ────────────────────

    def get_python_execution_context(self) -> dict[str, Any]:
        """
        Return the globals dict for DataFrame-based Python node execution.

        Each runtime provides its own session and function library:
        - Snowflake: {session: SnowparkSession, F: snowpark.functions, ...}
        - Databricks: {spark: SparkSession, F: pyspark.sql.functions, ...}
        - BigQuery: {client: BigQueryClient, pd: pandas, ...}

        The returned dict is injected as globals when executing user Python code.

        Returns:
            dict of name → object to inject into the Python execution namespace.
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support Python/DataFrame execution. "
            "Implement get_python_execution_context() to enable Python nodes."
        )

    def write_dataframe_to_table(
        self,
        df: Any,
        target_table: str,
        mode: str = "overwrite",
    ) -> dict:
        """
        Write a DataFrame result to a target table on the runtime.

        Used after Python node execution to persist the result DataFrame.

        Args:
            df: The DataFrame object (Snowpark DataFrame, PySpark DataFrame, etc.)
            target_table: Fully qualified target table name.
            mode: Write mode — "overwrite" (CREATE OR REPLACE) or "append".

        Returns:
            dict with keys: status, target_table, rows_written
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support DataFrame writes. "
            "Implement write_dataframe_to_table() to enable Python node output."
        )

    def execute_scalar_query(self, sql: str) -> Any:
        """
        Execute a SQL query and return the scalar result (first row, first column).

        Used for post-processing scalar variable capture.

        Args:
            sql: The SQL query to execute.

        Returns:
            The scalar value (string, int, float, None).
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support scalar queries. "
            "Implement execute_scalar_query() for post-processing variables."
        )

    def execute_query_to_rows(self, sql: str) -> list[dict[str, Any]]:
        """
        Execute a SQL query and return all rows as list of dicts.

        Used for post-processing grid variable capture.

        Args:
            sql: The SQL query to execute.

        Returns:
            List of row dicts, e.g. [{"col1": val1, "col2": val2}, ...]
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support row queries. "
            "Implement execute_query_to_rows() for post-processing variables."
        )

    # ─── Table Write SQL Generation (non-abstract, overridable) ─────────────────

    def build_table_write_sql(
        self,
        output_type: str,
        write_mode: str,
        target_table: str,
        select_sql: str,
        order_by: str = "",
    ) -> list[dict[str, str]]:
        """
        Generate runtime-specific SQL statement(s) for writing query results to a table.

        Each runtime may have different DDL syntax for table creation, replacement,
        truncation, and insertion. This method encapsulates those differences.

        Args:
            output_type: The output node type — "rewrite-table", "table-output", or "table-update".
            write_mode: Write strategy — "overwrite", "append", or "truncate".
            target_table: Fully qualified target table name (already quoted).
            select_sql: The SELECT statement (or CTE chain) that produces the data.
            order_by: Optional ORDER BY clause (without the ORDER BY keyword).

        Returns:
            List of statement dicts: [{"id": "bridge::rewrite", "code": "CREATE OR REPLACE ..."}]
            Multiple statements are returned for append/truncate modes.
        """
        order_clause = f" ORDER BY {order_by}" if order_by else ""

        if output_type == "rewrite-table":
            # Default: CREATE OR REPLACE (works for Snowflake, BigQuery, Databricks)
            sql = f"CREATE OR REPLACE TABLE {target_table} AS\n{select_sql}{order_clause};"
            return [{"id": "bridge::rewrite", "code": sql}]

        # table-output / table-update: append or truncate+reload
        stmts = [
            {
                "id": "bridge::create",
                "code": f"CREATE TABLE IF NOT EXISTS {target_table} AS\n{select_sql} WHERE 1=0;",
            }
        ]
        if write_mode == "truncate":
            stmts.append({"id": "bridge::truncate", "code": f"TRUNCATE TABLE {target_table};"})
        stmts.append({
            "id": "bridge::insert",
            "code": f"INSERT INTO {target_table}\n{select_sql}{order_clause};",
        })
        return stmts

    # ─── Stage/Storage Discovery (non-abstract, opt-in) ─────────────────────────

    def list_stages(
        self,
        database: str | None = None,
        schema: str | None = None,
    ) -> list[dict[str, Any]]:
        """
        List available staging areas on the runtime.

        Each runtime has its own concept of staging:
        - Snowflake: SHOW STAGES
        - Databricks: list volumes / DBFS paths
        - BigQuery: list GCS buckets

        Args:
            database: Optional database filter.
            schema: Optional schema filter.

        Returns:
            List of stage dicts with at minimum: name, database_name, schema_name, stage_type
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support stage listing. "
            "Implement list_stages() to enable stage discovery."
        )

    def infer_schema_from_stage(
        self,
        stage_name: str,
        file_format: str = "PARQUET",
        prefix: str = "",
        database: str | None = None,
        schema: str | None = None,
    ) -> dict[str, Any]:
        """
        Infer column schema from files in a staging area.

        Each runtime has its own mechanism:
        - Snowflake: INFER_SCHEMA function
        - Databricks: spark.read.schema() / DESCRIBE
        - BigQuery: bq show --schema

        Args:
            stage_name: Name of the stage to inspect.
            file_format: Format of files in the stage.
            prefix: Optional path prefix within the stage.
            database: Optional database context.
            schema: Optional schema context.

        Returns:
            dict with keys: columns (list of {name, data_type, nullable, order}), file_count
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support schema inference from stages. "
            "Implement infer_schema_from_stage() to enable stage schema discovery."
        )

    # ─── Direct Load Support (non-abstract, opt-in for external sources) ──────

    def supports_direct_load(self, source_type: str) -> bool:
        """
        Check if this runtime can load directly from an external source
        without going through the batch extraction loop.

        For example, Snowflake can COPY INTO directly from S3/GCS/Azure.
        Databricks can read directly from S3/ADLS.

        Args:
            source_type: The connector type (e.g., "s3", "gcs", "azure_blob").

        Returns:
            True if direct load is supported for this source type.
        """
        return False

    def direct_load_from_source(
        self,
        source_type: str,
        source_config: dict[str, Any],
        target_table: str,
        extraction_config: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Load data directly from an external source into the runtime.

        Bypasses the extract → Parquet → stage → COPY loop entirely.
        The runtime reads from the source natively.

        Examples:
        - Snowflake: COPY INTO table FROM 's3://bucket/prefix' CREDENTIALS=(...)
        - Databricks: CREATE TABLE USING parquet LOCATION 's3://...'

        Args:
            source_type: Connector type (e.g., "s3", "gcs").
            source_config: Source credentials (bucket, keys, etc.).
            target_table: Fully qualified target table on the runtime.
            extraction_config: Extraction params from connector.build_extraction_config().

        Returns:
            dict with keys: status, target_table, rows_loaded, details
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support direct load from '{source_type}'. "
            "Implement direct_load_from_source() to enable bypass extraction."
        )

    # ─── Component Orchestration Methods (runtime-agnostic interface) ────────

    def quote_identifier(self, name: str) -> str:
        """
        Quote an identifier for this runtime's SQL dialect.

        Default: double-quote (ANSI SQL). Override for backticks (MySQL), brackets (MSSQL), etc.
        """
        if not name:
            return name
        if name.startswith('"') and name.endswith('"'):
            return name
        return f'"{name}"'

    def build_table_ref(self, database: str = "", schema: str = "", table: str = "") -> str:
        """Build a fully qualified, properly quoted table reference."""
        parts = [self.quote_identifier(p) for p in (database, schema, table) if p]
        return ".".join(parts)

    def create_staging_table(
        self,
        staging_table_name: str,
        select_sql: str,
    ) -> dict[str, Any]:
        """
        Materialize a SELECT into a temporary staging table on the runtime.

        Used between pipeline stages for fault tolerance and rollback support.
        Each runtime uses its own temp table semantics:
        - Snowflake: CREATE OR REPLACE TEMPORARY TABLE ... AS SELECT ...
        - Databricks: CREATE OR REPLACE TEMP VIEW ...
        - BigQuery: CREATE TEMP TABLE ... AS SELECT ...

        Args:
            staging_table_name: Name for the staging table.
            select_sql: The SELECT statement to materialize.

        Returns:
            dict with keys: status, table_name, row_count
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support create_staging_table()."
        )

    def drop_staging_table(self, staging_table_name: str) -> None:
        """Drop a staging table (cleanup after pipeline completes)."""
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support drop_staging_table()."
        )

    def insert_into_table(
        self,
        target_table: str,
        select_sql: str,
        target_columns: list[str] | None = None,
        write_mode: str = "append",
    ) -> dict[str, Any]:
        """
        Insert data into a target table from a SELECT.

        Handles write modes generically:
        - "append": INSERT INTO target [(cols)] SELECT ...
        - "overwrite": CREATE OR REPLACE TABLE target AS SELECT ...
        - "truncate": TRUNCATE + INSERT

        Args:
            target_table: Fully qualified target table (already quoted).
            select_sql: The SELECT statement producing data.
            target_columns: Optional list of target column names (already quoted).
            write_mode: "append" | "overwrite" | "truncate"

        Returns:
            dict with keys: status, rows_affected
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support insert_into_table()."
        )

    def recreate_table_from_parquet(
        self,
        target_table: str,
        parquet_path: str,
        stage_name: str,
    ) -> dict[str, Any]:
        """
        Drop and recreate a table with schema inferred from a parquet file, then load data.

        Each runtime handles this with its own DDL and type mapping:
        - Snowflake: DROP + CREATE TABLE with Snowflake types + COPY INTO
        - Databricks: DROP + CREATE TABLE USING PARQUET
        - BigQuery: bq load with --replace

        Args:
            target_table: Fully qualified target table (already quoted).
            parquet_path: Local path to the parquet file (already staged).
            stage_name: Stage where the file is uploaded.

        Returns:
            dict with keys: status, rows_loaded, columns_created
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support recreate_table_from_parquet()."
        )

    def build_create_table_ddl(self, config: dict[str, Any]) -> str:
        """
        Generate a CREATE TABLE DDL statement from config, in the runtime's dialect.

        Each runtime implements its own DDL syntax:
        - Snowflake: TRANSIENT/TEMPORARY, CLUSTER BY, DATA_RETENTION, MASKING POLICY
        - Databricks: USING DELTA, PARTITIONED BY, TBLPROPERTIES
        - BigQuery: PARTITION BY, CLUSTER BY, OPTIONS

        The component passes the raw config; the provider generates correct DDL.

        Args:
            config: Dict with keys: database, schema, tableName, tableType,
                    columns (list of {name, type, ...}), ifNotExists, primaryKeys,
                    clusteringKeys, comment, etc.

        Returns:
            Complete DDL SQL string ready to execute.
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support build_create_table_ddl()."
        )

    # ─── Masking Policy Methods (non-abstract, opt-in per runtime) ────────────

    def fetch_masking_policies(
        self,
        database: str | None = None,
        schema_name: str | None = None,
    ) -> list[dict[str, Any]]:
        """
        List available masking policies from the runtime catalog.

        Each runtime implements this differently:
        - Snowflake: SHOW MASKING POLICIES IN SCHEMA/DATABASE/ACCOUNT
        - Other runtimes: raise NotImplementedError

        Args:
            database: Optional database name to scope the search.
            schema_name: Optional schema name to scope the search.

        Returns:
            List of dicts with keys: name, database_name, schema_name,
            kind, return_type, comment.
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support masking policies. "
            "Implement fetch_masking_policies() to enable this feature."
        )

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
        """
        Create a masking policy on the runtime.

        Each runtime implements this differently:
        - Snowflake: CREATE OR REPLACE MASKING POLICY ... AS (val TYPE) RETURNS TYPE -> CASE ...
        - Other runtimes: raise NotImplementedError

        Args:
            database: Target database.
            schema_name: Target schema.
            policy_name: Name for the new masking policy.
            data_type: SQL data type (e.g. VARCHAR, NUMBER).
            mask_type: One of full_mask, partial_mask, hash, custom.
            visible_roles: Roles that receive unmasked data.
            comment: Optional DDL comment.
            custom_expression: SQL expression used when mask_type is 'custom'.

        Returns:
            dict with keys: status, sql, policy_name, qualified_name.
        """
        raise NotImplementedError(
            f"{self.__class__.__name__} does not support creating masking policies. "
            "Implement create_masking_policy() to enable this feature."
        )
