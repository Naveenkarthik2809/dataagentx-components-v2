"""Add partial_failure to transfer_runs status constraint and node_run to mode constraint.

Supports parallel branch execution where some branches succeed and others fail.
Supports individual node execution via Temporal workflow.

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
    # Drop old constraints and add updated ones
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled', 'partial_failure')",
    )

    op.drop_constraint("ck_transfer_runs_mode", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_mode",
        "transfer_runs",
        "mode IN ('run', 'dry_run', 'node_run')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_transfer_runs_status", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_status",
        "transfer_runs",
        "status IN ('success', 'failed', 'running', 'cancelled')",
    )

    op.drop_constraint("ck_transfer_runs_mode", "transfer_runs", type_="check")
    op.create_check_constraint(
        "ck_transfer_runs_mode",
        "transfer_runs",
        "mode IN ('run', 'dry_run')",
    )
