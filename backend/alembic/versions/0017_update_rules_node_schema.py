"""Update rules node schema with business-rules field type.

Revision ID: 0017
Revises: 0016
Create Date: 2026-05-27

Replaces the simple ruleSet/failAction/customExpression fields with a single
business-rules field that opens a dedicated modal for nested rule building.
"""
import json
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0017"
down_revision: Union[str, None] = "0016"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


NEW_RULES_FIELDS = [
    {
        "name": "businessRules",
        "type": "business-rules",
        "label": "Business Rules",
        "description": "Configure business rules with nested conditions and code editor",
        "validation": {"required": False},
        "order": 1,
    },
]

OLD_RULES_FIELDS = [
    {
        "name": "ruleSet",
        "type": "select",
        "label": "Rule Set",
        "description": "Select a predefined rule set to apply",
        "options": [
            {"label": "Data Quality Rules", "value": "data-quality"},
            {"label": "Business Validation", "value": "business-validation"},
            {"label": "Compliance Rules", "value": "compliance"},
            {"label": "Custom Rules", "value": "custom"},
        ],
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "failAction",
        "type": "select",
        "label": "On Failure",
        "description": "Action to take when a rule fails",
        "options": [
            {"label": "Reject Row", "value": "reject"},
            {"label": "Flag Row", "value": "flag"},
            {"label": "Halt Pipeline", "value": "halt"},
        ],
        "defaultValue": "flag",
        "order": 2,
    },
    {
        "name": "customExpression",
        "type": "textarea",
        "label": "Custom Rule Expression",
        "description": "SQL expression for custom rule validation",
        "visibleWhen": {"field": "ruleSet", "operator": "eq", "value": "custom"},
        "validation": {"minLength": 1},
        "order": 3,
    },
]


def upgrade() -> None:
    conn = op.get_bind()

    # Ensure node type definition exists
    exists = conn.execute(
        sa.text("SELECT 1 FROM node_type_definitions WHERE node_type = :nt"),
        {"nt": "rules"},
    ).fetchone()
    if not exists:
        conn.execute(
            sa.text(
                "INSERT INTO node_type_definitions (node_type, base_type, label, category, description) "
                "VALUES (:nt, :base_type, :label, :category, :description)"
            ),
            {
                "nt": "rules",
                "base_type": "rules",
                "label": "Rules",
                "category": "rules",
                "description": "Apply business logic and validation rules",
            },
        )

    fields_json = json.dumps(NEW_RULES_FIELDS)
    schema_exists = conn.execute(
        sa.text("SELECT node_type FROM node_config_schemas WHERE node_type = :nt"),
        {"nt": "rules"},
    ).fetchone()

    if schema_exists:
        conn.execute(
            sa.text(
                "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
                "updated_at = now() WHERE node_type = :nt"
            ),
            {"fields": fields_json, "nt": "rules"},
        )
    else:
        conn.execute(
            sa.text(
                "INSERT INTO node_config_schemas (node_type, fields) "
                "VALUES (:nt, CAST(:fields AS jsonb))"
            ),
            {"fields": fields_json, "nt": "rules"},
        )


def downgrade() -> None:
    conn = op.get_bind()
    fields_json = json.dumps(OLD_RULES_FIELDS)

    conn.execute(
        sa.text(
            "UPDATE node_config_schemas SET fields = CAST(:fields AS jsonb), "
            "updated_at = now() WHERE node_type = :nt"
        ),
        {"fields": fields_json, "nt": "rules"},
    )
