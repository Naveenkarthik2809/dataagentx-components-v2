"""Migrate cloud_credentials to generic config JSONB column.

Replaces AWS-specific columns (aws_access_key_id, encrypted_aws_secret_access_key, region)
with a single generic config JSONB column. Existing rows are migrated and provider is
updated to the connector slug "s3".

Revision ID: 0019
Revises: 0018
Create Date: 2026-06-01
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0019"
down_revision: Union[str, None] = "0018"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add config column
    op.add_column(
        "cloud_credentials",
        sa.Column(
            "config",
            postgresql.JSONB(),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
    )

    # 2. Migrate existing rows: move AWS columns into config JSONB
    #    encrypted_aws_secret_access_key stays as-is (already AES-256-GCM encrypted)
    #    provider updated from "aws" → "s3" to match ConnectorCatalog slug
    op.execute(
        """
        UPDATE cloud_credentials
        SET
            config = jsonb_strip_nulls(jsonb_build_object(
                'access_key_id', aws_access_key_id,
                'secret_access_key', encrypted_aws_secret_access_key,
                'region', NULLIF(region, '')
            )),
            provider = 's3'
        WHERE deleted_at IS NULL
          AND aws_access_key_id IS NOT NULL
        """
    )

    # 3. Drop old AWS-specific columns
    op.drop_column("cloud_credentials", "aws_access_key_id")
    op.drop_column("cloud_credentials", "encrypted_aws_secret_access_key")
    op.drop_column("cloud_credentials", "region")


def downgrade() -> None:
    # Re-add old columns
    op.add_column(
        "cloud_credentials",
        sa.Column("aws_access_key_id", sa.Text(), nullable=True),
    )
    op.add_column(
        "cloud_credentials",
        sa.Column("encrypted_aws_secret_access_key", sa.Text(), nullable=True),
    )
    op.add_column(
        "cloud_credentials",
        sa.Column("region", sa.Text(), nullable=True),
    )

    # Restore data from config column
    op.execute(
        """
        UPDATE cloud_credentials
        SET
            aws_access_key_id = config->>'access_key_id',
            encrypted_aws_secret_access_key = config->>'secret_access_key',
            region = config->>'region',
            provider = 'aws'
        WHERE deleted_at IS NULL
          AND config IS NOT NULL
          AND config != '{}'::jsonb
        """
    )

    # Remove config column
    op.drop_column("cloud_credentials", "config")
