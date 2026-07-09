"""
Migration: Add variable_defaults JSONB column to prompts table.
Run once: python -m scripts.migrate_add_variable_defaults
"""

from app.core.database import engine
from sqlalchemy import text


def run():
    with engine.connect() as conn:
        conn.execute(text("""
            ALTER TABLE prompts
            ADD COLUMN IF NOT EXISTS variable_defaults JSONB NOT NULL DEFAULT '{}'::jsonb;
        """))
        conn.commit()
        print("Migration complete: variable_defaults column added to prompts table.")


if __name__ == "__main__":
    run()
