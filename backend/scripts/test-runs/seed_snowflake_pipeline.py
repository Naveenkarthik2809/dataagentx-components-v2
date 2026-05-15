"""
Seed script — creates all prerequisite records for the Snowflake ELT pipeline.

Seeds:
1. Workspace + User (handles circular FK)
2. SystemRuntime (Snowflake with PAT token auth)
3. Pipeline (3-node ELT: extract → transform → load)
4. PipelineComponents (SQL code for each node)

Usage:
    docker compose exec fastapi python /app/scripts/seed_snowflake_pipeline.py
"""

import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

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


# ─── ELT Pipeline Nodes (8 stages) ────────────────────────────────────────────
# Flow: Source → Stage → Raw Table → 5 Transforms → Final Table

NODE_STAGE = "stage_source_data"
NODE_LOAD_RAW = "load_raw_table"
NODE_T1_CLEANSE = "transform_1_cleanse"
NODE_T2_MASK = "transform_2_mask_pii"
NODE_T3_CAST = "transform_3_standardize"
NODE_T4_BUSINESS = "transform_4_business_logic"
NODE_T5_QUALITY = "transform_5_quality_check"
NODE_LOAD_FINAL = "load_final_table"

# ─── Stage 1: Generate mock source data and land in raw table ─────────────────

SQL_STAGE = """
CREATE OR REPLACE TABLE raw_landing.customers_raw AS
SELECT
    SEQ4() AS row_id,
    'CUST-' || LPAD(UNIFORM(1, 500, RANDOM())::INT::STRING, 5, '0') AS customer_id,
    CASE UNIFORM(0, 1, RANDOM())::INT
        WHEN 0 THEN INITCAP(RANDSTR(UNIFORM(3,8,RANDOM())::INT, RANDOM())) || ' ' || INITCAP(RANDSTR(UNIFORM(4,10,RANDOM())::INT, RANDOM()))
        ELSE NULL
    END AS full_name,
    CASE UNIFORM(0, 5, RANDOM())::INT
        WHEN 0 THEN NULL
        WHEN 1 THEN 'invalid-email'
        ELSE LOWER(RANDSTR(8, RANDOM())) || '@' || ARRAY_CONSTRUCT('gmail.com','yahoo.com','company.io','outlook.com')[UNIFORM(0,3,RANDOM())::INT]::STRING
    END AS email,
    CASE UNIFORM(0, 4, RANDOM())::INT
        WHEN 0 THEN NULL
        ELSE '+1-' || UNIFORM(200,999,RANDOM())::INT::STRING || '-' || UNIFORM(100,999,RANDOM())::INT::STRING || '-' || UNIFORM(1000,9999,RANDOM())::INT::STRING
    END AS phone,
    UNIFORM(10, 5000, RANDOM())::DECIMAL(10,2) AS order_amount,
    DATEADD('day', -UNIFORM(0, 365, RANDOM())::INT, CURRENT_DATE()) AS order_date,
    ARRAY_CONSTRUCT('pending','shipped','delivered','cancelled','returned')[UNIFORM(0,4,RANDOM())::INT]::STRING AS status,
    ARRAY_CONSTRUCT('US','UK','DE','FR','IN','JP','BR','AU')[UNIFORM(0,7,RANDOM())::INT]::STRING AS country,
    ARRAY_CONSTRUCT('credit_card','debit_card','paypal','wire_transfer','crypto')[UNIFORM(0,4,RANDOM())::INT]::STRING AS payment_method,
    CASE UNIFORM(0, 3, RANDOM())::INT WHEN 0 THEN NULL ELSE UNIFORM(1, 5, RANDOM())::INT END AS rating,
    CURRENT_TIMESTAMP() AS _loaded_at
FROM TABLE(GENERATOR(ROWCOUNT => 5000000))
""".strip()

# ─── Stage 2: Load into structured raw table (as-is copy with metadata) ──────

SQL_LOAD_RAW = """
CREATE OR REPLACE TABLE raw.orders_raw AS
SELECT
    row_id,
    customer_id,
    full_name,
    email,
    phone,
    order_amount,
    order_date,
    status,
    country,
    payment_method,
    rating,
    _loaded_at,
    CURRENT_TIMESTAMP() AS _ingested_at,
    'seed_pipeline_v1' AS _source
FROM raw_landing.customers_raw
""".strip()

