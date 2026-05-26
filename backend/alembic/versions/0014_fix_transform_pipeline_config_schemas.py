"""Fix config schemas for transform-pipeline transform nodes.

Revision ID: 0014
Revises: 0013
Create Date: 2026-05-25

Corrects the field definitions for transform-pipeline:filter,
transform-pipeline:null-handling, and transform-pipeline:deduplication:
- filter: filterColumn, filterOperator (with code values), filterValue
- null-handling: nullColumns (multi-select), nullStrategy (drop/static), staticValue
  - removes the erroneous "filterValue" field
- deduplication: keyColumns (multi-select), keepStrategy (first/last)
  - removes the erroneous "orderByColumn" and "filterValue" fields
"""
import json
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0014"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


FILTER_FIELDS = [
    {
        "name": "filterColumn",
        "type": "select",
        "label": "Filter Column",
        "description": "Column to filter on",
        "options": [],
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "filterOperator",
        "type": "select",
        "label": "Operator",
        "description": "Comparison operator for the filter",
        "options": [
            {"label": "Equal To", "value": "eq"},
            {"label": "Not Equal To", "value": "neq"},
            {"label": "Greater Than", "value": "gt"},
            {"label": "Less Than", "value": "lt"},
            {"label": "Greater Than or Equal To", "value": "gte"},
            {"label": "Less Than or Equal To", "value": "lte"},
            {"label": "Contains", "value": "contains"},
            {"label": "In", "value": "in"},
        ],
        "defaultValue": "eq",
        "validation": {"required": True},
        "order": 2,
    },
    {
        "name": "filterValue",
        "type": "text",
        "label": "Filter Value",
        "description": "Value to compare against",
        "validation": {"required": True},
        "order": 3,
    },
]

NULL_HANDLING_FIELDS = [
    {
        "name": "nullColumns",
        "type": "multi-select",
        "label": "Target Columns",
        "description": "Columns to apply null handling on",
        "options": [],
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "nullStrategy",
        "type": "select",
        "label": "Null Strategy",
        "description": "How to handle null values",
        "options": [
            {"label": "Static Value", "value": "static"},
            {"label": "Drop Row", "value": "drop"},
            {"label": "Forward Fill", "value": "forward_fill"},
            {"label": "Backward Fill", "value": "backward_fill"},
        ],
        "defaultValue": "static",
        "validation": {"required": True},
        "order": 2,
    },
    {
        "name": "staticValue",
        "type": "text",
        "label": "Fill Value",
        "description": "Value to use when strategy is Static Value",
        "validation": {"required": False},
        "order": 3,
    },
]

DEDUPLICATION_FIELDS = [
    {
        "name": "keyColumns",
        "type": "multi-select",
        "label": "Key Columns",
        "description": "Columns that define uniqueness for deduplication",
        "options": [],
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "keepStrategy",
        "type": "select",
        "label": "Keep Strategy",
        "description": "Which duplicate row to keep",
        "options": [
            {"label": "First", "value": "first"},
            {"label": "Last", "value": "last"},
        ],
        "defaultValue": "first",
        "validation": {"required": True},
        "order": 2,
    },
]


def upgrade() -> None:
    conn = op.get_bind()

    # Ensure the referenced node types exist in node_type_definitions (FK target).
    # These are normally populated by the seed script, but the migration must be
    # self-contained so it can run on a fresh database.
    node_type_defs = [
        ("transform-pipeline:filter", "transform", "Filter", "transform", "Filter rows based on column conditions"),
        ("transform-pipeline:null-handling", "transform", "Null Handling", "transform", "Handle null values in columns"),
        ("transform-pipeline:deduplication", "transform", "Deduplication", "transform", "Remove duplicate rows"),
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
        ("transform-pipeline:filter", FILTER_FIELDS),
        ("transform-pipeline:null-handling", NULL_HANDLING_FIELDS),
        ("transform-pipeline:deduplication", DEDUPLICATION_FIELDS),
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
                    "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb) WHERE node_type = :nt"
                ),
                {"fields": fields_json, "nt": node_type},
            )
        else:
            conn.execute(
                sa.text(
                    "INSERT INTO node_config_schemas (node_type, fields) VALUES (:nt, CAST(:fields AS jsonb))"
                ),
                {"fields": fields_json, "nt": node_type},
            )


def downgrade() -> None:
    op.execute(
        "DELETE FROM node_config_schemas WHERE node_type IN ("
        "  'transform-pipeline:filter',"
        "  'transform-pipeline:null-handling',"
        "  'transform-pipeline:deduplication'"
        ")"
    )
