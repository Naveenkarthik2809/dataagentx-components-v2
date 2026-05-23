"""Create cloud_credentials table and seed s3-load node type.

Revision ID: 0019
Revises: 0018
Create Date: 2026-05-22

Creates the cloud_credentials table for storing encrypted AWS credentials
scoped to pipeline projects. Also seeds the s3-load node type into
node_type_definitions.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from sqlalchemy import Text

# revision identifiers, used by Alembic.
revision: str = "0019"
down_revision: Union[str, None] = "0018"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ── Table references for op.bulk_insert() ────────────────────────────────────

node_type_definitions_table = sa.table(
    "node_type_definitions",
    sa.column("node_type", sa.Text()),
    sa.column("base_type", sa.Text()),
    sa.column("label", sa.Text()),
    sa.column("description", sa.Text()),
    sa.column("icon", sa.Text()),
    sa.column("category", sa.Text()),
    sa.column("default_config", JSONB()),
    sa.column("supported_pipeline_types", ARRAY(Text)),
    sa.column("is_active", sa.Boolean()),
    sa.column("sort_order", sa.Integer()),
)

node_config_schemas_table = sa.table(
    "node_config_schemas",
    sa.column("node_type", sa.Text()),
    sa.column("fields", JSONB()),
)


# ── S3 Load node config schema fields ────────────────────────────────────────

S3_LOAD_FIELDS = [
    {
        "name": "stageName",
        "type": "text",
        "label": "Stage Name",
        "description": "Snowflake external stage name",
        "validation": {"required": True},
        "order": 1,
    },
    {
        "name": "s3Prefix",
        "type": "text",
        "label": "S3 Object Prefix",
        "description": "Path prefix within the stage",
        "defaultValue": "",
        "order": 2,
    },
    {
        "name": "pattern",
        "type": "text",
        "label": "Pattern",
        "description": "Regex pattern to filter files",
        "defaultValue": "",
        "order": 3,
    },
    {
        "name": "credentialId",
        "type": "select",
        "label": "Cloud Credential",
        "description": "AWS credential for S3 access",
        "options": [],
        "validation": {"required": True},
        "order": 4,
    },
    {
        "name": "warehouse",
        "type": "select",
        "label": "Warehouse",
        "description": "Compute warehouse to use",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 5,
    },
    {
        "name": "database",
        "type": "select",
        "label": "Database",
        "description": "Target database",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 6,
    },
    {
        "name": "schema",
        "type": "select",
        "label": "Schema",
        "description": "Target schema",
        "placeholder": "Environment Default",
        "defaultValue": "",
        "options": [],
        "order": 7,
    },
    {
        "name": "targetTable",
        "type": "text",
        "label": "Target Table",
        "description": "Table to load data into",
        "validation": {"required": True},
        "order": 8,
    },
    {
        "name": "loadColumns",
        "type": "text",
        "label": "Load Columns",
        "description": "Comma-separated list of columns to load into",
        "defaultValue": "",
        "order": 9,
    },
    {
        "name": "fileType",
        "type": "select",
        "label": "File Type",
        "description": "Source file format",
        "defaultValue": "CSV",
        "options": [
            {"label": "CSV", "value": "CSV"},
            {"label": "JSON", "value": "JSON"},
            {"label": "AVRO", "value": "AVRO"},
            {"label": "ORC", "value": "ORC"},
            {"label": "PARQUET", "value": "PARQUET"},
            {"label": "XML", "value": "XML"},
        ],
        "order": 10,
    },
    {
        "name": "compression",
        "type": "text",
        "label": "Compression",
        "description": "File compression type (e.g. GZIP, BZIP2, AUTO)",
        "defaultValue": "",
        "order": 11,
    },
    {
        "name": "onError",
        "type": "select",
        "label": "On Error",
        "description": "Error handling behavior",
        "defaultValue": "",
        "options": [
            {"label": "Continue", "value": "CONTINUE"},
            {"label": "Skip File", "value": "SKIP_FILE"},
            {"label": "Abort Statement", "value": "ABORT_STATEMENT"},
        ],
        "order": 12,
    },
    {
        "name": "purge",
        "type": "toggle",
        "label": "Purge Files",
        "description": "Delete files from stage after successful load",
        "defaultValue": False,
        "order": 13,
    },
    {
        "name": "truncateColumns",
        "type": "toggle",
        "label": "Truncate Columns",
        "description": "Truncate values that exceed column length",
        "defaultValue": False,
        "order": 14,
    },
    {
        "name": "force",
        "type": "toggle",
        "label": "Force Load",
        "description": "Force load even if files were previously loaded",
        "defaultValue": False,
        "order": 15,
    },
]


# ── Migration operations ──────────────────────────────────────────────────────


def upgrade() -> None:
    # Create the cloud_credentials table
    op.create_table(
        "cloud_credentials",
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
            "pipeline_project_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("provider", sa.Text(), nullable=False, server_default=sa.text("'aws'")),
        sa.Column("credential_name", sa.Text(), nullable=False),
        sa.Column("aws_access_key_id", sa.Text(), nullable=False),
        sa.Column("encrypted_aws_secret_access_key", sa.Text(), nullable=False),
        sa.Column("region", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["workspace_id"], ["workspaces.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["pipeline_project_id"], ["pipeline_projects.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["created_by"], ["users.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["updated_by"], ["users.id"], ondelete="SET NULL"
        ),
    )

    # Partial indexes for active (non-deleted) records
    op.create_index(
        "idx_cloud_credentials_project",
        "cloud_credentials",
        ["pipeline_project_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
    op.create_index(
        "idx_cloud_credentials_workspace",
        "cloud_credentials",
        ["workspace_id"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )

    # Seed the s3-load node type definition
    op.bulk_insert(
        node_type_definitions_table,
        [
            {
                "node_type": "s3-load",
                "base_type": "s3-load",
                "label": "S3 Load",
                "description": "Load data from S3 into Snowflake via COPY INTO",
                "icon": "cloud_download",
                "category": "load",
                "default_config": {
                    "stageName": "",
                    "s3Prefix": "",
                    "pattern": "",
                    "credentialId": "",
                    "encryptionType": "",
                    "encryptionKey": "",
                    "warehouse": "",
                    "database": "",
                    "schema": "",
                    "targetTable": "",
                    "loadColumns": "",
                    "fileType": "CSV",
                    "compression": "",
                    "recordDelimiter": "",
                    "fieldDelimiter": "",
                    "skipHeader": 0,
                    "skipBlankLines": False,
                    "dateFormat": "",
                    "timeFormat": "",
                    "timestampFormat": "",
                    "escape": "",
                    "escapeUnenclosedField": "",
                    "trimSpace": False,
                    "fieldOptionallyEnclosed": "",
                    "nullIf": "",
                    "errorOnColumnCountMismatch": False,
                    "emptyFieldAsNull": True,
                    "replaceInvalidCharacters": False,
                    "encodingType": "",
                    "onError": "",
                    "sizeLimit": 0,
                    "purge": False,
                    "truncateColumns": False,
                    "force": False,
                },
                "supported_pipeline_types": ["orchestration", "transformation"],
                "is_active": True,
                "sort_order": 17,
            },
        ],
    )

    # Seed the s3-load node config schema
    op.bulk_insert(
        node_config_schemas_table,
        [
            {"node_type": "s3-load", "fields": S3_LOAD_FIELDS},
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM node_config_schemas WHERE node_type = 's3-load'")
    op.execute("DELETE FROM node_type_definitions WHERE node_type = 's3-load'")
    op.drop_index("idx_cloud_credentials_workspace", table_name="cloud_credentials")
    op.drop_index("idx_cloud_credentials_project", table_name="cloud_credentials")
    op.drop_table("cloud_credentials")