# ─── Transform 1: Data Cleansing (nulls, dedup, trim) ────────────────────────

SQL_T1_CLEANSE = """
CREATE OR REPLACE TABLE staging.orders_cleansed AS
SELECT DISTINCT
    row_id,
    customer_id,
    COALESCE(TRIM(full_name), 'Unknown') AS full_name,
    CASE
        WHEN email IS NULL THEN NULL
        WHEN email NOT LIKE '%@%.%' THEN NULL
        ELSE LOWER(TRIM(email))
    END AS email,
    CASE
        WHEN phone IS NULL THEN NULL
        WHEN LENGTH(REGEXP_REPLACE(phone, '[^0-9]', '')) < 10 THEN NULL
        ELSE phone
    END AS phone,
    GREATEST(order_amount, 0) AS order_amount,
    order_date,
    LOWER(TRIM(status)) AS status,
    UPPER(TRIM(country)) AS country,
    LOWER(TRIM(payment_method)) AS payment_method,
    CASE WHEN rating BETWEEN 1 AND 5 THEN rating ELSE NULL END AS rating,
    _loaded_at,
    _ingested_at,
    _source
FROM raw.orders_raw
WHERE customer_id IS NOT NULL
  AND order_date IS NOT NULL
""".strip()

# ─── Transform 2: PII Masking (email, phone, name) ───────────────────────────

SQL_T2_MASK = """
CREATE OR REPLACE TABLE staging.orders_masked AS
SELECT
    row_id,
    customer_id,
    CASE
        WHEN full_name = 'Unknown' THEN 'Unknown'
        ELSE LEFT(full_name, 1) || '***' || RIGHT(full_name, 1)
    END AS full_name_masked,
    full_name AS full_name_raw,
    CASE
        WHEN email IS NULL THEN NULL
        ELSE LEFT(email, 2) || '***@' || SPLIT_PART(email, '@', 2)
    END AS email_masked,
    email AS email_raw,
    CASE
        WHEN phone IS NULL THEN NULL
        ELSE LEFT(phone, 4) || '***-****'
    END AS phone_masked,
    phone AS phone_raw,
    order_amount,
    order_date,
    status,
    country,
    payment_method,
    rating,
    _loaded_at,
    _ingested_at,
    _source
FROM staging.orders_cleansed
""".strip()

# ─── Transform 3: Type Casting & Standardization ─────────────────────────────

SQL_T3_CAST = """
CREATE OR REPLACE TABLE staging.orders_standardized AS
SELECT
    row_id,
    customer_id,
    full_name_masked,
    email_masked,
    phone_masked,
    order_amount::DECIMAL(12,2) AS order_amount,
    order_date::DATE AS order_date,
    YEAR(order_date) AS order_year,
    MONTH(order_date) AS order_month,
    DAYOFWEEK(order_date) AS order_dow,
    status,
    CASE country
        WHEN 'US' THEN 'United States'
        WHEN 'UK' THEN 'United Kingdom'
        WHEN 'DE' THEN 'Germany'
        WHEN 'FR' THEN 'France'
        WHEN 'IN' THEN 'India'
        WHEN 'JP' THEN 'Japan'
        WHEN 'BR' THEN 'Brazil'
        WHEN 'AU' THEN 'Australia'
        ELSE country
    END AS country_name,
    country AS country_code,
    payment_method,
    COALESCE(rating, 0) AS rating,
    _loaded_at,
    _ingested_at
FROM staging.orders_masked
""".strip()

# ─── Transform 4: Business Logic (aggregation, derived columns) ──────────────

