"""Add missing columns: execution_status, branch_drafts, code_modified.

These columns are defined in the models but were never added by a migration
(likely part of deleted revisions 0017-0019).

Revision ID: 0017
Revises: 0016
Create Date: 2026-07-09
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0017"
down_revision: Union[str, None] = "0016"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # pipeline_projects: execution_status
    op.add_column(
        "pipeline_projects",
        sa.Column("execution_status", JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
    )

    # pipelines: branch_drafts
    op.add_column(
        "pipelines",
        sa.Column("branch_drafts", JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
    )

    # pipeline_components: code_modified
    op.add_column(
        "pipeline_components",
        sa.Column("code_modified", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )


def downgrade() -> None:
    op.drop_column("pipeline_components", "code_modified")
    op.drop_column("pipelines", "branch_drafts")
    op.drop_column("pipeline_projects", "execution_status")
