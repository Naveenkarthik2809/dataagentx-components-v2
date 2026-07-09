"""Add paused status to transfer_runs check constraints.

Adds "paused" as a valid value for the status and phase check constraints
on the transfer_runs table to support pipeline pause/resume functionality.

Revision ID: 0014
Revises: 0013
Create Date: 2026-06-15
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0014"
down_revision: Union[str, None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Update status constraint to include "paused"
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled', 'partial_failure', 'paused')",
    )

    # Update phase constraint to include "paused"
    op.drop_constraint("ck_transfer_runs_phase", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_phase",
        "transfer_runs",
        "phase IS NULL OR phase IN ('initialization', 'running', 'completed', 'failed', 'paused')",
    )


def downgrade() -> None:
    # Revert phase constraint to remove "paused"
    op.drop_constraint("ck_transfer_runs_phase", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_phase",
        "transfer_runs",
        "phase IS NULL OR phase IN ('initialization', 'running', 'completed', 'failed')",
    )

    # Revert status constraint to remove "paused"
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled', 'partial_failure')",
    )
