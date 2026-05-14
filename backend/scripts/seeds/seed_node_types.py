"""
Seed node_type_definitions — pipeline canvas node type catalog (131 variants).

Idempotent: upserts by node_type (updates existing, inserts new).
Pulls data from the migration 0007 definitions.
"""

import json

from sqlalchemy import text
from sqlalchemy.orm import Session


def seed(db: Session) -> int:
    """Seed node_type_definitions. Returns count of upserted records."""
    # Import the node type definitions from the migration file
    import sys
    import os
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "alembic", "versions"))

    # Import the full 131-node catalog from migration 0007
    from importlib import import_module
    spec = import_module("0007_seed_full_node_type_catalog")
    NODE_TYPE_DEFINITIONS = spec.NODE_TYPE_DEFINITIONS

    upserted = 0
    for node_def in NODE_TYPE_DEFINITIONS:
        exists = db.execute(
            text("SELECT 1 FROM node_type_definitions WHERE node_type = :node_type"),
            {"node_type": node_def["node_type"]},
        ).first()

        params = {
            "node_type": node_def["node_type"],
            "base_type": node_def["base_type"],
            "label": node_def["label"],
            "description": node_def.get("description", ""),
            "icon": node_def.get("icon", ""),
            "category": node_def["category"],
            "default_config": json.dumps(node_def.get("default_config", {})),
            "supported_pipeline_types": node_def.get("supported_pipeline_types", []),
            "is_active": node_def.get("is_active", True),
            "sort_order": node_def.get("sort_order", 0),
        }

        if exists:
            db.execute(
                text(
                    "UPDATE node_type_definitions SET "
                    "base_type = :base_type, label = :label, description = :description, "
                    "icon = :icon, category = :category, "
                    "default_config = CAST(:default_config AS jsonb), "
                    "supported_pipeline_types = :supported_pipeline_types, "
                    "is_active = :is_active, sort_order = :sort_order, "
                    "updated_at = now() "
                    "WHERE node_type = :node_type"
                ),
                params,
            )
        else:
            db.execute(
                text(
                    "INSERT INTO node_type_definitions "
                    "(node_type, base_type, label, description, icon, category, "
                    "default_config, supported_pipeline_types, is_active, sort_order) "
                    "VALUES (:node_type, :base_type, :label, :description, :icon, :category, "
                    "CAST(:default_config AS jsonb), :supported_pipeline_types, :is_active, :sort_order)"
                ),
                params,
            )
        upserted += 1

    return upserted
