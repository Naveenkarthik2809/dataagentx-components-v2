"""Add partial_failure to transfer_runs status constraint.

Supports parallel branch execution where some branches succeed and others fail.

Revision ID: 0014
Revises: 0013
Create Date: 2026-06-04
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0014"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Drop old constraint and add updated one with partial_failure
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled', 'partial_failure')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled')",
    )