SQL_T4_BUSINESS = """
CREATE OR REPLACE TABLE analytics.customer_360 AS
SELECT
    customer_id,
    MAX(full_name_masked) AS customer_name,
    MAX(email_masked) AS email,
    MAX(phone_masked) AS phone,
    COUNT(*) AS total_orders,
    SUM(order_amount) AS lifetime_value,
    AVG(order_amount)::DECIMAL(12,2) AS avg_order_value,
    MIN(order_date) AS first_order_date,
    MAX(order_date) AS last_order_date,
    DATEDIFF('day', MAX(order_date), CURRENT_DATE()) AS days_since_last_order,
    SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
    SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
    SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) AS returned_count,
    ROUND(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END)::FLOAT / NULLIF(COUNT(*), 0) * 100, 2) AS cancel_rate_pct,
    MODE(country_name) AS primary_country,
    MODE(payment_method) AS preferred_payment,
    AVG(rating)::DECIMAL(3,1) AS avg_rating,
    CASE
        WHEN SUM(order_amount) >= 10000 THEN 'platinum'
        WHEN SUM(order_amount) >= 5000 THEN 'gold'
        WHEN SUM(order_amount) >= 1000 THEN 'silver'
        ELSE 'bronze'
    END AS customer_tier,
    CASE
        WHEN DATEDIFF('day', MAX(order_date), CURRENT_DATE()) <= 30 THEN 'active'
        WHEN DATEDIFF('day', MAX(order_date), CURRENT_DATE()) <= 90 THEN 'at_risk'
        ELSE 'churned'
    END AS engagement_status,
    CURRENT_TIMESTAMP() AS _processed_at
FROM staging.orders_standardized
GROUP BY customer_id
""".strip()

# ─── Transform 5: Data Quality Validation ────────────────────────────────────

SQL_T5_QUALITY = """
CREATE OR REPLACE TABLE analytics.customer_360_validated AS
SELECT
    c.*,
    CASE
        WHEN total_orders <= 0 THEN 'FAIL'
        WHEN lifetime_value < 0 THEN 'FAIL'
        WHEN customer_id IS NULL THEN 'FAIL'
        WHEN first_order_date > last_order_date THEN 'FAIL'
        ELSE 'PASS'
    END AS _quality_status,
    ARRAY_CONSTRUCT_COMPACT(
        CASE WHEN total_orders <= 0 THEN 'invalid_order_count' END,
        CASE WHEN lifetime_value < 0 THEN 'negative_lifetime_value' END,
        CASE WHEN customer_id IS NULL THEN 'missing_customer_id' END,
        CASE WHEN first_order_date > last_order_date THEN 'date_order_mismatch' END
    ) AS _quality_issues,
    CURRENT_TIMESTAMP() AS _validated_at
FROM analytics.customer_360 c
""".strip()

# ─── Stage 8: Load Final (write validated data to final analytics table) ──────

SQL_LOAD_FINAL = """
CREATE OR REPLACE TABLE analytics.customer_insights AS
SELECT
    customer_id,
    customer_name,
    email,
    phone,
    total_orders,
    lifetime_value,
    avg_order_value,
    first_order_date,
    last_order_date,
    days_since_last_order,
    delivered_count,
    cancelled_count,
    returned_count,
    cancel_rate_pct,
    primary_country,
    preferred_payment,
    avg_rating,
    customer_tier,
    engagement_status,
    _quality_status,
    _processed_at,
    _validated_at,
    CURRENT_TIMESTAMP() AS _published_at
FROM analytics.customer_360_validated
WHERE _quality_status = 'PASS'
""".strip()


# ─── Seed Functions ───────────────────────────────────────────────────────────


