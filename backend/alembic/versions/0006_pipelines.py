"""Create pipelines and pipeline_components tables.

Revision ID: 0007
Revises: 0006
Create Date: 2026-05-25
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "pipelines",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pipeline_project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("pipeline_type", sa.Text(), nullable=False, server_default=sa.text("'orchestration'")),
        sa.Column("system_runtime_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("environment", sa.Text(), nullable=False),
        sa.Column("schedule", sa.Text(), nullable=True),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("success_rate", sa.Numeric(5, 2), nullable=True),
        sa.Column("avg_duration_ms", sa.Integer(), nullable=True),
        sa.Column("drafts", postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["pipeline_project_id"], ["pipeline_projects.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["system_runtime_id"], ["system_runtimes.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("status IN ('active', 'paused', 'failed', 'draft')", name="ck_pipelines_status"),
        sa.CheckConstraint("environment IN ('DEV', 'STAGING', 'PROD')", name="ck_pipelines_environment"),
        sa.CheckConstraint("pipeline_type IN ('orchestration', 'transformation')", name="ck_pipelines_pipeline_type"),
    )
    op.create_index("idx_pipelines_workspace", "pipelines", ["workspace_id"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_pipelines_pipeline_project", "pipelines", ["pipeline_project_id"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_pipelines_runtime", "pipelines", ["system_runtime_id"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_pipelines_status", "pipelines", ["workspace_id", "status"], postgresql_where=sa.text("deleted_at IS NULL"))

    op.create_table(
        "pipeline_components",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pipeline_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("node_id", sa.Text(), nullable=False),
        sa.Column("code", sa.Text(), nullable=True),
        sa.Column("language", sa.Text(), nullable=False, server_default=sa.text("'sql'")),
        sa.Column("config", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("node_timeout_ms", sa.Integer(), nullable=True),
        sa.Column("code_modified", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["pipeline_id"], ["pipelines.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.UniqueConstraint("workspace_id", "pipeline_id", "node_id", name="uq_pipeline_components_node"),
    )
    op.create_index("idx_pipeline_components_pipeline", "pipeline_components", ["pipeline_id"], postgresql_where=sa.text("deleted_at IS NULL"))


def downgrade() -> None:
    op.drop_table("pipeline_components")
    op.drop_table("pipelines")
