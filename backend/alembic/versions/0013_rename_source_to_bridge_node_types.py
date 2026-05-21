"""Rename source/target to bridge in table-input and multi-table-input node types.

Revision ID: 0013
Revises: 0012
Create Date: 2026-05-21
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0013"
down_revision: Union[str, None] = "0012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("""
        UPDATE node_type_definitions
        SET base_type = 'bridge', category = 'bridge'
        WHERE node_type IN ('table-input', 'multi-table-input')
    """)

    op.execute("""
        UPDATE node_config_schemas
        SET fields = (
            SELECT jsonb_agg(
                CASE
                    WHEN elem->>'name' = 'table'
                        THEN jsonb_set(elem, '{label}', '"Bridge Table"')
                    WHEN elem->>'name' = 'add_source_table'
                        THEN jsonb_set(
                            jsonb_set(elem, '{label}', '"Add Bridge Table"'),
                            '{description}', '"Include a column identifying the bridge table name"'
                        )
                    ELSE elem
                END
            )
            FROM jsonb_array_elements(fields) AS elem
        )
        WHERE node_type IN ('table-input', 'multi-table-input')
    """)


def downgrade() -> None:
    op.execute("""
        UPDATE node_type_definitions
        SET base_type = 'source', category = 'input'
        WHERE node_type IN ('table-input', 'multi-table-input')
    """)
