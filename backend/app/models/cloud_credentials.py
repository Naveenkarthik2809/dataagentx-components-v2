"""
CloudCredential domain model.

- CloudCredential: Encrypted AWS credential scoped to a pipeline project.
"""

import uuid as uuid_mod
from typing import Optional

from sqlalchemy import ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class CloudCredential(Base, BaseModel):
    """Encrypted AWS credential scoped to a pipeline project.

    Stores AWS access key ID and an encrypted secret access key.
    The secret is encrypted via AES-256-GCM before persistence and
    decrypted only at pipeline execution time.
    """

    __tablename__ = "cloud_credentials"

    pipeline_project_id: Mapped[uuid_mod.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("pipeline_projects.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider: Mapped[str] = mapped_column(Text, nullable=False, default="aws")
    credential_name: Mapped[str] = mapped_column(Text, nullable=False)
    aws_access_key_id: Mapped[str] = mapped_column(Text, nullable=False)
    encrypted_aws_secret_access_key: Mapped[str] = mapped_column(Text, nullable=False)
    region: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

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
