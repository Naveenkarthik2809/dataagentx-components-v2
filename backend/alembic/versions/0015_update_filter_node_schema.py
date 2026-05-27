"""Update filter node schema with filter-conditions and code-editor fields.

Revision ID: 0015
Revises: 0014
Create Date: 2026-05-27

Replaces the simple filterColumn/filterOperator/filterValue fields with:
- filterConditions: table UI for multiple filter conditions (type: filter-conditions)
- combineCondition: AND/OR selector for combining conditions (type: select)
- customFilter: code editor modal with language switching (type: code-editor)
"""
import json
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


NEW_FILTER_FIELDS = [
    {
        "name": "filterConditions",
        "type": "filter-conditions",
        "label": "Filter Conditions",
        "description": "Define multiple filter conditions using a table UI",
        "validation": {"required": False},
        "order": 1,
    },
    {
        "name": "combineCondition",
        "type": "select",
        "label": "Combine Condition",
        "description": "How to combine multiple filter conditions",
        "options": [
            {"label": "AND", "value": "and"},
            {"label": "OR", "value": "or"},
        ],
        "defaultValue": "and",
        "validation": {"required": False},
        "order": 2,
    },
    {
        "name": "customFilter",
        "type": "code-editor",
        "label": "Custom Filter",
        "description": "Write a custom filter expression using code editor",
        "validation": {"required": False},
        "order": 3,
    },
]

OLD_FILTER_FIELDS = [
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


def upgrade() -> None:
    conn = op.get_bind()
    fields_json = json.dumps(NEW_FILTER_FIELDS)

    existing = conn.execute(
        sa.text("SELECT node_type FROM node_config_schemas WHERE node_type = :nt"),
        {"nt": "transform-pipeline:filter"},
    ).fetchone()

    if existing:
        conn.execute(
            sa.text(
                "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
                "updated_at = now() WHERE node_type = :nt"
            ),
            {"fields": fields_json, "nt": "transform-pipeline:filter"},
        )
    else:
        # Ensure node type definition exists
        nt_exists = conn.execute(
            sa.text("SELECT 1 FROM node_type_definitions WHERE node_type = :nt"),
            {"nt": "transform-pipeline:filter"},
        ).fetchone()
        if not nt_exists:
            conn.execute(
                sa.text(
                    "INSERT INTO node_type_definitions (node_type, base_type, label, category, description) "
                    "VALUES (:nt, :base_type, :label, :category, :description)"
                ),
                {
                    "nt": "transform-pipeline:filter",
                    "base_type": "transform",
                    "label": "Filter",
                    "category": "transform",
                    "description": "Filter rows based on column conditions",
                },
            )
        conn.execute(
            sa.text(
                "INSERT INTO node_config_schemas (node_type, fields) "
                "VALUES (:nt, CAST(:fields AS jsonb))"
            ),
            {"fields": fields_json, "nt": "transform-pipeline:filter"},
        )


def downgrade() -> None:
    conn = op.get_bind()
    fields_json = json.dumps(OLD_FILTER_FIELDS)

    conn.execute(
        sa.text(
            "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
            "updated_at = now() WHERE node_type = :nt"
        ),
        {"fields": fields_json, "nt": "transform-pipeline:filter"},
    )
