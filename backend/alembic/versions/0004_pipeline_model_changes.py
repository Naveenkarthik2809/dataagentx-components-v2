"""Pipeline model changes: replace project_id with pipeline_project_id, add pipeline_type and system_runtime_id.

Revision ID: 0004
Revises: 0003
Create Date: 2026-05-13

Changes to the pipelines table:
- Add pipeline_project_id (nullable FK to pipeline_projects.id, ondelete SET NULL)
- Add pipeline_type (TEXT NOT NULL, default 'orchestration', CHECK IN orchestration/transformation)
- Add system_runtime_id (nullable FK to system_runtimes.id, ondelete SET NULL)
- Drop project_id column and its index (gracefully handles non-existence)
- Replace idx_pipelines_project with idx_pipelines_pipeline_project
- Add idx_pipelines_runtime index
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _column_exists(table: str, column: str) -> bool:
    """Check if a column exists in the given table."""
    conn = op.get_bind()
    result = conn.execute(
        sa.text(
            "SELECT EXISTS ("
            "  SELECT 1 FROM information_schema.columns "
            "  WHERE table_name = :table AND column_name = :column"
            ")"
        ),
        {"table": table, "column": column},
    )
    return result.scalar()


def _index_exists(index_name: str) -> bool:
    """Check if an index exists."""
    conn = op.get_bind()
    result = conn.execute(
        sa.text(
            "SELECT EXISTS ("
            "  SELECT 1 FROM pg_indexes WHERE indexname = :name"
            ")"
        ),
        {"name": index_name},
    )
    return result.scalar()


def _constraint_exists(table: str, constraint_name: str) -> bool:
    """Check if a constraint exists on the given table."""
    conn = op.get_bind()
    result = conn.execute(
        sa.text(
            "SELECT EXISTS ("
            "  SELECT 1 FROM information_schema.table_constraints "
            "  WHERE table_name = :table AND constraint_name = :constraint"
            ")"
        ),
        {"table": table, "constraint": constraint_name},
    )
    return result.scalar()


def upgrade() -> None:
    # Migration 0002 uses Base.metadata.create_all which may have already created
    # the pipelines table with these columns. Check before adding.
    if _column_exists("pipelines", "pipeline_project_id"):
        # Columns already exist — skip column additions but ensure indexes exist
        if not _index_exists("idx_pipelines_pipeline_project"):
            op.create_index(
                "idx_pipelines_pipeline_project",
                "pipelines",
                ["pipeline_project_id"],
                postgresql_where=sa.text("deleted_at IS NULL"),
            )
        if not _index_exists("idx_pipelines_runtime"):
            op.create_index(
                "idx_pipelines_runtime",
                "pipelines",
                ["system_runtime_id"],
                postgresql_where=sa.text("deleted_at IS NULL"),
            )
        # Drop project_id if it still exists
        if _column_exists("pipelines", "project_id"):
            if _index_exists("idx_pipelines_project"):
                op.drop_index("idx_pipelines_project", table_name="pipelines")
            if _constraint_exists("pipelines", "pipelines_project_id_fkey"):
                op.drop_constraint("pipelines_project_id_fkey", "pipelines", type_="foreignkey")
            op.drop_column("pipelines", "project_id")
        return

    # --- Add new columns ---

    # pipeline_project_id: nullable FK to pipeline_projects.id
    op.add_column(
        "pipelines",
        sa.Column(
            "pipeline_project_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "fk_pipelines_pipeline_project_id",
        "pipelines",
        "pipeline_projects",
        ["pipeline_project_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # pipeline_type: TEXT NOT NULL with default 'orchestration' for existing rows
    # Add with server_default so existing rows get the default value automatically
    op.add_column(
        "pipelines",
        sa.Column(
            "pipeline_type",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'orchestration'"),
        ),
    )
    # Add CHECK constraint for pipeline_type
    op.create_check_constraint(
        "ck_pipelines_pipeline_type",
        "pipelines",
        "pipeline_type IN ('orchestration', 'transformation')",
    )

    # system_runtime_id: nullable FK to system_runtimes.id
    op.add_column(
        "pipelines",
        sa.Column(
            "system_runtime_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "fk_pipelines_system_runtime_id",
        "pipelines",
        "system_runtimes",
        ["system_runtime_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # --- Drop old project_id column and its index (gracefully) ---
    # The index, FK constraint, and column may or may not exist depending on
    # whether the original schema was created with project_id.
    if _index_exists("idx_pipelines_project"):
        op.drop_index("idx_pipelines_project", table_name="pipelines")

    if _constraint_exists("pipelines", "pipelines_project_id_fkey"):
        op.drop_constraint("pipelines_project_id_fkey", "pipelines", type_="foreignkey")

    if _column_exists("pipelines", "project_id"):
        op.drop_column("pipelines", "project_id")

    # --- Create new indexes ---
    op.create_index(
        "idx_pipelines_pipeline_project",
        "pipelines",
        ["pipeline_project_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
    op.create_index(
        "idx_pipelines_runtime",
        "pipelines",
        ["system_runtime_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )


def downgrade() -> None:
    # --- Drop new indexes ---
    op.drop_index("idx_pipelines_runtime", table_name="pipelines")
    op.drop_index("idx_pipelines_pipeline_project", table_name="pipelines")

    # --- Re-add project_id column ---
    op.add_column(
        "pipelines",
        sa.Column(
            "project_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "pipelines_project_id_fkey",
        "pipelines",
        "projects",
        ["project_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "idx_pipelines_project",
        "pipelines",
        ["project_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )

    # --- Drop new columns ---
    op.drop_constraint("fk_pipelines_system_runtime_id", "pipelines", type_="foreignkey")
    op.drop_column("pipelines", "system_runtime_id")

    op.drop_constraint("ck_pipelines_pipeline_type", "pipelines", type_="check")
    op.drop_column("pipelines", "pipeline_type")

    op.drop_constraint("fk_pipelines_pipeline_project_id", "pipelines", type_="foreignkey")
    op.drop_column("pipelines", "pipeline_project_id")
