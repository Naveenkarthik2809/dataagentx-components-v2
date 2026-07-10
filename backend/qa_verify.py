"""QA Verification Script — checks warehouse state and recent query history.

Usage: docker exec dataagentx-fastapi-1 python qa_verify.py
"""
import app.services.runtimes.providers

from app.core.database import SessionLocal
from app.services.runtimes.resolver import resolve_runtime
from app.services.runtimes.factory import get_runtime_provider
from app.models.pipelines import Pipeline

db = SessionLocal()
p = db.query(Pipeline).filter(Pipeline.deleted_at.is_(None)).first()
rt = resolve_runtime(db, p.id, p.workspace_id)
prov = get_runtime_provider(rt.runtime_type, rt.config)
prov.create_session(rt.config)

try:
    session = prov._session

    # 1. Warehouse state
    print("=" * 60)
    print("WAREHOUSE STATE")
    print("=" * 60)
    rows = session.sql("SHOW WAREHOUSES LIKE 'COMPUTE_WH'").collect()
    for row in rows:
        d = row.asDict()
        print(f"  {d['name']}: state={d['state']}, size={d['size']}")
    print()

    # 2. Recent ALTER WAREHOUSE queries (last 10 minutes)
    print("=" * 60)
    print("RECENT ALTER WAREHOUSE QUERIES (last 10 min)")
    print("=" * 60)
    hist = session.sql("""
        SELECT QUERY_TEXT, EXECUTION_STATUS, TOTAL_ELAPSED_TIME, START_TIME
        FROM TABLE(INFORMATION_SCHEMA.QUERY_HISTORY(
            DATEADD('minutes', -10, CURRENT_TIMESTAMP()),
            CURRENT_TIMESTAMP(), 20
        ))
        WHERE QUERY_TEXT ILIKE '%ALTER WAREHOUSE%'
        ORDER BY START_TIME DESC
        LIMIT 5
    """).collect()
    if hist:
        for r in hist:
            d = r.asDict()
            print(f"  {d['EXECUTION_STATUS']} ({d['TOTAL_ELAPSED_TIME']}ms): {d['QUERY_TEXT'][:100]}")
    else:
        print("  No ALTER WAREHOUSE queries in last 10 minutes.")
    print()

    # 3. Recent INFORMATION_SCHEMA queries (for Assert External Table)
    print("=" * 60)
    print("RECENT ASSERTION QUERIES (last 10 min)")
    print("=" * 60)
    hist2 = session.sql("""
        SELECT QUERY_TEXT, EXECUTION_STATUS, TOTAL_ELAPSED_TIME, START_TIME
        FROM TABLE(INFORMATION_SCHEMA.QUERY_HISTORY(
            DATEADD('minutes', -10, CURRENT_TIMESTAMP()),
            CURRENT_TIMESTAMP(), 20
        ))
        WHERE QUERY_TEXT ILIKE '%INFORMATION_SCHEMA.COLUMNS%'
        ORDER BY START_TIME DESC
        LIMIT 5
    """).collect()
    if hist2:
        for r in hist2:
            d = r.asDict()
            print(f"  {d['EXECUTION_STATUS']} ({d['TOTAL_ELAPSED_TIME']}ms): {d['QUERY_TEXT'][:100]}")
    else:
        print("  No assertion queries in last 10 minutes.")

finally:
    prov.close_session()
    db.close()
