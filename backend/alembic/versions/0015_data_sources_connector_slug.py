"""Add connector_slug column to data_sources table.

Revision ID: 0022
Revises: 0021
Create Date: 2026-06-04
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0022"
down_revision: Union[str, None] = "0021"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "data_sources",
        sa.Column("connector_slug", sa.Text(), nullable=True),
    )
    op.create_index(
        "idx_data_sources_connector",
        "data_sources",
        ["connector_slug"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("idx_data_sources_connector", table_name="data_sources")
    op.drop_column("data_sources", "connector_slug")
