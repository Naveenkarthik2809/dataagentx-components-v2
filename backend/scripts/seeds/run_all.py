"""
Run all seed scripts — single command to populate all catalog data.

All seeds are idempotent (safe to run multiple times).

Usage:
    docker compose exec fastapi python /app/scripts/seeds/run_all.py

Seeds (in order):
    1. system_runtimes     — Execution runtime providers (Snowflake, Databricks, etc.)
    2. connector_catalog   — Available data connectors (PostgreSQL, MySQL, S3, etc.)
    3. node_type_definitions — Pipeline canvas node types (131+ variants)
    4. node_config_schemas — Field definitions for node configuration UIs
    5. code_templates      — Code generation templates for pipeline nodes
"""

import os
import sys
import time

# Ensure app modules are importable
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.core.database import SessionLocal


def main():
    print("\n╔══════════════════════════════════════════════════════╗")
    print("║  DataAgentX — Seed All Catalog Data                  ║")
    print("╚══════════════════════════════════════════════════════╝\n")

    start = time.time()
    db = SessionLocal()

    try:
        # 1. System Runtimes
        print("[1/3] Seeding system_runtimes ...")
        from scripts.seeds.seed_system_runtimes import seed as seed_runtimes
        count = seed_runtimes(db)
        db.commit()
        print(f"  ✓ {count} runtime(s) inserted (existing skipped)\n")

        # 2. Connector Catalog
        print("[2/3] Seeding connector_catalog ...")
        from scripts.seeds.seed_connector_catalog import seed as seed_connectors
        count = seed_connectors(db)
        db.commit()
        print(f"  ✓ {count} connector(s) upserted\n")

        # 3. Node Type Definitions
        print("[3/5] Seeding node_type_definitions ...")
        from scripts.seeds.seed_node_types import seed as seed_nodes
        count = seed_nodes(db)
        db.commit()
        print(f"  ✓ {count} node type(s) upserted\n")

        # 4. Node Config Schemas
        print("[4/5] Seeding node_config_schemas ...")
        from scripts.seeds.seed_node_config_schemas import seed as seed_schemas
        count = seed_schemas(db)
        db.commit()
        print(f"  ✓ {count} config schema(s) upserted\n")

        # 5. Code Templates
        print("[5/5] Seeding code_templates ...")
        from scripts.seeds.seed_code_templates import seed as seed_templates
        count = seed_templates(db)
        db.commit()
        print(f"  ✓ {count} code template(s) upserted\n")

        elapsed = time.time() - start
        print("─" * 56)
        print(f"\n✅ All seeds complete in {elapsed:.1f}s")
        print("   Tables seeded: system_runtimes, connector_catalog, node_type_definitions, node_config_schemas, code_templates\n")

    except Exception as e:
        db.rollback()
        print(f"\n❌ Seed failed: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        db.close()


if __name__ == "__main__":
    main()
