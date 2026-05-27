"""Update script/custom node schemas to use code-editor field type.

Revision ID: 0018
Revises: 0017
Create Date: 2026-05-27

Replaces textarea code fields with code-editor fields that open a Monaco
editor modal with language switching for:
- custom: removes separate language select + textarea, uses single code-editor
- sql-script: replaces textarea with code-editor
- sql-statement: replaces textarea with code-editor
"""
import json
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0018"
down_revision: Union[str, None] = "0017"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


CUSTOM_FIELDS = [
    {
        "name": "code",
        "type": "code-editor",
        "label": "Code",
        "description": "Click to open code editor and write your script",
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "description",
        "type": "text",
        "label": "Description",
        "description": "Brief description of what this custom node does",
        "validation": {"maxLength": 256},
        "order": 2,
    },
]

SQL_SCRIPT_FIELDS = [
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "options": [],
        "validation": {"required": False},
        "order": 1,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "options": [],
        "validation": {"required": False},
        "order": 2,
    },
    {
        "name": "code",
        "type": "code-editor",
        "label": "SQL Code",
        "description": "Click to open code editor and write SQL",
        "validation": {"required": True},
        "order": 3,
    },
    {
        "name": "executionMode",
        "type": "select",
        "label": "Execution Mode",
        "options": [
            {"label": "Sequential", "value": "sequential"},
            {"label": "Parallel", "value": "parallel"},
        ],
        "defaultValue": "sequential",
        "order": 4,
    },
]

SQL_STATEMENT_FIELDS = [
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "options": [],
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "options": [],
        "validation": {"required": True},
        "order": 2,
    },
    {
        "name": "sqlCode",
        "type": "code-editor",
        "label": "SQL Code",
        "description": "Click to open code editor and write SQL",
        "validation": {"required": True},
        "order": 3,
    },
    {
        "name": "executionMode",
        "type": "select",
        "label": "Execution Mode",
        "description": "How to execute the statement",
        "options": [
            {"label": "Sequential", "value": "sequential"},
            {"label": "Parallel", "value": "parallel"},
        ],
        "defaultValue": "sequential",
        "order": 4,
    },
]

# Old schemas for downgrade
OLD_CUSTOM_FIELDS = [
    {"name": "language", "type": "select", "label": "Language", "description": "Code language for the custom node",
     "options": [{"label": "SQL", "value": "sql"}, {"label": "Python", "value": "python"}],
     "defaultValue": "sql", "validation": {"required": True}, "order": 1},
    {"name": "code", "type": "textarea", "label": "Code", "description": "Custom code to execute",
     "validation": {"required": True, "minLength": 1}, "order": 2},
    {"name": "description", "type": "text", "label": "Description",
     "description": "Brief description of what this custom node does",
     "validation": {"maxLength": 256}, "order": 3},
]

OLD_SQL_SCRIPT_FIELDS = [
    {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": False}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": False}, "order": 2},
    {"name": "code", "type": "textarea", "label": "SQL Code", "validation": {"required": True}, "order": 3},
    {"name": "executionMode", "type": "select", "label": "Execution Mode",
     "options": [{"label": "Sequential", "value": "sequential"}, {"label": "Parallel", "value": "parallel"}],
     "defaultValue": "sequential", "order": 4},
]

OLD_SQL_STATEMENT_FIELDS = [
    {"name": "database", "type": "select", "label": "Database", "options": [], "validation": {"required": True}, "order": 1},
    {"name": "schema", "type": "select", "label": "Schema", "options": [], "validation": {"required": True}, "order": 2},
    {"name": "sqlCode", "type": "textarea", "label": "SQL Code", "description": "SQL statement to execute",
     "validation": {"required": True}, "order": 3},
    {"name": "executionMode", "type": "select", "label": "Execution Mode", "description": "How to execute the statement",
     "options": [{"label": "Sequential", "value": "sequential"}, {"label": "Parallel", "value": "parallel"}],
     "defaultValue": "sequential", "order": 4},
]


def upgrade() -> None:
    conn = op.get_bind()

    # Ensure node type definitions exist
    node_type_defs = [
        ("custom", "custom", "Custom", "custom", "Custom code node"),
        ("sql-script", "custom", "SQL Script", "custom", "Execute SQL scripts"),
        ("sql-statement", "custom", "SQL Statement", "custom", "Execute SQL statements"),
    ]

    for nt, base_type, label, category, description in node_type_defs:
        exists = conn.execute(
            sa.text("SELECT 1 FROM node_type_definitions WHERE node_type = :nt"),
            {"nt": nt},
        ).fetchone()
        if not exists:
            conn.execute(
                sa.text(
                    "INSERT INTO node_type_definitions (node_type, base_type, label, category, description) "
                    "VALUES (:nt, :base_type, :label, :category, :description)"
                ),
                {"nt": nt, "base_type": base_type, "label": label, "category": category, "description": description},
            )

    schemas = [
        ("custom", CUSTOM_FIELDS),
        ("sql-script", SQL_SCRIPT_FIELDS),
        ("sql-statement", SQL_STATEMENT_FIELDS),
    ]

    for node_type, fields in schemas:
        fields_json = json.dumps(fields)
        existing = conn.execute(
            sa.text("SELECT node_type FROM node_config_schemas WHERE node_type = :nt"),
            {"nt": node_type},
        ).fetchone()

        if existing:
            conn.execute(
                sa.text(
                    "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
                    "updated_at = now() WHERE node_type = :nt"
                ),
                {"fields": fields_json, "nt": node_type},
            )
        else:
            conn.execute(
                sa.text(
                    "INSERT INTO node_config_schemas (node_type, fields) "
                    "VALUES (:nt, CAST(:fields AS jsonb))"
                ),
                {"fields": fields_json, "nt": node_type},
            )


def downgrade() -> None:
    conn = op.get_bind()

    rollback_schemas = [
        ("custom", OLD_CUSTOM_FIELDS),
        ("sql-script", OLD_SQL_SCRIPT_FIELDS),
        ("sql-statement", OLD_SQL_STATEMENT_FIELDS),
    ]

    for node_type, fields in rollback_schemas:
        fields_json = json.dumps(fields)
        conn.execute(
            sa.text(
                "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
                "updated_at = now() WHERE node_type = :nt"
            ),
            {"fields": fields_json, "nt": node_type},
        )
