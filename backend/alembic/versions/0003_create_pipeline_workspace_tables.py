"""Create pipeline workspace enhancement tables.

Revision ID: 0003
Revises: 0002
Create Date: 2026-05-13

Creates four new tables:
- pipeline_projects: Pipeline-specific project containers
- node_type_definitions: System-level node type metadata
- node_config_schemas: System-level node config schemas
- workspace_service_configs: Workspace-level service integrations (GitHub, Snowflake)
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # NOTE: Migration 0002 uses Base.metadata.create_all(checkfirst=True) which
    # already creates all tables defined in app.models (including the ones below).
    # This migration is kept for documentation purposes but uses IF NOT EXISTS
    # semantics via raw SQL to avoid DuplicateTable errors.
    conn = op.get_bind()

    # Check if tables already exist (created by 0002's create_all)
    result = conn.execute(
        sa.text("SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'node_type_definitions')")
    )
    if result.scalar():
        # Tables already exist — nothing to do
        return

    # --- node_type_definitions (system-level, no workspace_id) ---
    op.create_table(
        "node_type_definitions",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("node_type", sa.Text(), nullable=False),
        sa.Column("base_type", sa.Text(), nullable=False),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("icon", sa.Text(), nullable=True),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("default_config", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("supported_pipeline_types", postgresql.ARRAY(sa.Text()), server_default=sa.text("'{}'::text[]"), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("node_type"),
    )
    op.create_index(
        "idx_node_type_defs_category",
        "node_type_definitions",
        ["category"],
        postgresql_where=sa.text("is_active = true"),
    )
    op.create_index(
        "idx_node_type_defs_base_type",
        "node_type_definitions",
        ["base_type"],
    )

    # --- node_config_schemas (system-level, no workspace_id) ---
    op.create_table(
        "node_config_schemas",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("node_type", sa.Text(), nullable=False),
        sa.Column("fields", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["node_type"],
            ["node_type_definitions.node_type"],
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint("node_type"),
    )

    # --- pipeline_projects (workspace-scoped via BaseModel) ---
    op.create_table(
        "pipeline_projects",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("slug", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("environment", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'draft'")),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("default_runtime_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tags", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("settings", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["default_runtime_id"], ["system_runtimes.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("environment IN ('DEV', 'STAGING', 'PROD')", name="ck_pipeline_projects_env"),
        sa.CheckConstraint("status IN ('active', 'draft', 'archived')", name="ck_pipeline_projects_status"),
    )
    op.create_index("ix_pipeline_projects_workspace_id", "pipeline_projects", ["workspace_id"])
    op.create_index(
        "idx_pipeline_projects_workspace",
        "pipeline_projects",
        ["workspace_id"],
        unique=False,
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
    # Partial unique constraint on (workspace_id, slug) where deleted_at IS NULL
    op.create_index(
        "uq_pipeline_projects_slug",
        "pipeline_projects",
        ["workspace_id", "slug"],
        unique=True,
        postgresql_where=sa.text("deleted_at IS NULL"),
    )

    # --- workspace_service_configs (workspace-scoped via BaseModel) ---
    op.create_table(
        "workspace_service_configs",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_uuid_v7()"), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("service_type", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("auth_method", sa.Text(), nullable=False),
        sa.Column("credentials", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("config", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'active'")),
        sa.Column("last_validated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("oauth_token_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.CheckConstraint("service_type IN ('github', 'snowflake')", name="ck_wsc_service_type"),
        sa.CheckConstraint("auth_method IN ('oauth', 'manual', 'pat')", name="ck_wsc_auth_method"),
        sa.CheckConstraint("status IN ('active', 'inactive', 'error', 'expired')", name="ck_wsc_status"),
    )
    op.create_index("ix_workspace_service_configs_workspace_id", "workspace_service_configs", ["workspace_id"])
    op.create_index(
        "idx_wsc_workspace_type",
        "workspace_service_configs",
        ["workspace_id", "service_type"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
    # Partial unique constraint on (workspace_id, service_type, name) where deleted_at IS NULL
    op.create_index(
        "uq_wsc_workspace_service_name",
        "workspace_service_configs",
        ["workspace_id", "service_type", "name"],
        unique=True,
        postgresql_where=sa.text("deleted_at IS NULL"),
    )


def downgrade() -> None:
    # Drop tables in reverse order (respecting FK dependencies)
    op.drop_table("workspace_service_configs")
    op.drop_table("pipeline_projects")
    op.drop_table("node_config_schemas")
    op.drop_table("node_type_definitions")
