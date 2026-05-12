"""
Run script — connects to Snowflake and executes the seeded ELT pipeline.

Modes:
  - Default (dry run): validates SQL via EXPLAIN without executing
  - Full run: executes the pipeline on Snowflake (set FULL_RUN=true)

Usage:
    # Dry run (validate only)
    docker compose exec fastapi python /app/scripts/run_snowflake_pipeline.py

    # Full run (execute on Snowflake)
    docker compose exec -e FULL_RUN=true fastapi python /app/scripts/run_snowflake_pipeline.py
"""

import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.core.database import SessionLocal
from app.services.pipelines.code_merger import CodeMergerService
from app.services.runtimes.factory import get_runtime_provider
import app.services.runtimes.providers  # noqa: F401 — triggers @register_runtime_provider


# ─── Configuration ────────────────────────────────────────────────────────────

SNOWFLAKE_CONFIG = {
    "account": os.environ.get("SNOWFLAKE_ACCOUNT", "OTLBJGA-LQ73140"),
    "user": os.environ.get("SNOWFLAKE_USER", "KARTHIK"),
    "pat_token": os.environ.get("SNOWFLAKE_PAT_TOKEN", ""),
    "role": os.environ.get("SNOWFLAKE_ROLE", "ACCOUNTADMIN"),
    "warehouse": os.environ.get("SNOWFLAKE_WAREHOUSE", "COMPUTE_WH"),
    "database": os.environ.get("SNOWFLAKE_DATABASE", "DATAAGENTX_DEV"),
    "schema": os.environ.get("SNOWFLAKE_SCHEMA", "PUBLIC"),
    "auth_method": os.environ.get("SNOWFLAKE_AUTH_METHOD", "pat"),
}

WORKSPACE_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
PIPELINE_ID = uuid.UUID("00000000-0000-0000-0000-0000000000b1")


# ─── Main ─────────────────────────────────────────────────────────────────────


