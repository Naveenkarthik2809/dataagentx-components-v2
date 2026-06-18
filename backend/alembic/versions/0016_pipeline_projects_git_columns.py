"""Add repository_url and git_provider columns to pipeline_projects.

Revision ID: 0016
Revises: 0015
Create Date: 2026-06-18
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("pipeline_projects", sa.Column("repository_url", sa.Text(), nullable=True))
    op.add_column("pipeline_projects", sa.Column("git_provider", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("pipeline_projects", "git_provider")
    op.drop_column("pipeline_projects", "repository_url")
