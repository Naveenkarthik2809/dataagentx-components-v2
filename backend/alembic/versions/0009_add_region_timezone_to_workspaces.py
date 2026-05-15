"""Add region and timezone columns to workspaces table.

Revision ID: 0009
Revises: 0008
Create Date: 2026-05-20

Changes to the workspaces table:
- Add region (TEXT, nullable)
- Add timezone (TEXT, nullable)
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0009"
down_revision: Union[str, None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("workspaces", sa.Column("region", sa.Text(), nullable=True))
    op.add_column("workspaces", sa.Column("timezone", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("workspaces", "timezone")
    op.drop_column("workspaces", "region")
