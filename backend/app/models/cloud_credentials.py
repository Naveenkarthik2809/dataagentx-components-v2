"""
CloudCredential domain model.

- CloudCredential: Generic credential scoped to a pipeline project.
  Stores provider-specific fields in a config JSONB column.
  Password-type fields are encrypted at rest (AES-256-GCM via EncryptionService).
"""

import uuid as uuid_mod

from sqlalchemy import ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class CloudCredential(Base, BaseModel):
    """Generic credential scoped to a pipeline project.

    Stores provider-specific credential fields in a JSONB config column.
    The connector's get_credential_fields() declares which fields are
    type="password" — those are encrypted via AES-256-GCM before storage
    and decrypted only at pipeline execution time via credential_resolver.

    provider matches the ConnectorCatalog slug (e.g. "s3", "gcs", "azure").
    """

    __tablename__ = "cloud_credentials"

    pipeline_project_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("pipeline_projects.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider: Mapped[str] = mapped_column(Text, nullable=False, default="s3")
    credential_name: Mapped[str] = mapped_column(Text, nullable=False)
    config: Mapped[dict] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )

    __table_args__ = (
        Index(
            "idx_cloud_credentials_project",
            "pipeline_project_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_cloud_credentials_workspace",
            "workspace_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
