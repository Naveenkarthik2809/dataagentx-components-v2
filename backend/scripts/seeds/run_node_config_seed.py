"""Run just the node_config_schemas seed."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.core.database import SessionLocal
from scripts.seeds.seed_node_config_schemas import seed

db = SessionLocal()
try:
    count = seed(db)
    db.commit()
    print(f"✓ Upserted {count} node config schema(s)")
except Exception as e:
    db.rollback()
    print(f"✗ Failed: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)
finally:
    db.close()
