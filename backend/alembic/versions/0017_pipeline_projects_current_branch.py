"""Add current_branch column and remove environment from pipeline_projects.

- current_branch: Tracks which Git branch the project is currently on (default 'main').
- environment: Removed — environments are now managed via Git branches (main=prod, dev=dev).

Revision ID: 0017
Revises: 0016
"""

from alembic import op
import sqlalchemy as sa

# revision identifiers
revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Add current_branch
    op.add_column(
        "pipeline_projects",
        sa.Column(
            "current_branch",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'main'"),
        ),
    )
    # Drop environment check constraint and column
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
