"""Quick script to check node types in a pipeline draft."""
from app.db import get_engine
from sqlalchemy.orm import Session
from sqlalchemy import text

engine = get_engine()
with Session(engine) as db:
    result = db.execute(text("SELECT id, drafts FROM pipelines WHERE id::text LIKE '%9a7a51ba%' LIMIT 1"))
    row = result.fetchone()
    if row:
        drafts = row[1]
        if drafts:
            draft = drafts[-1] if isinstance(drafts, list) else drafts
            nodes = draft.get("nodes", [])
            for n in nodes:
                nid = n.get("id", "?")
                ntype = n.get("type", "")
                ndata = n.get("data", {})
                node_type_from_data = ndata.get("node_type", "")
                print(f"{nid} | type={ntype} | data.node_type={node_type_from_data}")
    else:
        print("Pipeline not found")
