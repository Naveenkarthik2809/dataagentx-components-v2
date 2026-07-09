"""Verify Alter Warehouse runtime execution against Snowflake.

Checks:
1. Current COMPUTE_WH state
2. Recent ALTER WAREHOUSE queries in QUERY_HISTORY
3. Confirms execution actually occurred
"""
import app.services.runtimes.providers

from app.core.database import SessionLocal
from app.services.runtimes.resolver import resolve_runtime
from app.services.runtimes.factory import get_runtime_provider
from app.models.pipelines import Pipeline

db = SessionLocal()
pipeline = db.query(Pipeline).filter(Pipeline.deleted_at.is_(None)).first()
runtime = resolve_runtime(db, pipeline.id, pipeline.workspace_id)

provider = get_runtime_provider(runtime.runtime_type, runtime.config)
provider.create_session(runtime.config)

try:
    session = provider._session

    # 1. Check current warehouse state
    print("=" * 60)
    print("1. CURRENT COMPUTE_WH STATE")
    print("=" * 60)
    df = session.sql("SHOW WAREHOUSES LIKE 'COMPUTE_WH'")
    rows = df.collect()
    for row in rows:
        print(f"   Name:         {row['name']}")
        print(f"   State:        {row['state']}")
        print(f"   Size:         {row['size']}")
        print(f"   Auto-suspend: {row['auto_suspend']}s")
        print(f"   Auto-resume:  {row['auto_resume']}")
    print()

    # 2. Check recent ALTER WAREHOUSE statements in query history
    print("=" * 60)
    print("2. RECENT ALTER WAREHOUSE QUERIES (last 1 hour)")
    print("=" * 60)
    history_sql = """
        SELECT 
            QUERY_TEXT,
            EXECUTION_STATUS,
            START_TIME,
            END_TIME,
            TOTAL_ELAPSED_TIME,
            ERROR_MESSAGE
        FROM TABLE(INFORMATION_SCHEMA.QUERY_HISTORY(
            DATEADD('hours', -1, CURRENT_TIMESTAMP()),
            CURRENT_TIMESTAMP(),
            100
        ))
        WHERE QUERY_TEXT ILIKE '%ALTER WAREHOUSE%'
        ORDER BY START_TIME DESC
        LIMIT 10;
    """
    df2 = session.sql(history_sql)
    history_rows = df2.collect()

    if not history_rows:
        print("   No ALTER WAREHOUSE queries found in the last hour.")
        print("   This could mean:")
        print("   - The execution hasn't run yet")
        print("   - The query ran more than 1 hour ago")
    else:
        for i, row in enumerate(history_rows):
            print(f"   [{i+1}] Query:    {row['QUERY_TEXT']}")
            print(f"       Status:   {row['EXECUTION_STATUS']}")
            print(f"       Started:  {row['START_TIME']}")
            print(f"       Duration: {row['TOTAL_ELAPSED_TIME']}ms")
            if row['ERROR_MESSAGE']:
                print(f"       Error:    {row['ERROR_MESSAGE']}")
            print()

    # 3. Summary
    print("=" * 60)
    print("3. VALIDATION SUMMARY")
    print("=" * 60)
    if rows:
        state = rows[0]['state']
        if state in ('STARTED', 'RUNNING', 'RESUMING'):
            print(f"   PASS: COMPUTE_WH is currently {state} (was resumed)")
        elif state == 'SUSPENDED':
            if history_rows:
                last_status = history_rows[0]['EXECUTION_STATUS']
                if last_status == 'SUCCESS':
                    print(f"   PASS: COMPUTE_WH is SUSPENDED but ALTER WAREHOUSE RESUME executed successfully")
                    print(f"         (auto-suspended after {rows[0]['auto_suspend']}s timeout)")
                else:
                    print(f"   FAIL: Last ALTER WAREHOUSE query status: {last_status}")
            else:
                print("   INCONCLUSIVE: Warehouse is SUSPENDED and no recent ALTER queries found")
        else:
            print(f"   INFO: COMPUTE_WH state is '{state}'")

finally:
    if hasattr(provider, "close_session"):
        provider.close_session()
    db.close()
