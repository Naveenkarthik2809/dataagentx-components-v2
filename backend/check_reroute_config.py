"""Quick script to check reroute node config in the database."""
from app.core.database import SessionLocal
from app.models import PipelineComponent

db = SessionLocal()
comps = db.query(PipelineComponent).filter(PipelineComponent.node_id.like("node-178%")).all()
for c in comps:
    print(f"node_id={c.node_id}")
    cfg = c.config or {}
    branches = cfg.get("branches", [])
    print(f"  branches: {len(branches)}")
    for b in branches:
        print(f"    target_node_id={b.get('target_node_id')} label={b.get('label')} is_else={b.get('is_else')}")
        conds = b.get("conditions", [])
        print(f"    conditions: {len(conds)}")
        for cond in conds[:2]:
            print(f"      {cond}")
db.close()
