"""Add gitlab to workspace_service_configs service_type check constraint.

Revision ID: 0016
Revises: 0015
Create Date: 2026-06-17
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Drop old check constraint and create updated one with 'gitlab'
    op.drop_constraint("ck_wsc_service_type", "workspace_service_configs", type_="check")
    op.create_check_constraint(
        "ck_wsc_service_type",
        "workspace_service_configs",
        "service_type IN ('github', 'gitlab', 'snowflake', 'postgres', 'mysql', 'mongodb', "
        "'api', 'http', 's3', 'file', 'bigquery', 'quickbooks', 'salesforce')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_wsc_service_type", "workspace_service_configs", type_="check")
    op.create_check_constraint(
        "ck_wsc_service_type",
        "workspace_service_configs",
        "service_type IN ('github', 'snowflake', 'postgres', 'mysql', 'mongodb', "
        "'api', 'http', 's3', 'file', 'bigquery', 'quickbooks', 'salesforce')",
    )
