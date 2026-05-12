"""
Seed script for Snowflake ELT pipeline dry run.

This script:
1. Creates a Snowflake SystemRuntime record using env vars from local.env
2. Creates a mock Pipeline with sample ELT SQL nodes (extract → transform → load)
3. Creates PipelineComponent records with SQL code for each node
4. Triggers a dry_run execution via the ExecutionOrchestrator

Usage:
    cd backend
    # Load env vars first
    export $(grep -v '^#' ../env/local.env | xargs)
    python -m scripts.seed_snowflake_dry_run

Prerequisites:
    - PostgreSQL running with dataagentx database
    - Snowflake credentials in env/local.env
    - snowflake-snowpark-python installed
"""

import os
import sys
import uuid
from datetime import datetime, timezone

# Add backend to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text as sa_text
from sqlalchemy.orm import Session as DBSession

from app.core.database import SessionLocal, engine
from app.models.base import Base
from app.models.pipelines import Pipeline
from app.models.pipeline_components import PipelineComponent
from app.models.system_runtimes import SystemRuntime
from app.models.workspaces import Workspace, User


# ─── Configuration from env ───────────────────────────────────────────────────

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

# Fixed IDs for reproducibility (re-run safe)
WORKSPACE_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
ACTOR_ID = uuid.UUID("00000000-0000-0000-0000-000000000099")
RUNTIME_ID = uuid.UUID("00000000-0000-0000-0000-0000000000a1")
PIPELINE_ID = uuid.UUID("00000000-0000-0000-0000-0000000000b1")


# ─── Mock ELT SQL (3 nodes: extract → transform → load) ──────────────────────

NODE_EXTRACT = "extract_raw_orders"
NODE_TRANSFORM = "transform_orders"
NODE_LOAD = "load_orders_summary"

SQL_EXTRACT = """
CREATE OR REPLACE TEMPORARY TABLE raw_orders AS
SELECT
    SEQ4() AS order_id,
    UNIFORM(1, 100, RANDOM())::INT AS customer_id,
    UNIFORM(10, 500, RANDOM())::DECIMAL(10,2) AS amount,
    DATEADD('day', -UNIFORM(0, 90, RANDOM())::INT, CURRENT_DATE()) AS order_date,
    ARRAY_CONSTRUCT('pending', 'shipped', 'delivered', 'cancelled')[UNIFORM(0, 3, RANDOM())::INT]::STRING AS status
FROM TABLE(GENERATOR(ROWCOUNT => 1000))
""".strip()

SQL_TRANSFORM = """
CREATE OR REPLACE TEMPORARY TABLE transformed_orders AS
SELECT
    customer_id,
    COUNT(*) AS total_orders,
    SUM(amount) AS total_spent,
    AVG(amount) AS avg_order_value,
    MIN(order_date) AS first_order,
    MAX(order_date) AS last_order,
    SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
    SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count
FROM raw_orders
GROUP BY customer_id
""".strip()

SQL_LOAD = """
CREATE OR REPLACE TABLE orders_summary AS
SELECT
    customer_id,
    total_orders,
    total_spent,
    avg_order_value,
    first_order,
    last_order,
    delivered_count,
    cancelled_count,
    CASE
        WHEN total_spent > 1000 THEN 'high_value'
        WHEN total_spent > 500 THEN 'medium_value'
        ELSE 'low_value'
    END AS customer_tier,
    CURRENT_TIMESTAMP() AS loaded_at
FROM transformed_orders
""".strip()


# ─── Seed Functions ───────────────────────────────────────────────────────────


