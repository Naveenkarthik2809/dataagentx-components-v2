"""Create git_sync_conflicts and git_sync_history tables.

Adds database support for Git Sync feature:
- git_sync_conflicts: Tracks entities where platform and git disagree
- git_sync_history: Audit log of every sync operation

Revision ID: 0015
Revises: 0014
Create Date: 2026-06-17
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0015"
down_revision: Union[str, None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── git_sync_conflicts ────────────────────────────────────────────────
    op.create_table(
        "git_sync_conflicts",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_uuid_v7()"),
            nullable=False,
        ),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("entity_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("entity_type", sa.Text(), nullable=False),
        sa.Column("file_path", sa.Text(), nullable=False),
        sa.Column("platform_checksum", sa.Text(), nullable=False),
        sa.Column("git_checksum", sa.Text(), nullable=False),
        sa.Column("lock_checksum", sa.Text(), nullable=False),
        sa.Column("platform_modified_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("git_modified_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolution_strategy", sa.Text(), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resolved_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["workspace_id"], ["workspaces.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["resolved_by"], ["users.id"], ondelete="SET NULL"
        ),
        sa.CheckConstraint(
            "resolution_strategy IN ('platform_wins', 'git_wins', 'manual', 'skip')",
            name="ck_gsc_resolution",
        ),
    )
    op.create_index(
        "idx_gsc_workspace_unresolved",
        "git_sync_conflicts",
        ["workspace_id"],
        postgresql_where=sa.text("resolved_at IS NULL"),
    )

    # ── git_sync_history ──────────────────────────────────────────────────
    op.create_table(
        "git_sync_history",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_uuid_v7()"),
            nullable=False,
        ),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("action_type", sa.Text(), nullable=False),
        sa.Column("branch", sa.Text(), nullable=False),
        sa.Column("commit_sha", sa.Text(), nullable=True),
        sa.Column(
            "entities_affected",
            postgresql.JSONB(),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("result", sa.Text(), nullable=False),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["workspace_id"], ["workspaces.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["actor_id"], ["users.id"], ondelete="SET NULL"
        ),
        sa.CheckConstraint(
            "action_type IN ('export', 'import', 'auto_sync', 'promote', 'pull')",
            name="ck_gsh_action",
        ),
        sa.CheckConstraint(
            "result IN ('success', 'partial_failure', 'failure')",
            name="ck_gsh_result",
        ),
    )
    op.create_index(
        "idx_gsh_workspace_time",
        "git_sync_history",
        ["workspace_id", sa.text("started_at DESC")],
    )


def downgrade() -> None:
    op.drop_index("idx_gsh_workspace_time", table_name="git_sync_history")
    op.drop_table("git_sync_history")
    op.drop_index("idx_gsc_workspace_unresolved", table_name="git_sync_conflicts")
    op.drop_table("git_sync_conflicts")
