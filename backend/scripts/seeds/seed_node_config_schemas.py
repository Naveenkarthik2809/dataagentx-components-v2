"""
Seed node_config_schemas — field definitions for pipeline node configuration UIs.

Idempotent: upserts by node_type (updates existing, inserts new).
Loads data from seed_data/node-config-schemas.json.
"""

import json
import os

from sqlalchemy import text
from sqlalchemy.orm import Session

SEED_FILE = os.path.join(
    os.path.dirname(__file__), "..", "..", "seed_data", "node-config-schemas.json"
)


def seed(db: Session) -> int:
    """Seed node_config_schemas. Returns count of upserted records."""
    with open(SEED_FILE, "r", encoding="utf-8") as f:
        schemas = json.load(f)

    upserted = 0
    for schema in schemas:
        node_type = schema["node_type"]
        fields_json = json.dumps(schema["fields"])

        exists = db.execute(
            text("SELECT 1 FROM node_config_schemas WHERE node_type = :node_type"),
            {"node_type": node_type},
        ).first()

        if exists:
            db.execute(
                text(
                    "UPDATE node_config_schemas SET "
                    "fields = CAST(:fields AS jsonb), "
                    "updated_at = now() "
                    "WHERE node_type = :node_type"
                ),
                {"fields": fields_json, "node_type": node_type},
            )
        else:
            db.execute(
                text(
                    "INSERT INTO node_config_schemas (node_type, fields) "
                    "VALUES (:node_type, CAST(:fields AS jsonb))"
                ),
                {"fields": fields_json, "node_type": node_type},
            )
        upserted += 1

    return upserted
