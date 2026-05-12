"""Create all domain tables.

Revision ID: 0002
Revises: 0001
Create Date: 2026-05-12

Creates all tables defined in app.models using Base.metadata.create_all.
This is a one-shot migration to bootstrap the database schema.
"""
from typing import Sequence, Union

from alembic import op
from sqlalchemy import text

# revision identifiers, used by Alembic.
revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Import Base which has all models registered via app.models.__init__
    from app.models import Base

    # Get the connection from alembic
    bind = op.get_bind()

    # Create all tables that don't already exist
    Base.metadata.create_all(bind=bind, checkfirst=True)


def downgrade() -> None:
    from app.models import Base

    bind = op.get_bind()

    # Drop all tables in reverse dependency order
    Base.metadata.drop_all(bind=bind, checkfirst=True)
