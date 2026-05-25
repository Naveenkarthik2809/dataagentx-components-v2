"""Add mapping node type to node_type_definitions.

Revision ID: 0011
Revises: 0010
Create Date: 2026-05-20

Adds the "mapping" node type to the join-parse category.
This node enables 1-to-1 column mapping between source and target schemas.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy import Text

# revision identifiers, used by Alembic.
revision: str = "0011"
down_revision: Union[str, None] = "0010"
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
    # Insert the mapping node type definition
    op.bulk_insert(
        node_type_definitions_table,
        [
            {
                "node_type": "mapping",
                "base_type": "transform",
                "label": "Mapping",
                "description": "1-to-1 column mapping between source and target schemas",
                "icon": "swap_horiz",
                "category": "join-parse",
                "default_config": {
                    "transformType": "mapping",
                    "nodeMode": "input-output",
                    "mappingConfig": {
                        "sourceSchema": None,
                        "targetSchema": None,
                        "mappings": [],
                    },
                },
                "supported_pipeline_types": ["orchestration", "transformation"],
                "is_active": True,
                "sort_order": 11,
            },
        ],
    )

    # Insert the config schema for the mapping node
    op.bulk_insert(
        node_config_schemas_table,
        [
            {
                "node_type": "mapping",
                "fields": [
                    {
                        "name": "sourceSchema",
                        "type": "select",
                        "label": "Source Schema",
                        "description": "Select the source table to map columns from",
                        "options": [],
                        "validation": {"required": True},
                        "order": 1,
                    },
                    {
                        "name": "targetSchema",
                        "type": "select",
                        "label": "Target Schema",
                        "description": "Select the target table to map columns to",
                        "options": [],
                        "validation": {"required": True},
                        "order": 2,
                    },
                    {
                        "name": "mappings",
                        "type": "key-value-list",
                        "label": "Column Mappings",
                        "description": "1-to-1 column mappings from source to target",
                        "validation": {},
                        "order": 3,
                    },
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM node_config_schemas WHERE node_type = 'mapping'")
    op.execute("DELETE FROM node_type_definitions WHERE node_type = 'mapping'")
