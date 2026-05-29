"""
Seed code_templates — code generation templates for pipeline nodes.

Idempotent: upserts by (template_key, language) using ON CONFLICT.
Loads data from seed_data/code-templates/*.json.
"""

import json
import os
import glob

from sqlalchemy import text
from sqlalchemy.orm import Session

SEED_DIR = os.path.join(
    os.path.dirname(__file__), "..", "..", "seed_data", "code-templates"
)

# Map language filename to language key
LANGUAGE_MAP = {
    "sql-templates.json": "sql",
    "python-templates.json": "python",
    "yaml-templates.json": "yaml",
    "json-templates.json": "json",
    "snowsql-templates.json": "snowsql",
    "snowpark-templates.json": "snowpark",
}

# Category mapping for template keys
CATEGORY_MAP = {
    "table_input": "bridge",
    "table_output": "bridge",
    "rewrite_table": "bridge",
    "table_update": "bridge",
    "multi_table_input": "bridge",
    "exposure": "source-target",
    "model": "source-target",
}


def seed(db: Session) -> int:
    """Seed code_templates. Returns count of upserted records."""
    upserted = 0

    for filename, language in LANGUAGE_MAP.items():
        filepath = os.path.join(SEED_DIR, filename)
        if not os.path.exists(filepath):
            continue

        with open(filepath, "r", encoding="utf-8") as f:
            templates = json.load(f)

        for template_key, template in templates.items():
            category = CATEGORY_MAP.get(template_key, "transform")

            db.execute(
                text(
                    "INSERT INTO code_templates (id, template_key, language, template, category, description) "
                    "VALUES (gen_uuid_v7(), :key, :language, :template, :category, :description) "
                    "ON CONFLICT (template_key, language) DO UPDATE "
                    "SET template = EXCLUDED.template, category = EXCLUDED.category"
                ),
                {
                    "key": template_key,
                    "language": language,
                    "template": template,
                    "category": category,
                    "description": f"Seeded {template_key} ({language})",
                },
            )
            upserted += 1

    return upserted
