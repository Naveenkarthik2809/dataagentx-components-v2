"""Create gen_uuid_v7() PostgreSQL function.

Revision ID: 0001
Revises: None
Create Date: 2026-05-11

This migration creates the gen_uuid_v7() function that generates
time-sortable UUID v7 values used as primary keys across all tables.
"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Ensure pgcrypto extension is available (provides gen_random_bytes)
    # Note: CREATE EXTENSION must run outside of a transaction in some PG versions,
    # but with IF NOT EXISTS it's safe in transactional DDL mode.
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA public;")

    op.execute("""
        CREATE OR REPLACE FUNCTION gen_uuid_v7() RETURNS uuid AS $$
        DECLARE
            unix_ts_ms bytea;
            uuid_bytes bytea;
        BEGIN
            unix_ts_ms = substring(
                int8send(floor(extract(epoch from clock_timestamp()) * 1000)::bigint)
                from 3
            );
            uuid_bytes = unix_ts_ms || gen_random_bytes(10);
            -- Set version to 7 (0111)
            uuid_bytes = set_byte(uuid_bytes, 6, (get_byte(uuid_bytes, 6) & 15) | 112);
            -- Set variant to 2 (10xx)
            uuid_bytes = set_byte(uuid_bytes, 8, (get_byte(uuid_bytes, 8) & 63) | 128);
            RETURN encode(uuid_bytes, 'hex')::uuid;
        END
        $$ LANGUAGE plpgsql VOLATILE;
    """)


def downgrade() -> None:
    op.execute("DROP FUNCTION IF EXISTS gen_uuid_v7();")
