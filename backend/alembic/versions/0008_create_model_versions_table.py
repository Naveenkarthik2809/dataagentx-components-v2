"""Create model_versions table.

Revision ID: 0008
Revises: 0007
Create Date: 2026-05-14

Creates the model_versions table for capturing full JSONB snapshots of
semantic and domain models at deploy time.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Use if_not_exists to handle race condition with Base.metadata.create_all()
    # running on app startup in parallel pods
    from sqlalchemy import inspect as sa_inspect
    conn = op.get_bind()
    inspector = sa_inspect(conn)
    if "model_versions" in inspector.get_table_names():
        return

    op.create_table(
        "model_versions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_uuid_v7()"),
            nullable=False,
        ),
        sa.Column(
            "workspace_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "model_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("model_type", sa.Text(), nullable=False),
        sa.Column("version_number", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column(
            "is_default",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["updated_by"],
            ["users.id"],
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "model_type IN ('semantic', 'domain')",
            name="ck_model_versions_model_type",
        ),
    )

    # Index for efficient lookup by workspace + model + type (excluding soft-deleted)
    op.create_index(
        "idx_model_versions_model_lookup",
        "model_versions",
        ["workspace_id", "model_id", "model_type"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )

    # Index for efficient chronological listing (excluding soft-deleted)
    op.create_index(
        "idx_model_versions_created_at",
        "model_versions",
        ["workspace_id", "model_id", "created_at"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )

    # Partial unique index ensuring only one default version per model
    op.create_index(
        "idx_model_versions_default",
        "model_versions",
        ["model_id"],
        unique=True,
        postgresql_where=sa.text("is_default = TRUE AND deleted_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_table("model_versions")