def seed_workspace_and_user(db: DBSession) -> None:
    """Create the prerequisite Workspace and User records."""
    existing_workspace = db.query(Workspace).filter(Workspace.id == WORKSPACE_ID).first()
    existing_user = db.query(User).filter(User.id == ACTOR_ID).first()

    if existing_workspace and existing_user:
        print("  ✓ Workspace and User already exist")
        return

    # Temporarily disable FK triggers to break the circular dependency
    db.execute(sa_text("ALTER TABLE workspaces DISABLE TRIGGER ALL"))
    db.execute(sa_text("ALTER TABLE users DISABLE TRIGGER ALL"))

    if not existing_workspace:
        db.execute(sa_text("""
            INSERT INTO workspaces (id, name, slug, description, plan, status, owner_id, member_count, settings, created_at, updated_at, created_by, updated_by, deleted_at)
            VALUES (
                :id, :name, :slug, :description, :plan, :status, :owner_id, :member_count, '{}'::jsonb,
                NOW(), NOW(), NULL, NULL, NULL
            )
            ON CONFLICT (id) DO NOTHING
        """), {
            "id": str(WORKSPACE_ID),
            "name": "DataAgentX Dev",
            "slug": "dataagentx-dev",
            "description": "Local development workspace",
            "plan": "enterprise",
            "status": "active",
            "owner_id": str(ACTOR_ID),
            "member_count": 1,
        })
        print("  ✓ Created Workspace: DataAgentX Dev")

    if not existing_user:
        db.execute(sa_text("""
            INSERT INTO users (id, workspace_id, email, name, status, external_id, mfa_enabled, preferences, created_at, updated_at, created_by, updated_by, deleted_at)
            VALUES (
                :id, :workspace_id, :email, :name, :status, :external_id, :mfa_enabled, '{}'::jsonb,
                NOW(), NOW(), NULL, NULL, NULL
            )
            ON CONFLICT (id) DO NOTHING
        """), {
            "id": str(ACTOR_ID),
            "workspace_id": str(WORKSPACE_ID),
            "email": "karthik@dataagentx.ai",
            "name": "Karthik",
            "status": "active",
            "external_id": "seed-user-karthik",
            "mfa_enabled": False,
        })
        print("  ✓ Created User: Karthik")

    db.execute(sa_text("ALTER TABLE workspaces ENABLE TRIGGER ALL"))
    db.execute(sa_text("ALTER TABLE users ENABLE TRIGGER ALL"))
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
            {"id": NODE_STAGE, "type": "sql", "label": "Stage Source Data"},
            {"id": NODE_LOAD_RAW, "type": "sql", "label": "Load Raw Table"},
            {"id": NODE_T1_CLEANSE, "type": "sql", "label": "T1: Data Cleansing"},
            {"id": NODE_T2_MASK, "type": "sql", "label": "T2: PII Masking"},
            {"id": NODE_T3_CAST, "type": "sql", "label": "T3: Standardize"},
            {"id": NODE_T4_BUSINESS, "type": "sql", "label": "T4: Business Logic"},
            {"id": NODE_T5_QUALITY, "type": "sql", "label": "T5: Quality Check"},
            {"id": NODE_LOAD_FINAL, "type": "sql", "label": "Load Final Table"},
        ],
        "connections": [
            {"source": NODE_STAGE, "target": NODE_LOAD_RAW},
            {"source": NODE_LOAD_RAW, "target": NODE_T1_CLEANSE},
            {"source": NODE_T1_CLEANSE, "target": NODE_T2_MASK},
            {"source": NODE_T2_MASK, "target": NODE_T3_CAST},
            {"source": NODE_T3_CAST, "target": NODE_T4_BUSINESS},
            {"source": NODE_T4_BUSINESS, "target": NODE_T5_QUALITY},
            {"source": NODE_T5_QUALITY, "target": NODE_LOAD_FINAL},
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
        name="ELT Pipeline - Customer 360",
        description="Full ELT: stage source → load raw → 5 transforms (cleanse, mask, cast, business, quality) → final analytics table",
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
        (NODE_STAGE, SQL_STAGE),
        (NODE_LOAD_RAW, SQL_LOAD_RAW),
        (NODE_T1_CLEANSE, SQL_T1_CLEANSE),
        (NODE_T2_MASK, SQL_T2_MASK),
        (NODE_T3_CAST, SQL_T3_CAST),
        (NODE_T4_BUSINESS, SQL_T4_BUSINESS),
        (NODE_T5_QUALITY, SQL_T5_QUALITY),
        (NODE_LOAD_FINAL, SQL_LOAD_FINAL),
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
    print("║  DataAgentX — Seed Snowflake ELT Pipeline Data      ║")
    print("╚══════════════════════════════════════════════════════╝\n")

    if not SNOWFLAKE_CONFIG["pat_token"]:
        print("❌ ERROR: SNOWFLAKE_PAT_TOKEN env var is not set.")
        sys.exit(1)

    print(f"  Snowflake Account: {SNOWFLAKE_CONFIG['account']}")
    print(f"  Snowflake User:    {SNOWFLAKE_CONFIG['user']}")
    print(f"  Snowflake Role:    {SNOWFLAKE_CONFIG['role']}")
    print(f"  Warehouse:         {SNOWFLAKE_CONFIG['warehouse']}")
    print(f"  Database:          {SNOWFLAKE_CONFIG['database']}")
    print(f"  Schema:            {SNOWFLAKE_CONFIG['schema']}")
    print()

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
        print("\n✅ Seed complete!")
        print(f"\n  Pipeline ID: {PIPELINE_ID}")
        print(f"  Runtime ID:  {RUNTIME_ID}")
        print(f"\n  Now run: python /app/scripts/run_snowflake_pipeline.py\n")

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
