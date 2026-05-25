"""Add table-input and multi-table-input node types.

Revision ID: 0012
Revises: 0011
Create Date: 2026-05-21

Adds the "table-input" and "multi-table-input" node types to the input category.
These nodes generate SQL SELECT statements at execution time against the workspace
runtime, serving as data source entry points in transformation pipelines.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy import Text

# revision identifiers, used by Alembic.
revision: str = "0012"
down_revision: Union[str, None] = "0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ── Table references for op.bulk_insert() ────────────────────────────────────

node_type_definitions_table = sa.table(
    "node_type_definitions",
    sa.column("node_type", sa.Text()),
    sa.column("base_type", sa.Text()),
    sa.column("label", sa.Text()),
    sa.column("description", sa.Text()),
    sa.column("icon", sa.Text()),
    sa.column("category", sa.Text()),
    sa.column("default_config", JSONB()),
    sa.column("supported_pipeline_types", ARRAY(Text)),
    sa.column("is_active", sa.Boolean()),
    sa.column("sort_order", sa.Integer()),
)

node_config_schemas_table = sa.table(
    "node_config_schemas",
    sa.column("node_type", sa.Text()),
    sa.column("fields", JSONB()),
)


def upgrade() -> None:
    # Insert the table-input and multi-table-input node type definitions
    op.bulk_insert(
        node_type_definitions_table,
        [
            {
                "node_type": "table-input",
                "base_type": "bridge",
                "label": "Table Input",
                "description": "Load data from a single runtime table",
                "icon": "table_view",
                "category": "bridge",
                "default_config": {
                    "preview_sql": False,
                    "database": "",
                    "schema": "",
                    "table": "",
                    "columns": "",
                },
                "supported_pipeline_types": ["transformation"],
                "is_active": True,
                "sort_order": 12,
            },
            {
                "node_type": "multi-table-input",
                "base_type": "bridge",
                "label": "Multi Table Input",
                "description": "Load and union data from pattern-matched tables",
                "icon": "table_chart",
                "category": "bridge",
                "default_config": {
                    "preview_sql": False,
                    "database": "",
                    "schema": "",
                    "pattern_type": "like",
                    "pattern": "",
                    "cast_types": False,
                    "add_source_table": False,
                    "columns": "",
                },
                "supported_pipeline_types": ["transformation"],
                "is_active": True,
                "sort_order": 13,
            },
        ],
    )

    # Insert the config schemas for both node types
    op.bulk_insert(
        node_config_schemas_table,
        [
            {
                "node_type": "table-input",
                "fields": [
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
                        "type": "text",
                        "label": "Database",
                        "description": "Runtime database name",
                        "placeholder": "Environment Default",
                        "defaultValue": "",
                        "order": 2,
                    },
                    {
                        "name": "schema",
                        "type": "text",
                        "label": "Schema",
                        "description": "Runtime schema name",
                        "placeholder": "Environment Default",
                        "defaultValue": "",
                        "order": 3,
                    },
                    {
                        "name": "table",
                        "type": "select",
                        "label": "Bridge Table",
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
                ],
            },
            {
                "node_type": "multi-table-input",
                "fields": [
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
                        "type": "text",
                        "label": "Database",
                        "description": "Runtime database name",
                        "placeholder": "Environment Default",
                        "defaultValue": "",
                        "order": 2,
                    },
                    {
                        "name": "schema",
                        "type": "text",
                        "label": "Schema",
                        "description": "Runtime schema name",
                        "placeholder": "Environment Default",
                        "defaultValue": "",
                        "order": 3,
                    },
                    {
                        "name": "pattern_type",
                        "type": "select",
                        "label": "Pattern Type",
                        "description": "Method for matching table names",
                        "defaultValue": "like",
                        "options": [{"label": "LIKE", "value": "like"}],
                        "order": 4,
                    },
                    {
                        "name": "pattern",
                        "type": "text",
                        "label": "Pattern",
                        "description": "Table name matching expression (e.g., 'SALES_%')",
                        "validation": {"required": True},
                        "order": 5,
                    },
                    {
                        "name": "cast_types",
                        "type": "toggle",
                        "label": "Cast Types",
                        "description": "Cast all columns to VARCHAR for union compatibility",
                        "defaultValue": False,
                        "order": 6,
                    },
                    {
                        "name": "add_source_table",
                        "type": "toggle",
                        "label": "Add Bridge Table",
                        "description": "Include a column identifying the bridge table name",
                        "defaultValue": False,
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
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute(
        "DELETE FROM node_config_schemas WHERE node_type IN "
        "('table-input', 'multi-table-input')"
    )
    op.execute(
        "DELETE FROM node_type_definitions WHERE node_type IN "
        "('table-input', 'multi-table-input')"
    )
