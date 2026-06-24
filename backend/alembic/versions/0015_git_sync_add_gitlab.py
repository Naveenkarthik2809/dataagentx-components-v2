"""Add GitLab support and Git columns to pipeline_projects.

Changes:
- Add 'gitlab' to workspace_service_configs service_type check constraint
- Add repository_url column to pipeline_projects (Git repo URL)
- Add git_provider column to pipeline_projects ('github' or 'gitlab')
- Add current_branch column to pipeline_projects (default 'main')
- Drop environment column from pipeline_projects (environments are now Git branches)

Revision ID: 0015
Revises: 0014
Create Date: 2026-06-17
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add 'gitlab' to workspace_service_configs service_type constraint
    op.drop_constraint("ck_wsc_service_type", "workspace_service_configs", type_="check")
    op.create_check_constraint(
        "ck_wsc_service_type",
        "workspace_service_configs",
        "service_type IN ('github', 'gitlab', 'snowflake', 'postgres', 'mysql', 'mongodb', "
        "'api', 'http', 's3', 'file', 'bigquery', 'quickbooks', 'salesforce')",
    )

    # 2. Add Git columns to pipeline_projects
    op.add_column("pipeline_projects", sa.Column("repository_url", sa.Text(), nullable=True))
    op.add_column("pipeline_projects", sa.Column("git_provider", sa.Text(), nullable=True))

    # 3. Add current_branch column (tracks active Git branch, default 'main')
    op.add_column(
        "pipeline_projects",
        sa.Column(
            "current_branch",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'main'"),
        ),
    )

    # 4. Drop environment column (environments now managed via Git branches)
    op.drop_constraint("ck_pipeline_projects_env", "pipeline_projects", type_="check")
    op.drop_column("pipeline_projects", "environment")


def downgrade() -> None:
    # Re-add environment column
    op.add_column(
        "pipeline_projects",
        sa.Column(
            "environment",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'DEV'"),
        ),
    )
    op.create_check_constraint(
        "ck_pipeline_projects_env",
        "pipeline_projects",
        "environment IN ('DEV', 'STAGING', 'PROD')",
    )

    # Drop current_branch
    op.drop_column("pipeline_projects", "current_branch")

    # Drop Git columns
    op.drop_column("pipeline_projects", "git_provider")
    op.drop_column("pipeline_projects", "repository_url")

    # Revert service_type constraint (remove 'gitlab')
    op.drop_constraint("ck_wsc_service_type", "workspace_service_configs", type_="check")
    op.create_check_constraint(
        "ck_wsc_service_type",
        "workspace_service_configs",
        "service_type IN ('github', 'snowflake', 'postgres', 'mysql', 'mongodb', "
        "'api', 'http', 's3', 'file', 'bigquery', 'quickbooks', 'salesforce')",
    )