def seed_workspace_and_user(db: DBSession) -> None:
    """Create the prerequisite Workspace and User records (handles circular FK)."""
    existing_workspace = db.query(Workspace).filter(Workspace.id == WORKSPACE_ID).first()
    existing_user = db.query(User).filter(User.id == ACTOR_ID).first()

    if existing_workspace and existing_user:
        print("  ✓ Workspace and User already exist")
        return

    # Disable FK checks temporarily to handle circular dependency
    # (Workspace.owner_id → User, User.workspace_id → Workspace)
    db.execute(sa_text("SET CONSTRAINTS ALL DEFERRED"))

    if not existing_user:
        user = User(
            id=ACTOR_ID,
            workspace_id=WORKSPACE_ID,
            email="karthik@dataagentx.ai",
            name="Karthik",
            status="active",
            external_id="seed-user-karthik",
            mfa_enabled=False,
            created_by=None,
            updated_by=None,
        )
        db.add(user)
        print("  ✓ Created User: Karthik")

    if not existing_workspace:
        workspace = Workspace(
            id=WORKSPACE_ID,
            name="DataAgentX Dev",
            slug="dataagentx-dev",
            description="Local development workspace",
            plan="enterprise",
            status="active",
            owner_id=ACTOR_ID,
            member_count=1,
            created_by=ACTOR_ID,
            updated_by=ACTOR_ID,
        )
        db.add(workspace)
        print("  ✓ Created Workspace: DataAgentX Dev")

    db.flush()


def seed_runtime(db: DBSession) -> SystemRuntime:
    """Create or update the Snowflake SystemRuntime record."""
    existing = db.query(SystemRuntime).filter(SystemRuntime.id == RUNTIME_ID).first()
    if existing:
        existing.config = SNOWFLAKE_CONFIG
        existing.status = "active"
        print(f"  ✓ Updated existing SystemRuntime: {existing.name}")
        db.flush()
        return existing

    runtime = SystemRuntime(
        id=RUNTIME_ID,
        workspace_id=WORKSPACE_ID,
        name="Snowflake Dev (Local)",
        runtime_type="snowflake",
        config=SNOWFLAKE_CONFIG,
        status="active",
        created_by=ACTOR_ID,
        updated_by=ACTOR_ID,
    )
    db.add(runtime)
    db.flush()
    print(f"  ✓ Created SystemRuntime: {runtime.name}")
    return runtime


def seed_pipeline(db: DBSession) -> Pipeline:
    """Create or update the mock ELT pipeline."""
    existing = db.query(Pipeline).filter(Pipeline.id == PIPELINE_ID).first()

    draft = {
        "nodes": [
            {"id": NODE_EXTRACT, "type": "sql", "label": "Extract Raw Orders"},
            {"id": NODE_TRANSFORM, "type": "sql", "label": "Transform Orders"},
            {"id": NODE_LOAD, "type": "sql", "label": "Load Orders Summary"},
        ],
        "connections": [
            {"source": NODE_EXTRACT, "target": NODE_TRANSFORM},
            {"source": NODE_TRANSFORM, "target": NODE_LOAD},
        ],
        "config": {
            "system_runtime_id": str(RUNTIME_ID),
        },
    }

    if existing:
        existing.drafts = [draft]
        existing.status = "active"
        print(f"  ✓ Updated existing Pipeline: {existing.name}")
        db.flush()
        return existing

    pipeline = Pipeline(
        id=PIPELINE_ID,
        workspace_id=WORKSPACE_ID,
        name="ELT Dry Run - Orders Summary",
        description="Mock ELT pipeline: generates sample orders → aggregates → loads summary table",
        status="active",
        environment="DEV",
        owner_id=ACTOR_ID,
        drafts=[draft],
        created_by=ACTOR_ID,
        updated_by=ACTOR_ID,
    )
    db.add(pipeline)
    db.flush()
    print(f"  ✓ Created Pipeline: {pipeline.name}")
    return pipeline


def seed_components(db: DBSession) -> None:
    """Create or update PipelineComponent records for each node."""
    components_data = [
        (NODE_EXTRACT, SQL_EXTRACT),
        (NODE_TRANSFORM, SQL_TRANSFORM),
        (NODE_LOAD, SQL_LOAD),
    ]

    for node_id, code in components_data:
        existing = (
            db.query(PipelineComponent)
            .filter(
                PipelineComponent.pipeline_id == PIPELINE_ID,
                PipelineComponent.node_id == node_id,
            )
            .first()
        )

        if existing:
            existing.code = code
            print(f"  ✓ Updated component: {node_id}")
        else:
            component = PipelineComponent(
                pipeline_id=PIPELINE_ID,
                workspace_id=WORKSPACE_ID,
                node_id=node_id,
                code=code,
                language="sql",
                created_by=ACTOR_ID,
                updated_by=ACTOR_ID,
            )
            db.add(component)
            print(f"  ✓ Created component: {node_id}")

    db.flush()