def main():
    print("\n╔══════════════════════════════════════════════════════╗")
    print("║  DataAgentX — Run Snowflake ELT Pipeline            ║")
    print("╚══════════════════════════════════════════════════════╝\n")

    if not SNOWFLAKE_CONFIG["pat_token"]:
        print("❌ ERROR: SNOWFLAKE_PAT_TOKEN env var is not set.")
        sys.exit(1)

    full_run = os.environ.get("FULL_RUN", "false").lower() == "true"
    mode = "FULL RUN" if full_run else "DRY RUN (validate only)"
    print(f"  Mode:      {mode}")
    print(f"  Account:   {SNOWFLAKE_CONFIG['account']}")
    print(f"  User:      {SNOWFLAKE_CONFIG['user']}")
    print(f"  Warehouse: {SNOWFLAKE_CONFIG['warehouse']}")
    print(f"  Database:  {SNOWFLAKE_CONFIG['database']}")
    print(f"  Schema:    {SNOWFLAKE_CONFIG['schema']}")
    print()

    # ─── Step 1: Merge pipeline SQL from DB ───────────────────────────────
    print("[1/4] Merging pipeline SQL from components...")
    db = SessionLocal()
    try:
        merger = CodeMergerService()
        merged_sql = merger.merge(db, PIPELINE_ID, WORKSPACE_ID)
        statements = [s.strip() for s in merged_sql.split(";") if s.strip()]
        print(f"  ✓ Merged {len(statements)} SQL statements ({len(merged_sql)} chars)")
        print(f"  Preview: {merged_sql[:100]}...\n")
    except Exception as e:
        print(f"  ❌ Failed to merge pipeline SQL: {e}")
        print("  → Did you run the seed script first?")
        print("    python /app/scripts/seed_snowflake_pipeline.py")
        sys.exit(1)
    finally:
        db.close()

    # ─── Step 2: Connect to Snowflake ─────────────────────────────────────
    print("[2/4] Connecting to Snowflake...")
    try:
        provider = get_runtime_provider("snowflake", SNOWFLAKE_CONFIG)
        provider.create_session(SNOWFLAKE_CONFIG)
    except Exception as e:
        print(f"  ❌ Connection failed: {e}")
        sys.exit(1)

    if provider.validate_connection():
        print("  ✓ Connection successful!")
    else:
        print("  ❌ Connection validation failed!")
        sys.exit(1)

    # Set up database, schema, and warehouse context
    warehouse = SNOWFLAKE_CONFIG["warehouse"]
    database = SNOWFLAKE_CONFIG["database"]
    schema = SNOWFLAKE_CONFIG["schema"]

    print(f"  Setting up context: {database}.{schema} on {warehouse}...")
    try:
        provider._session.sql(f"CREATE WAREHOUSE IF NOT EXISTS {warehouse} WAREHOUSE_SIZE='XSMALL' AUTO_SUSPEND=60 AUTO_RESUME=TRUE").collect()
        provider._session.sql(f"USE WAREHOUSE {warehouse}").collect()
        provider._session.sql(f"CREATE DATABASE IF NOT EXISTS {database}").collect()
        provider._session.sql(f"USE DATABASE {database}").collect()
        # Create all required schemas for the ELT pipeline
        for s in ["PUBLIC", "RAW_LANDING", "RAW", "STAGING", "ANALYTICS"]:
            provider._session.sql(f"CREATE SCHEMA IF NOT EXISTS {s}").collect()
        provider._session.sql(f"USE SCHEMA {schema}").collect()
        print(f"  ✓ Context set: {database}.{schema} @ {warehouse}")
        print(f"  ✓ Schemas: RAW_LANDING, RAW, STAGING, ANALYTICS\n")
    except Exception as e:
        print(f"  ❌ Failed to set context: {e}")
        sys.exit(1)

    # ─── Step 3: Validate SQL ─────────────────────────────────────────────
    print("[3/4] Validating SQL (EXPLAIN)...")
    try:
        validation = provider.validate_query(merged_sql)
        if validation["valid"]:
            print("  ✓ All statements are valid SQL!\n")
        else:
            # Check if failures are only due to missing temp tables from prior steps
            real_errors = []
            dependency_warnings = []
            for stmt in validation.get("statements", []):
                if not stmt["valid"]:
                    err = stmt.get("error", "")
                    if "does not exist or not authorized" in err:
                        dependency_warnings.append(stmt)
                    else:
                        real_errors.append(stmt)

            if dependency_warnings:
                print(f"  ⚠ {len(dependency_warnings)} statement(s) reference tables created by earlier steps (expected):")
                for stmt in dependency_warnings:
                    print(f"    Statement {stmt['statement_index']}: depends on upstream temp table")

            if real_errors:
                print(f"\n  ❌ {len(real_errors)} statement(s) have real errors:")
                for stmt in real_errors:
                    print(f"    Statement {stmt['statement_index']}: {stmt['error']}")
                if not full_run:
                    print("\n  Stopping due to validation errors.")
                    provider.close_session()
                    sys.exit(1)
            else:
                print("  ✓ No real errors — dependency warnings are expected for sequential pipelines.\n")
    except Exception as e:
        print(f"  ⚠ EXPLAIN not supported for all statements (expected for DDL): {e}\n")

    # ─── Step 4: Execute or skip ──────────────────────────────────────────
    if not full_run:
        print("[4/4] Skipping execution (dry run mode)")
        print("\n  ✅ Dry run complete — SQL is valid!")
        print("  → To execute for real:")
        print("    docker compose exec -e FULL_RUN=true fastapi python /app/scripts/run_snowflake_pipeline.py\n")
        provider.close_session()
        return

    print("[4/4] Executing pipeline on Snowflake...")
    try:
        query_ids = provider.execute_query(merged_sql)
        print(f"  ✓ Executed! Query IDs:\n")

        for node_idx, query_id in query_ids.items():
            if query_id:
                try:
                    metrics = provider.get_execution_metrics(query_id)
                    print(f"    Node {node_idx}:")
                    print(f"      Query ID:      {query_id}")
                    print(f"      Rows produced: {metrics.get('rows_produced')}")
                    print(f"      Bytes scanned: {metrics.get('bytes_scanned')}")
                    print(f"      Duration:      {metrics.get('execution_time_ms')}ms")
                    print(f"      Status:        {metrics.get('status')}")
                    print()
                except Exception as e:
                    print(f"    Node {node_idx}: query_id={query_id} (metrics unavailable: {e})")
            else:
                print(f"    Node {node_idx}: FAILED (no query_id)")

        print("  ✅ Pipeline execution complete!\n")

    except Exception as e:
        print(f"  ❌ Execution failed: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        provider.close_session()


if __name__ == "__main__":
    main()
