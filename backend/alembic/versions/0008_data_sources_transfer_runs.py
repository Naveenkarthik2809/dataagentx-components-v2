"""Create data_sources and transfer_runs tables.

Revision ID: 0008
Revises: 0007
Create Date: 2026-05-25
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "data_sources",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("connection_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("direction", sa.Text(), nullable=True),
        sa.Column("type", sa.Text(), nullable=True),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("sync_mode", sa.Text(), nullable=True),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("record_count", sa.BigInteger(), nullable=True),
        sa.Column("sync_config", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("write_config", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("objects", postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("auth_config", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["connection_id"], ["connector_catalog.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("direction IS NULL OR direction IN ('source', 'destination')", name="ck_data_sources_direction"),
        sa.CheckConstraint("status IN ('healthy', 'syncing', 'failed', 'paused', 'active', 'inactive', 'error')", name="ck_data_sources_status"),
        sa.CheckConstraint("sync_mode IS NULL OR sync_mode IN ('full_refresh', 'incremental', 'cdc')", name="ck_data_sources_sync_mode"),
    )
    op.create_index("idx_data_sources_workspace", "data_sources", ["workspace_id"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_data_sources_connection", "data_sources", ["connection_id"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_data_sources_project", "data_sources", ["project_id"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_data_sources_direction", "data_sources", ["workspace_id", "direction"], postgresql_where=sa.text("deleted_at IS NULL"))

    op.create_table(
        "transfer_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("runner_type", sa.Text(), nullable=False),
        sa.Column("runner_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("mode", sa.Text(), nullable=False, server_default=sa.text("'run'")),
        sa.Column("phase", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("triggered_by", sa.Text(), nullable=False),
        sa.Column("metrics", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("tasks", postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("runner_type IN ('inbound', 'outbound', 'test', 'pipeline', 'agent')", name="ck_transfer_runs_runner_type"),
        sa.CheckConstraint("status IN ('success', 'failed', 'running', 'cancelled')", name="ck_transfer_runs_status"),
        sa.CheckConstraint("mode IN ('run', 'dry_run')", name="ck_transfer_runs_mode"),
        sa.CheckConstraint("phase IS NULL OR phase IN ('initialization', 'running', 'completed', 'failed')", name="ck_transfer_runs_phase"),
        sa.CheckConstraint("triggered_by IN ('manual', 'schedule', 'api', 'pipeline')", name="ck_transfer_runs_triggered_by"),
    )
    op.create_index("idx_transfer_runs_runner", "transfer_runs", ["runner_type", "runner_id", "started_at"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_transfer_runs_workspace", "transfer_runs", ["workspace_id", "started_at"], postgresql_where=sa.text("deleted_at IS NULL"))
    op.create_index("idx_transfer_runs_status", "transfer_runs", ["workspace_id", "status"], postgresql_where=sa.text("deleted_at IS NULL"))


def downgrade() -> None:
    op.drop_table("transfer_runs")
    op.drop_table("data_sources")
