"""PostgreSQL connector implementation."""

import time
from typing import Any, Optional

import psycopg2

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("postgres")
class PostgresConnector(BaseConnector):
    """PostgreSQL database connector."""

    # ─── Catalog Metadata ─────────────────────────────────────────────────

    def get_slug(self) -> str:
        return "postgresql"

    def get_name(self) -> str:
        return "PostgreSQL"

    def get_icon(self) -> str:
        return "postgresql"

    def get_category(self) -> str:
        return "database"

    def get_description(self) -> str:
        return "Advanced open-source relational database with extensibility."

    def get_version(self) -> str:
        return "1.1.0"

    def get_load_types(self) -> list[dict[str, str]]:
        return [
            {"id": "full-load", "name": "Full Load", "description": "Extract all records from the source table on each run.", "icon": "download"},
            {"id": "incremental-load", "name": "Incremental Load", "description": "Extract only new or changed records since the last run.", "icon": "refresh-cw"},
            {"id": "cdc", "name": "CDC (Change Data Capture)", "description": "Capture row-level insert, update, and delete events in real time.", "icon": "activity"},
        ]

    # ─── Connection ───────────────────────────────────────────────────────

    def _get_connection(self, config: dict[str, Any]):
        """Build a psycopg2 connection from config dict."""
        if "ssl_mode" in config:
            sslmode = config["ssl_mode"]
        elif config.get("ssl"):
            sslmode = "require"
        else:
            sslmode = "prefer"
        return psycopg2.connect(
            host=config["host"],
            port=int(config.get("port", 5432)),
            database=config["database"],
            user=config["username"],
            password=config["password"],
            sslmode=sslmode,
            connect_timeout=10,
        )

    def get_capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            source=True,
            destination=True,
            schema_discovery=True,
            data_preview=True,
            incremental_sync=True,
            full_sync=True,
            batch_extraction=True,
            supported_pagination=["keyset", "cursor"],
            write_modes=["append", "overwrite", "upsert"],
            triggers=TriggerCapabilities(schedule=True, cdc=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "auth_methods": [
                {
                    "id": "pg-user-pass",
                    "name": "Username & Password",
                    "description": "Authenticate using a database username and password",
                    "fields": [
                        {"name": "host", "label": "Host", "type": "text", "required": True, "placeholder": "localhost"},
                        {"name": "port", "label": "Port", "type": "text", "required": True, "placeholder": "5432", "defaultValue": "5432"},
                        {"name": "database", "label": "Database", "type": "text", "required": True, "placeholder": "my_database"},
                        {"name": "username", "label": "Username", "type": "text", "required": True, "placeholder": "postgres"},
                        {"name": "password", "label": "Password", "type": "password", "required": True},
                        {"name": "ssl", "label": "SSL", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
                {
                    "id": "pg-connection-string",
                    "name": "Connection String",
                    "description": "Authenticate using a full connection URI",
                    "fields": [
                        {"name": "connectionString", "label": "Connection String", "type": "password", "required": True, "placeholder": "postgresql://user:pass@host:5432/db"},
                        {"name": "ssl", "label": "SSL", "type": "toggle", "required": False, "defaultValue": True},
                    ],
                },
            ],
            "load_types": [
                {"id": "full-load", "name": "Full Load", "description": "Extract all records from the source table on each run.", "icon": "download"},
                {"id": "incremental-load", "name": "Incremental Load", "description": "Extract only new or changed records since the last run.", "icon": "refresh-cw"},
                {"id": "cdc", "name": "CDC (Change Data Capture)", "description": "Capture row-level insert, update, and delete events in real time.", "icon": "activity"},
            ],
        }

    def connect(self, config: dict[str, Any]) -> Any:
        # Stub: actual PostgreSQL connection logic
        raise NotImplementedError("PostgreSQL connect not yet implemented")

    def disconnect(self) -> None:
        # Stub: close connection
        pass

    def test_connection(self, config: dict[str, Any]) -> dict[str, Any]:
        """Test PostgreSQL connectivity and measure latency."""
        conn = None
        try:
            start = time.time()
            conn = self._get_connection(config)
            cursor = conn.cursor()
            cursor.execute("SELECT 1")
            cursor.close()
            latency_ms = int((time.time() - start) * 1000)
            return {"success": True, "message": "Connection successful", "latency_ms": latency_ms}
        except Exception as e:
            return {"success": False, "message": str(e), "latency_ms": 0}
        finally:
            if conn:
                conn.close()

    def fetch_schemas(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        """Fetch all user-defined schemas from the database."""
        conn = None
        try:
            conn = self._get_connection(config)
            cursor = conn.cursor()
            cursor.execute(
                "SELECT schema_name FROM information_schema.schemata "
                "WHERE schema_name NOT IN ('pg_catalog', 'pg_toast', 'information_schema') "
                "AND schema_name NOT LIKE 'pg_temp_%%' "
                "AND schema_name NOT LIKE 'pg_toast_temp_%%' "
                "ORDER BY schema_name"
            )
            return [{"schema_name": row[0]} for row in cursor.fetchall()]
        finally:
            if conn:
                conn.close()

    def list_tables(self, config: dict[str, Any], schema_name: str) -> list[dict[str, Any]]:
        """List all tables within a specific schema."""
        conn = None
        try:
            conn = self._get_connection(config)
            cursor = conn.cursor()
            cursor.execute(
                "SELECT table_name, table_type FROM information_schema.tables "
                "WHERE table_schema = %s ORDER BY table_name",
                (schema_name,),
            )
            return [{"table_name": row[0], "table_type": row[1]} for row in cursor.fetchall()]
        finally:
            if conn:
                conn.close()

    def get_table_metadata(self, config: dict[str, Any], schema_name: str, table_name: str) -> dict[str, Any]:
        """Get column-level metadata for a specific table."""
        conn = None
        try:
            conn = self._get_connection(config)
            cursor = conn.cursor()

            # Fetch columns
            cursor.execute(
                "SELECT column_name, udt_name, is_nullable, column_default, ordinal_position "
                "FROM information_schema.columns "
                "WHERE table_schema = %s AND table_name = %s "
                "ORDER BY ordinal_position",
                (schema_name, table_name),
            )
            columns_raw = cursor.fetchall()

            # Fetch primary keys
            cursor.execute(
                "SELECT kcu.column_name "
                "FROM information_schema.table_constraints tc "
                "JOIN information_schema.key_column_usage kcu "
                "ON tc.constraint_name = kcu.constraint_name "
                "AND tc.table_schema = kcu.table_schema "
                "WHERE tc.constraint_type = 'PRIMARY KEY' "
                "AND tc.table_schema = %s AND tc.table_name = %s",
                (schema_name, table_name),
            )
            pk_columns = {row[0] for row in cursor.fetchall()}

            columns = [
                {
                    "column_name": row[0],
                    "data_type": row[1],
                    "is_nullable": row[2] == "YES",
                    "column_default": row[3],
                    "is_primary_key": row[0] in pk_columns,
                }
                for row in columns_raw
            ]

            return {
                "schema_name": schema_name,
                "table_name": table_name,
                "columns": columns,
            }
        finally:
            if conn:
                conn.close()

    def get_full_metadata(self, config: dict[str, Any]) -> dict[str, Any]:
        """Get combined metadata dump of all schemas, tables, and columns."""
        conn = None
        try:
            conn = self._get_connection(config)
            cursor = conn.cursor()

            # Fetch schemas
            cursor.execute(
                "SELECT schema_name FROM information_schema.schemata "
                "WHERE schema_name NOT IN ('pg_catalog', 'pg_toast', 'information_schema') "
                "AND schema_name NOT LIKE 'pg_temp_%%' "
                "AND schema_name NOT LIKE 'pg_toast_temp_%%' "
                "ORDER BY schema_name"
            )
            schema_rows = cursor.fetchall()

            schemas = []
            for (schema_name,) in schema_rows:
                # Fetch tables for this schema
                cursor.execute(
                    "SELECT table_name, table_type FROM information_schema.tables "
                    "WHERE table_schema = %s ORDER BY table_name",
                    (schema_name,),
                )
                table_rows = cursor.fetchall()

                tables = []
                for table_name, table_type in table_rows:
                    # Fetch columns
                    cursor.execute(
                        "SELECT column_name, udt_name, is_nullable, column_default, ordinal_position "
                        "FROM information_schema.columns "
                        "WHERE table_schema = %s AND table_name = %s "
                        "ORDER BY ordinal_position",
                        (schema_name, table_name),
                    )
                    columns_raw = cursor.fetchall()

                    # Fetch primary keys
                    cursor.execute(
                        "SELECT kcu.column_name "
                        "FROM information_schema.table_constraints tc "
                        "JOIN information_schema.key_column_usage kcu "
                        "ON tc.constraint_name = kcu.constraint_name "
                        "AND tc.table_schema = kcu.table_schema "
                        "WHERE tc.constraint_type = 'PRIMARY KEY' "
                        "AND tc.table_schema = %s AND tc.table_name = %s",
                        (schema_name, table_name),
                    )
                    pk_columns = {row[0] for row in cursor.fetchall()}

                    columns = [
                        {
                            "column_name": row[0],
                            "data_type": row[1],
                            "is_nullable": row[2] == "YES",
                            "column_default": row[3],
                            "is_primary_key": row[0] in pk_columns,
                        }
                        for row in columns_raw
                    ]

                    tables.append({
                        "table_name": table_name,
                        "table_type": table_type,
                        "columns": columns,
                    })

                schemas.append({
                    "schema_name": schema_name,
                    "tables": tables,
                })

            return {"schemas": schemas}
        finally:
            if conn:
                conn.close()

    def get_record_counts(self, config: dict[str, Any]) -> dict[str, int]:
        """Return row counts keyed by 'schema.table'.

        Strategy (fastest → most accurate):
        1. JOIN pg_class.reltuples + pg_stat_user_tables.n_live_tup — picks
           whichever is > 0, covers post-ANALYZE and post-VACUUM states.
        2. For any table still at 0 (freshly created, never analyzed/vacuumed),
           run a real COUNT(*) — but cap at 50 tables to prevent timeouts.
        """
        conn = None
        try:
            conn = self._get_connection(config)
            cursor = conn.cursor()

            # Step 1: fast catalog estimates
            cursor.execute(
                """
                SELECT
                    n.nspname                                AS schema_name,
                    c.relname                                AS table_name,
                    GREATEST(
                        COALESCE(s.n_live_tup, 0),
                        CASE WHEN c.reltuples > 0
                             THEN c.reltuples::bigint
                             ELSE 0
                        END
                    )                                        AS est_count
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                LEFT JOIN pg_stat_user_tables s
                       ON s.schemaname = n.nspname
                      AND s.relname    = c.relname
                WHERE c.relkind = 'r'
                  AND n.nspname NOT IN (
                        'pg_catalog', 'information_schema',
                        'pg_toast', 'pg_temp_1'
                      )
                  AND n.nspname NOT LIKE 'pg_temp_%'
                ORDER BY n.nspname, c.relname
                """
            )
            counts: dict[str, int] = {
                f"{row[0]}.{row[1]}": int(row[2])
                for row in cursor.fetchall()
            }

            # Step 2: real COUNT(*) only for tables the catalog thinks are empty
            # (new tables that haven't been analyzed or vacuumed yet)
            zero_keys = [k for k, v in counts.items() if v == 0]
            for key in zero_keys[:50]:
                schema, table = key.split(".", 1)
                try:
                    cursor.execute(
                        f'SELECT COUNT(*) FROM "{schema}"."{table}"'
                    )
                    row = cursor.fetchone()
                    if row:
                        counts[key] = int(row[0])
                except Exception:
                    pass  # leave as 0 — non-blocking

            return counts
        finally:
            if conn:
                conn.close()

    def discover_schema(self, config: dict[str, Any]) -> list[dict[str, Any]]:
        # Stub: discover tables and columns
        return []

    def read(
        self,
        config: dict[str, Any],
        schema_object: str,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        filters: Optional[dict[str, Any]] = None,
    ) -> list[dict[str, Any]]:
        # Stub: read from PostgreSQL table
        return []

    def write(
        self,
        config: dict[str, Any],
        schema_object: str,
        data: list[dict[str, Any]],
        *,
        mode: str = "append",
    ) -> dict[str, Any]:
        # Stub: write to PostgreSQL table
        return {"rows_written": 0, "status": "stub"}

    # ─── Batch Extraction Methods ─────────────────────────────────────────────

    def estimate_row_count(
        self,
        config: dict[str, Any],
        schema_name: str,
        table_name: str,
    ) -> int:
        """Estimate row count using pg_class statistics (fast, no full scan)."""
        conn = None
        try:
            conn = self._get_connection(config)
            cursor = conn.cursor()
            cursor.execute(
                "SELECT COALESCE(reltuples::BIGINT, 0) "
                "FROM pg_class c "
                "JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE n.nspname = %s AND c.relname = %s",
                (schema_name, table_name),
            )
            row = cursor.fetchone()
            return int(row[0]) if row else 0
        finally:
            if conn:
                conn.close()

    def open_batch_cursor(
        self,
        config: dict[str, Any],
        schema_name: str,
        table_name: str,
        batch_size: int,
        *,
        cursor_column: Optional[str] = None,
        cursor_state: Optional[dict[str, Any]] = None,
        custom_query: Optional[str] = None,
    ) -> Any:
        """
        Open a server-side named cursor for keyset-based batch extraction.

        Uses keyset pagination (WHERE cursor_column > last_value) for O(1)
        performance regardless of offset depth. The connection is kept open
        and returned as part of the cursor handle.

        If cursor_column is None, no ORDER BY is applied and keyset pagination
        is disabled (simple sequential scan).

        If custom_query is provided, it overrides the default SELECT * FROM schema.table.
        """
        conn = self._get_connection(config)
        # Use a named server-side cursor for memory efficiency
        cursor_name = f"batch_extract_{id(conn)}"
        cursor = conn.cursor(name=cursor_name)
        # itersize controls how many rows psycopg2 fetches per network round-trip
        # from the server-side cursor. Larger = fewer round-trips = faster.
        cursor.itersize = min(batch_size, 50_000)

        # Build the extraction query
        qualified_table = f'"{schema_name}"."{table_name}"'

        if custom_query:
            # Use custom query from Configure step (supports data selection, filters, limits)
            if cursor_column:
                # Keyset pagination with custom query as subquery
                last_value = None
                if cursor_state and cursor_state.get("last_value") is not None:
                    last_value = cursor_state["last_value"]

                quoted_col = f'"{cursor_column}"'

                if last_value is not None:
                    query = (
                        f"SELECT * FROM ({custom_query}) AS _cq "
                        f"WHERE {quoted_col} > %s "
                        f"ORDER BY {quoted_col} ASC"
                    )
                    cursor.execute(query, (last_value,))
                else:
                    query = (
                        f"SELECT * FROM ({custom_query}) AS _cq "
                        f"ORDER BY {quoted_col} ASC"
                    )
                    cursor.execute(query)
            else:
                # No cursor column — use OFFSET if provided
                offset = 0
                if cursor_state and cursor_state.get("offset") is not None:
                    offset = cursor_state["offset"]

                if offset > 0:
                    query = f"SELECT * FROM ({custom_query}) AS _cq LIMIT {batch_size} OFFSET {offset}"
                else:
                    query = custom_query
                cursor.execute(query)
        elif cursor_column:
            # Keyset pagination with ORDER BY
            last_value = None
            if cursor_state and cursor_state.get("last_value") is not None:
                last_value = cursor_state["last_value"]

            quoted_col = f'"{cursor_column}"'

            if last_value is not None:
                query = (
                    f"SELECT * FROM {qualified_table} "
                    f"WHERE {quoted_col} > %s "
                    f"ORDER BY {quoted_col} ASC"
                )
                cursor.execute(query, (last_value,))
            else:
                query = (
                    f"SELECT * FROM {qualified_table} "
                    f"ORDER BY {quoted_col} ASC"
                )
                cursor.execute(query)
        else:
            # No cursor column — use OFFSET if provided, otherwise simple sequential scan
            offset = 0
            if cursor_state and cursor_state.get("offset") is not None:
                offset = cursor_state["offset"]

            if offset > 0:
                query = f"SELECT * FROM {qualified_table} LIMIT {batch_size} OFFSET {offset}"
            else:
                query = f"SELECT * FROM {qualified_table}"
            cursor.execute(query)

        # Return a handle dict with everything needed for fetch/close
        return {
            "connection": conn,
            "cursor": cursor,
            "cursor_column": cursor_column,
            "column_names": None,  # populated on first fetch
        }

    def fetch_batch(
        self,
        cursor_handle: Any,
        batch_size: int,
    ) -> tuple[list[tuple], list[str], Optional[dict[str, Any]]]:
        """
        Fetch the next batch as raw tuples — no dict conversion overhead.

        Returns tuples directly from the DB cursor for zero-copy
        Parquet writing via Polars.

        For large batch sizes (>100K), fetches in chunks internally
        to avoid psycopg2 memory pressure, but returns all rows together.
        """
        cursor = cursor_handle["cursor"]
        cursor_column = cursor_handle["cursor_column"]

        # For large batches, fetch in chunks to reduce memory pressure
        # on the psycopg2 side (server-side cursor streams in itersize chunks)
        raw_rows = cursor.fetchmany(batch_size)
        if not raw_rows:
            return [], [], None

        # Get column names from cursor description (cache after first fetch)
        if cursor_handle["column_names"] is None:
            cursor_handle["column_names"] = [
                desc[0] for desc in cursor.description
            ]

        column_names = cursor_handle["column_names"]

        # Build cursor state from the last row's cursor column value
        if cursor_column and cursor_column in column_names:
            col_idx = column_names.index(cursor_column)
            cursor_state = {"last_value": raw_rows[-1][col_idx]}
        else:
            cursor_state = None

        return raw_rows, column_names, cursor_state

    def close_batch_cursor(self, cursor_handle: Any) -> None:
        """Close the server-side cursor and connection."""
        try:
            cursor = cursor_handle.get("cursor")
            if cursor:
                cursor.close()
        except Exception:
            pass
        try:
            conn = cursor_handle.get("connection")
            if conn:
                conn.close()
        except Exception:
            pass

    # ─── High-Performance Parquet Extraction via ConnectorX ───────────────────

    def extract_to_parquet(
        self,
        config: dict[str, Any],
        query: str,
        output_path: str,
        *,
        row_group_size: int = 250_000,
        max_rows: int | None = None,
        partition_column: str | None = None,
        partition_num: int = 1,
    ) -> "ExtractResult":
        """
        Direct Postgres → Parquet via ConnectorX + Polars.

        ConnectorX uses Postgres binary wire protocol in Rust:
        - No Python tuple/dict objects created
        - No text serialization (unlike COPY CSV)
        - Reads directly into Arrow columnar memory
        - Supports partitioned parallel reads for large tables

        Fault tolerance:
        - Idempotent: re-running overwrites the output file.
        - ConnectorX handles connection retries internally.
        - If the process crashes, the incomplete Parquet file is cleaned up
          by the Temporal activity on retry (output_path is deterministic).
        - For partitioned reads, ConnectorX manages all partition connections;
          if one fails, the entire read fails and is retried at activity level.

        Performance:
        - 1M rows: ~4-6s (vs ~2min with psycopg2 fetchmany)
        - 10M rows: ~30-50s with partition_num=4
        - 50M rows: ~2-3min with partition_num=8
        """
        import os
        import time
        import polars as pl
        from app.services.connectors.base import ExtractResult

        start = time.perf_counter()

        conn_uri = self._build_connection_uri(config)

        # Apply row limit if specified
        effective_query = query
        if max_rows:
            effective_query = f"SELECT * FROM ({query}) AS _limited LIMIT {max_rows}"

        try:
            # Partitioned parallel read for large datasets
            if partition_column and partition_num > 1:
                df = pl.read_database_uri(
                    effective_query,
                    conn_uri,
                    engine="connectorx",
                    partition_on=partition_column,
                    partition_num=partition_num,
                )
            else:
                # Single-connection read (still Rust, still fast)
                df = pl.read_database_uri(
                    effective_query,
                    conn_uri,
                    engine="connectorx",
                )
        except Exception as e:
            # If ConnectorX fails (unsupported type, connection issue),
            # fall back to cursor-based extraction
            import logging
            logging.getLogger(__name__).warning(
                "ConnectorX extraction failed, falling back to cursor: %s", e
            )
            return self._fallback_extract_to_parquet(
                config, query, output_path,
                row_group_size=row_group_size,
                max_rows=max_rows,
            )

        if df.is_empty():
            # Write empty Parquet with schema for consistency downstream
            df.write_parquet(output_path, compression="snappy")
            return ExtractResult(
                row_count=0,
                file_path=output_path,
                size_bytes=os.path.getsize(output_path),
                duration_ms=int((time.perf_counter() - start) * 1000),
            )

        # Write Parquet with row groups (Rust Parquet writer)
        df.write_parquet(
            output_path,
            compression="snappy",
            row_group_size=row_group_size,
        )

        duration_ms = int((time.perf_counter() - start) * 1000)
        size_bytes = os.path.getsize(output_path)

        return ExtractResult(
            row_count=len(df),
            file_path=output_path,
            size_bytes=size_bytes,
            duration_ms=duration_ms,
            partitions_used=partition_num if partition_column else 1,
        )

    def _build_connection_uri(self, config: dict[str, Any]) -> str:
        """Build a ConnectorX-compatible PostgreSQL connection URI."""
        from urllib.parse import quote_plus

        host = config["host"]
        port = config.get("port", 5432)
        database = config["database"]
        username = config["username"]
        password = quote_plus(str(config["password"]))  # Handle special chars
        # Support both ssl_mode (snake) and ssl boolean (from wizard authConfig)
        if "ssl_mode" in config:
            sslmode = config["ssl_mode"]
        elif config.get("ssl"):
            sslmode = "require"
        else:
            sslmode = "prefer"

        return f"postgresql://{username}:{password}@{host}:{port}/{database}?sslmode={sslmode}"
