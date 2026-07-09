"""Add resource_permissions table for resource-level access control.

Provides fine-grained permissions on pipeline_projects and pipelines,
allowing owner/editor roles per user per resource.

Revision ID: 0016
Revises: 0015
Create Date: 2026-06-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0016"
down_revision: Union[str, None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "resource_permissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("resource_type", sa.Text(), nullable=False),
        sa.Column("resource_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("granted_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["granted_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "workspace_id", "user_id", "resource_type", "resource_id",
            name="uq_resource_permission_user_resource",
        ),
        sa.CheckConstraint(
            "resource_type IN ('pipeline_project', 'pipeline')",
            name="ck_resource_permissions_resource_type",
        ),
        sa.CheckConstraint(
            "role IN ('owner', 'editor')",
            name="ck_resource_permissions_role",
        ),
    )
    op.create_index(
        "idx_resource_permissions_resource",
        "resource_permissions",
        ["resource_type", "resource_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
    op.create_index(
        "idx_resource_permissions_user",
        "resource_permissions",
        ["user_id", "workspace_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
    op.create_index(
        "idx_resource_permissions_workspace",
        "resource_permissions",
        ["workspace_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("idx_resource_permissions_workspace", table_name="resource_permissions")
    op.drop_index("idx_resource_permissions_user", table_name="resource_permissions")
    op.drop_index("idx_resource_permissions_resource", table_name="resource_permissions")
    op.drop_table("resource_permissions")