# ─── Main ─────────────────────────────────────────────────────────────────────


def main():
    print("\n╔══════════════════════════════════════════════════════╗")
    print("║  DataAgentX — Snowflake ELT Pipeline Dry Run Seed   ║")
    print("╚══════════════════════════════════════════════════════╝\n")

    # Validate Snowflake creds are set
    if not SNOWFLAKE_CONFIG["pat_token"]:
        print("❌ ERROR: SNOWFLAKE_PAT_TOKEN env var is not set.")
        print("   Run: export $(grep -v '^#' ../env/local.env | xargs)")
        sys.exit(1)

    print(f"  Snowflake Account: {SNOWFLAKE_CONFIG['account']}")
    print(f"  Snowflake User:    {SNOWFLAKE_CONFIG['user']}")
    print(f"  Snowflake Role:    {SNOWFLAKE_CONFIG['role']}")
    print(f"  Warehouse:         {SNOWFLAKE_CONFIG['warehouse']}")
    print(f"  Database:          {SNOWFLAKE_CONFIG['database']}")
    print(f"  Schema:            {SNOWFLAKE_CONFIG['schema']}")
    print()

    # Ensure tables exist
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        print("[1/4] Seeding Workspace & User...")
        seed_workspace_and_user(db)

        print("[2/4] Seeding SystemRuntime...")
        seed_runtime(db)

        print("[3/4] Seeding Pipeline...")
        seed_pipeline(db)

        print("[4/4] Seeding PipelineComponents...")
        seed_components(db)

        db.commit()
        print("\n✅ Seed complete!\n")

        # ─── Now run the dry-run execution ────────────────────────────────
        print("─" * 55)
        print("[DRY RUN] Validating pipeline against Snowflake...\n")

        from app.services.pipelines.code_merger import CodeMergerService
        from app.services.runtimes.factory import get_runtime_provider

        # Merge code
        merger = CodeMergerService()
        merged_sql = merger.merge(db, PIPELINE_ID, WORKSPACE_ID)
        print(f"  Merged SQL ({len(merged_sql)} chars, 3 statements)")
        print(f"  Preview: {merged_sql[:80]}...\n")

        # Connect to Snowflake and validate
        print("  Connecting to Snowflake...")
        provider = get_runtime_provider("snowflake", SNOWFLAKE_CONFIG)
        provider.create_session(SNOWFLAKE_CONFIG)

        # Validate connection
        if provider.validate_connection():
            print("  ✓ Connection successful!\n")
        else:
            print("  ❌ Connection failed!")
            sys.exit(1)

        # Validate query (EXPLAIN)
        print("  Validating merged SQL (EXPLAIN)...")
        validation = provider.validate_query(merged_sql)
        if validation["valid"]:
            print("  ✓ All statements are valid SQL!\n")
        else:
            print("  ⚠ Validation issues found:")
            for stmt in validation.get("statements", []):
                if not stmt["valid"]:
                    print(f"    Statement {stmt['statement_index']}: {stmt['error']}")
            print()

        # Optionally execute for real (full run)
        run_full = os.environ.get("SEED_FULL_RUN", "false").lower() == "true"
        if run_full:
            print("  [FULL RUN] Executing pipeline on Snowflake...")
            query_ids = provider.execute_query(merged_sql)
            print(f"  ✓ Executed! Query IDs: {query_ids}\n")

            # Fetch metrics
            for node_idx, query_id in query_ids.items():
                if query_id:
                    metrics = provider.get_execution_metrics(query_id)
                    print(f"    Node {node_idx}: rows={metrics.get('rows_produced')}, "
                          f"time={metrics.get('execution_time_ms')}ms")
            print()
        else:
            print("  ℹ Set SEED_FULL_RUN=true to execute the pipeline for real.")
            print("    Example: SEED_FULL_RUN=true python -m scripts.seed_snowflake_dry_run\n")

        # Cleanup
        provider.close_session()
        print("✅ Done! Pipeline is ready for execution via API:")
        print(f"   POST /api/v1/pipelines/{PIPELINE_ID}/execute")
        print(f"   Body: {{'dry_run': true}}\n")

    except Exception as e:
        db.rollback()
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        db.close()


if __name__ == "__main__":
    main()
