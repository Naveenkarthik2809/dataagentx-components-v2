"""Add table-output, rewrite-table, and table-update node types.

Revision ID: 0016
Revises: 0015
Create Date: 2026-05-21

Adds three destination node types for transformation pipelines:
- table-output: INSERT/APPEND into an existing table
- rewrite-table: CREATE OR REPLACE TABLE AS SELECT (full refresh)
- table-update: MERGE INTO with configurable join/update logic
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy import Text

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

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

TABLE_OUTPUT_FIELDS = [
    {
        "name": "preview_sql",
        "type": "toggle",
        "label": "Preview SQL",
        "description": "Show generated SQL without executing",
        "defaultValue": False,
        "order": 1,
    },
    {
        "name": "warehouse",
        "type": "select",
        "label": "Warehouse",
        "description": "Compute warehouse to use",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 2,
    },
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "description": "Target database",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "disabled": True,
        "order": 3,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "description": "Target schema",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 4,
    },
    {
        "name": "table",
        "type": "select",
        "label": "Target Table",
        "description": "Table to write data into",
        "options": [],
        "validation": {"required": True},
        "order": 5,
    },
    {
        "name": "fix_data_types",
        "type": "select",
        "label": "Fix data type mismatches",
        "description": "Automatically cast source columns to match target schema",
        "defaultValue": "no",
        "options": [
            {"label": "No", "value": "no"},
            {"label": "Yes", "value": "yes"},
        ],
        "order": 6,
    },
    {
        "name": "column_mapping",
        "type": "text",
        "label": "Column mapping",
        "description": "Map source columns to target columns (leave empty for auto-map)",
        "defaultValue": "",
        "order": 7,
    },
    {
        "name": "order_by",
        "type": "text",
        "label": "Order by",
        "description": "Optional ORDER BY clause for the INSERT SELECT",
        "defaultValue": "",
        "validation": {"required": False},
        "order": 8,
    },
    {
        "name": "write_mode",
        "type": "select",
        "label": "Write mode",
        "description": "Append rows or truncate table first",
        "defaultValue": "append",
        "options": [
            {"label": "Append", "value": "append"},
            {"label": "Truncate", "value": "truncate"},
        ],
        "order": 9,
    },
]

REWRITE_TABLE_FIELDS = [
    {
        "name": "preview_sql",
        "type": "toggle",
        "label": "Preview SQL",
        "description": "Show generated SQL without executing",
        "defaultValue": False,
        "order": 1,
    },
    {
        "name": "warehouse",
        "type": "select",
        "label": "Warehouse",
        "description": "Compute warehouse to use",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 2,
    },
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "description": "Target database",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "disabled": True,
        "order": 3,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "description": "Target schema",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 4,
    },
    {
        "name": "table",
        "type": "text",
        "label": "Target table",
        "description": "Table name to create or replace",
        "validation": {"required": True},
        "order": 5,
    },
    {
        "name": "order_by",
        "type": "text",
        "label": "Order by",
        "description": "Optional ORDER BY clause",
        "defaultValue": "",
        "validation": {"required": False},
        "order": 6,
    },
]

TABLE_UPDATE_FIELDS = [
    {
        "name": "preview_sql",
        "type": "toggle",
        "label": "Preview SQL",
        "description": "Show generated SQL without executing",
        "defaultValue": False,
        "order": 1,
    },
    {
        "name": "warehouse",
        "type": "select",
        "label": "Warehouse",
        "description": "Compute warehouse to use",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 2,
    },
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "description": "Target database",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "disabled": True,
        "order": 3,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "description": "Target schema",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 4,
    },
    {
        "name": "table",
        "type": "select",
        "label": "Target table",
        "description": "Table to merge/update into",
        "options": [],
        "validation": {"required": True},
        "order": 5,
    },
    {
        "name": "target_alias",
        "type": "text",
        "label": "Target alias",
        "description": "Alias for the target table in the MERGE statement",
        "defaultValue": "target",
        "order": 6,
    },
    {
        "name": "source_alias",
        "type": "text",
        "label": "Source alias",
        "description": "Alias for the source data in the MERGE statement",
        "defaultValue": "input",
        "order": 7,
    },
    {
        "name": "join_expression",
        "type": "text",
        "label": "Join expression",
        "description": "ON condition for MERGE (e.g. target.id = input.id)",
        "validation": {"required": True},
        "order": 8,
    },
    {
        "name": "when_matched",
        "type": "text",
        "label": "When matched",
        "description": "Optional additional WHEN MATCHED condition",
        "defaultValue": "",
        "validation": {"required": False},
        "order": 9,
    },
    {
        "name": "update_mapping",
        "type": "text",
        "label": "Update mapping",
        "description": "SET clause for matched rows (e.g. target.name = input.name)",
        "validation": {"required": True},
        "order": 10,
    },
    {
        "name": "include_not_matched",
        "type": "select",
        "label": "Include not matched",
        "description": "Insert rows from source that have no match in target",
        "defaultValue": "no",
        "options": [
            {"label": "No", "value": "no"},
            {"label": "Yes", "value": "yes"},
        ],
        "order": 11,
    },
]


def upgrade() -> None:
    op.bulk_insert(
        node_type_definitions_table,
        [
            {
                "node_type": "table-output",
                "base_type": "bridge",
                "label": "Table Output",
                "description": "Write data into an existing table (append or truncate+insert)",
                "icon": "output",
                "category": "bridge",
                "default_config": {
                    "preview_sql": False,
                    "warehouse": "",
                    "database": "",
                    "schema": "",
                    "table": "",
                    "fix_data_types": "no",
                    "column_mapping": "",
                    "order_by": "",
                    "write_mode": "append",
                },
                "supported_pipeline_types": ["transformation"],
                "is_active": True,
                "sort_order": 14,
            },
            {
                "node_type": "rewrite-table",
                "base_type": "bridge",
                "label": "Rewrite Table",
                "description": "Replace table with fresh data via CREATE OR REPLACE TABLE AS SELECT",
                "icon": "table_rows",
                "category": "bridge",
                "default_config": {
                    "preview_sql": False,
                    "warehouse": "",
                    "database": "",
                    "schema": "",
                    "table": "",
                    "order_by": "",
                },
                "supported_pipeline_types": ["transformation"],
                "is_active": True,
                "sort_order": 15,
            },
            {
                "node_type": "table-update",
                "base_type": "bridge",
                "label": "Table Update",
                "description": "Modify existing rows using MERGE INTO",
                "icon": "edit_note",
                "category": "bridge",
                "default_config": {
                    "preview_sql": False,
                    "warehouse": "",
                    "database": "",
                    "schema": "",
                    "table": "",
                    "target_alias": "target",
                    "source_alias": "input",
                    "join_expression": "",
                    "when_matched": "",
                    "update_mapping": "",
                    "include_not_matched": "no",
                },
                "supported_pipeline_types": ["transformation"],
                "is_active": True,
                "sort_order": 16,
            },
        ],
    )

    op.bulk_insert(
        node_config_schemas_table,
        [
            {"node_type": "table-output", "fields": TABLE_OUTPUT_FIELDS},
            {"node_type": "rewrite-table", "fields": REWRITE_TABLE_FIELDS},
            {"node_type": "table-update", "fields": TABLE_UPDATE_FIELDS},
        ],
    )


def downgrade() -> None:
    op.execute(
        "DELETE FROM node_config_schemas WHERE node_type IN "
        "('table-output', 'rewrite-table', 'table-update')"
    )
    op.execute(
        "DELETE FROM node_type_definitions WHERE node_type IN "
        "('table-output', 'rewrite-table', 'table-update')"
    )
