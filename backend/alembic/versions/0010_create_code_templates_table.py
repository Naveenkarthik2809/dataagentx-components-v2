"""Create code_templates table and seed data from JSON template files.

Revision ID: 0010
Revises: 0009
Create Date: 2025-01-20

Creates the code_templates table with all columns and a unique constraint
on (template_key, language). Seeds the table with data from the frontend
JSON template files (sql, python, yaml, json, snowsql).
"""

from typing import Sequence, Union
import json
from pathlib import Path

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "0010"
down_revision: Union[str, None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ── Table reference for op.bulk_insert() ─────────────────────────────────────

code_templates_table = sa.table(
    "code_templates",
    sa.column("template_key", sa.Text()),
    sa.column("language", sa.Text()),
    sa.column("template", sa.Text()),
    sa.column("category", sa.Text()),
    sa.column("description", sa.Text()),
)


# ── Category derivation logic ─────────────────────────────────────────────────

PREFIX_MAP = {
    "source_": "source",
    "ddl_": "ddl",
    "transaction_": "transaction",
    "logic_": "logic",
    "prepare_": "prepare",
    "join_": "join",
    "tp_": "transform-pipeline",
    "action_": "action",
}


def derive_category(template_key: str) -> str:
    """Derive category from template_key prefix."""
    for prefix, category in PREFIX_MAP.items():
        if template_key.startswith(prefix):
            return category
    return "transform"


# ── JSON file loading ─────────────────────────────────────────────────────────

# Template files are located in backend/seed_data/code-templates/ (copied from
# frontend/lib/pipeline-workspace/code-templates/ for Docker accessibility).
# Inside Docker, /app is the backend root.
TEMPLATES_DIR = (
    Path(__file__).resolve().parent.parent.parent
    / "seed_data"
    / "code-templates"
)

# Map of filename to language
TEMPLATE_FILES = {
    "sql-templates.json": "sql",
    "python-templates.json": "python",
    "yaml-templates.json": "yaml",
    "json-templates.json": "json",
    "snowsql-templates.json": "snowsql",
}


def load_seed_data() -> list[dict]:
    """Load all template JSON files and build seed rows."""
    rows = []
    for filename, language in TEMPLATE_FILES.items():
        filepath = TEMPLATES_DIR / filename
        with open(filepath, "r", encoding="utf-8") as f:
            templates = json.load(f)
        for template_key, template_value in templates.items():
            rows.append(
                {
                    "template_key": template_key,
                    "language": language,
                    "template": template_value,
                    "category": derive_category(template_key),
                    "description": "",
                }
            )
    return rows


# ── Migration operations ──────────────────────────────────────────────────────


def upgrade() -> None:
    # Create the code_templates table
    op.create_table(
        "code_templates",
        sa.Column(
            "id",
            sa.UUID(),
            primary_key=True,
            server_default=sa.text("gen_uuid_v7()"),
        ),
        sa.Column("template_key", sa.Text(), nullable=False),
        sa.Column("language", sa.Text(), nullable=False),
        sa.Column("template", sa.Text(), nullable=False),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column(
            "description", sa.Text(), nullable=False, server_default=sa.text("''")
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint(
            "template_key", "language", name="uq_code_templates_key_language"
        ),
    )

    # Seed data from JSON template files
    rows = load_seed_data()
    op.bulk_insert(code_templates_table, rows)


def downgrade() -> None:
    op.drop_table("code_templates")
