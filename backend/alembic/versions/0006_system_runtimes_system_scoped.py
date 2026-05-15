"""Make system_runtimes system-scoped and seed default runtimes.

Revision ID: 0006
Revises: 0005
Create Date: 2026-05-13

Changes:
- Drops the old workspace-scoped system_runtimes table
- Recreates it as a system-level table (no workspace_id)
- Seeds three default runtimes: Snowflake, Databricks, DataAgentX
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Drop FK constraints that reference system_runtimes
    op.drop_constraint("pipeline_projects_default_runtime_id_fkey", "pipeline_projects", type_="foreignkey")
    op.drop_constraint("pipelines_system_runtime_id_fkey", "pipelines", type_="foreignkey")

    # Drop the old workspace-scoped table
    op.drop_table("system_runtimes")

    # Recreate as system-scoped (no workspace_id, no soft-delete)
    op.create_table(
        "system_runtimes",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("runtime_type", sa.Text(), nullable=False),
        sa.Column("config", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'active'")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name", name="uq_system_runtimes_name"),
        sa.CheckConstraint("runtime_type IN ('snowflake', 'databricks', 'dataagentx')", name="ck_system_runtimes_type"),
        sa.CheckConstraint("status IN ('active', 'inactive', 'error')", name="ck_system_runtimes_status"),
    )

    # Seed three default runtimes
    runtimes_table = sa.table(
        "system_runtimes",
        sa.column("name", sa.Text()),
        sa.column("runtime_type", sa.Text()),
        sa.column("config", postgresql.JSONB()),
        sa.column("status", sa.Text()),
        sa.column("is_active", sa.Boolean()),
    )

    op.bulk_insert(runtimes_table, [
        {
            "name": "Snowflake",
            "runtime_type": "snowflake",
            "config": {"warehouse": "COMPUTE_WH", "database": "DATAAGENTX_DEV", "schema": "PUBLIC"},
            "status": "active",
            "is_active": True,
        },
        {
            "name": "Databricks",
            "runtime_type": "databricks",
            "config": {"cluster_id": "", "workspace_url": ""},
            "status": "inactive",
            "is_active": False,
        },
        {
            "name": "DataAgentX",
            "runtime_type": "dataagentx",
            "config": {},
            "status": "inactive",
            "is_active": False,
        },
    ])

    # Re-create FK constraints pointing to the new system_runtimes table
    op.create_foreign_key(
        "pipeline_projects_default_runtime_id_fkey",
        "pipeline_projects", "system_runtimes",
        ["default_runtime_id"], ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        "pipelines_system_runtime_id_fkey",
        "pipelines", "system_runtimes",
        ["system_runtime_id"], ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    # Drop the system-scoped table
    op.drop_table("system_runtimes")

    # Recreate the old workspace-scoped version
    op.create_table(
        "system_runtimes",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("runtime_type", sa.Text(), nullable=False),
        sa.Column("config", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'active'")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("workspace_id", "name", name="uq_system_runtimes_name"),
        sa.CheckConstraint("runtime_type IN ('snowflake', 'databricks', 'dataagentx')", name="ck_system_runtimes_type"),
        sa.CheckConstraint("status IN ('active', 'inactive', 'error')", name="ck_system_runtimes_status"),
    )
