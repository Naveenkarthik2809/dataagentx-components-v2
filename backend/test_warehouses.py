"""Temporary script to list Snowflake warehouses."""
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
    df = session.sql("SHOW WAREHOUSES")
    rows = df.collect()
    print(f"Found {len(rows)} warehouse(s):")
    print()
    for row in rows:
        name = row["name"]
        size = row["size"]
        state = row["state"]
        auto_suspend = row["auto_suspend"]
        auto_resume = row["auto_resume"]
        print(f"  Name: {name}")
        print(f"  Size: {size}")
        print(f"  State: {state}")
        print(f"  Auto-suspend: {auto_suspend}")
        print(f"  Auto-resume: {auto_resume}")
        print()
finally:
    if hasattr(provider, "close_session"):
        provider.close_session()
    db.close()
