"""
Seed connector_catalog — available connector types for data sources.

Idempotent: upserts by slug (updates existing, inserts new).
Delegates to the existing seed_connectors.py script logic.
"""

import json

from sqlalchemy import text
from sqlalchemy.orm import Session


def seed(db: Session) -> int:
    """Seed connector_catalog. Returns count of upserted records."""
    from scripts.seeds.connector_definitions import CONNECTOR_DEFS

    upserted = 0
    for connector in CONNECTOR_DEFS:
        exists = db.execute(
            text("SELECT 1 FROM connector_catalog WHERE slug = :slug"),
            {"slug": connector["slug"]},
        ).first()

        params = {
            "slug": connector["slug"],
            "name": connector["name"],
            "icon": connector["icon"],
            "category": connector["category"],
            "version": connector["version"],
            "status": connector["status"],
            "description": connector["description"],
            "capabilities": json.dumps(connector["capabilities"]),
        }

        if exists:
            db.execute(
                text(
                    "UPDATE connector_catalog SET "
                    "name = :name, icon = :icon, category = :category, "
                    "version = :version, status = :status, "
                    "description = :description, capabilities = CAST(:capabilities AS jsonb), "
                    "updated_at = now() "
                    "WHERE slug = :slug"
                ),
                params,
            )
        else:
            db.execute(
                text(
                    "INSERT INTO connector_catalog (slug, name, icon, category, version, status, description, capabilities) "
                    "VALUES (:slug, :name, :icon, :category, :version, :status, :description, CAST(:capabilities AS jsonb))"
                ),
                params,
            )
        upserted += 1

    return upserted
