"""Fix field types for table-input and multi-table-input node config schemas.

Revision ID: 0014
Revises: 0013
Create Date: 2026-05-21

Changes database and schema fields from "text" to "select" so the frontend's
runtime-aware field renderer injects the correct dropdown options automatically.
Also adds the "time_offset" field to table-input.
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0014"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


TABLE_INPUT_FIELDS = [
    {
        "name": "preview_sql",
        "type": "toggle",
        "label": "Preview SQL",
        "description": "Show generated SQL without executing",
        "defaultValue": False,
        "order": 1,
    },
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "description": "Runtime database name",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "disabled": True,
        "order": 2,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "description": "Runtime schema name",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 3,
    },
    {
        "name": "table",
        "type": "select",
        "label": "Target Table",
        "description": "Table to select data from",
        "options": [],
        "validation": {"required": True},
        "order": 4,
    },
    {
        "name": "columns",
        "type": "text",
        "label": "Column Names",
        "description": "Comma-separated column names (leave empty for SELECT *)",
        "defaultValue": "",
        "order": 5,
    },
    {
        "name": "time_offset",
        "type": "text",
        "label": "Time Offset",
        "description": "Optional time offset for incremental loads",
        "defaultValue": "",
        "validation": {"required": False},
        "order": 6,
    },
]

MULTI_TABLE_INPUT_FIELDS = [
    {
        "name": "preview_sql",
        "type": "toggle",
        "label": "Preview SQL",
        "description": "Show generated SQL without executing",
        "defaultValue": False,
        "order": 1,
    },
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "description": "Runtime database name",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "disabled": True,
        "order": 2,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "description": "Runtime schema name",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 3,
    },
    {
        "name": "pattern_type",
        "type": "select",
        "label": "Pattern Type",
        "description": "Method for matching table names",
        "defaultValue": "like",
        "options": [
            {"label": "Like", "value": "like"},
            {"label": "Regex", "value": "regex"},
            {"label": "Prefix", "value": "prefix"},
        ],
        "order": 4,
    },
    {
        "name": "pattern",
        "type": "text",
        "label": "Pattern",
        "description": "Table name matching expression (e.g. SALES_%)",
        "validation": {"required": True},
        "order": 5,
    },
    {
        "name": "cast_types",
        "type": "select",
        "label": "Cast Types",
        "description": "Cast all columns to VARCHAR for union compatibility",
        "defaultValue": "no",
        "options": [
            {"label": "No", "value": "no"},
            {"label": "Yes", "value": "yes"},
        ],
        "order": 6,
    },
    {
        "name": "add_source_table",
        "type": "select",
        "label": "Add Source Table",
        "description": "Include a column identifying the bridge table name",
        "defaultValue": "no",
        "options": [
            {"label": "No", "value": "no"},
            {"label": "Yes", "value": "yes"},
        ],
        "order": 7,
    },
    {
        "name": "columns",
        "type": "text",
        "label": "Columns",
        "description": "Comma-separated column names (leave empty for SELECT *)",
        "defaultValue": "",
        "order": 8,
    },
]


def upgrade() -> None:
    import json
    op.execute(
        f"""
        UPDATE node_config_schemas
        SET fields = '{json.dumps(TABLE_INPUT_FIELDS)}'::jsonb
        WHERE node_type = 'table-input'
        """
    )
    op.execute(
        f"""
        UPDATE node_config_schemas
        SET fields = '{json.dumps(MULTI_TABLE_INPUT_FIELDS)}'::jsonb
        WHERE node_type = 'multi-table-input'
        """
    )


def downgrade() -> None:
    pass
