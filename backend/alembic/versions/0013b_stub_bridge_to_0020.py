"""Stub bridge — represents migrations 0014-0020 applied directly to DB.

This file exists solely to close the gap between the last migration file
(0013) and the current DB version (0020). It performs no operations.

Revision ID: 0020
Revises: 0013
Create Date: 2026-06-04
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0020"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
