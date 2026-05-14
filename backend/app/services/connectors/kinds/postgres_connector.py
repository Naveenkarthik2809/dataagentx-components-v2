"""PostgreSQL connector implementation."""

import time
from typing import Any, Optional

import psycopg2

from ..base import BaseConnector, ConnectorCapabilities, TriggerCapabilities
from ..factory import register_connector


@register_connector("postgres")
class PostgresConnector(BaseConnector):
    """PostgreSQL database connector."""

    def _get_connection(self, config: dict[str, Any]):
        """Build a psycopg2 connection from config dict."""
        return psycopg2.connect(
            host=config["host"],
            port=config.get("port", 5432),
            database=config["database"],
            user=config["username"],
            password=config["password"],
            sslmode=config.get("ssl_mode", "prefer"),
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
            write_modes=["append", "overwrite", "upsert"],
            triggers=TriggerCapabilities(schedule=True, cdc=True),
        )

    def get_connection_definition(self) -> dict[str, Any]:
        return {
            "fields": [
                {"name": "host", "type": "string", "required": True, "label": "Host"},
                {"name": "port", "type": "integer", "required": True, "default": 5432, "label": "Port"},
                {"name": "database", "type": "string", "required": True, "label": "Database"},
                {"name": "username", "type": "string", "required": True, "label": "Username"},
                {"name": "password", "type": "password", "required": True, "label": "Password"},
                {"name": "schema", "type": "string", "required": False, "default": "public", "label": "Schema"},
                {"name": "ssl_mode", "type": "select", "required": False, "default": "prefer", "label": "SSL Mode", "options": ["disable", "prefer", "require", "verify-ca", "verify-full"]},
            ]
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
                "SELECT column_name, data_type, is_nullable, column_default, ordinal_position "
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
                        "SELECT column_name, data_type, is_nullable, column_default, ordinal_position "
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
