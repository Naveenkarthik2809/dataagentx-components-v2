"""
Run all seed scripts — single command to populate required data.

All seeds are idempotent (safe to run multiple times).

Usage:
    docker compose exec fastapi python /app/scripts/seeds/run_all.py

Seeds:
    1. system_runtimes — Execution runtime providers (Snowflake, Databricks, etc.)

Note: Connectors, node types, config schemas, and code templates
are now served from in-code factory registries — no seeding required.
"""

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.core.database import SessionLocal


def main():
    print("\n╔══════════════════════════════════════════════════════╗")
    print("║  DataAgentX — Seed Data                              ║")
    print("╚══════════════════════════════════════════════════════╝\n")

    start = time.time()
    db = SessionLocal()

    try:
        print("[1/1] Seeding system_runtimes ...")
        from scripts.seeds.seed_system_runtimes import seed as seed_runtimes
        count = seed_runtimes(db)
        db.commit()
        print(f"  ✓ {count} runtime(s) inserted (existing skipped)\n")

        elapsed = time.time() - start
        print("─" * 56)
        print(f"\n✅ All seeds complete in {elapsed:.1f}s\n")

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
