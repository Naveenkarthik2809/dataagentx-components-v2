"""Add code_modified boolean column to pipeline_components.

Tracks whether the user manually edited code in the Files view.
When True, backend skips auto-regeneration and uses the user's code as-is.

Revision ID: 0020
Revises: 0019
Create Date: 2026-06-02
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0020"
down_revision: Union[str, None] = "0019"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "pipeline_components",
        sa.Column("code_modified", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )


def downgrade() -> None:
    op.drop_column("pipeline_components", "code_modified")
