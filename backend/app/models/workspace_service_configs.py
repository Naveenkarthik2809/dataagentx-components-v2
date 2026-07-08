"""
Workspace service configuration domain model.

- WorkspaceServiceConfig: Workspace-level service integration configuration
  (GitHub, Snowflake) used by the platform for VCS and execution.
  Distinct from the `connections` table which stores data pipeline connectors.
"""

from datetime import datetime
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Index,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, BaseModel


class WorkspaceServiceConfig(Base, BaseModel):
    """Workspace-level service integration configuration.

    Stores credentials and settings for platform services (GitHub, Snowflake)
    that the workspace uses for VCS operations and pipeline execution.
    Distinct from the `connections` table which stores data pipeline connectors.
    """

    __tablename__ = "workspace_service_configs"

    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    auth_method: Mapped[str] = mapped_column(Text, nullable=False)
    credentials: Mapped[dict] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    config: Mapped[dict] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    status: Mapped[str] = mapped_column(Text, nullable=False, default="active")
    last_validated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    oauth_token_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        CheckConstraint(
            "service_type IN ('github', 'gitlab', 'snowflake', 'postgres', 'mysql', 'mongodb', "
            "'api', 'http', 's3', 'file', 'bigquery', 'quickbooks', 'salesforce', 'databricks', 'azure_devops')",
            name="ck_wsc_service_type",
        ),
        CheckConstraint(
            "auth_method IN ('oauth', 'manual', 'pat', 'key_pair')",
            name="ck_wsc_auth_method",
        ),
        CheckConstraint(
            "status IN ('active', 'inactive', 'error', 'expired')",
            name="ck_wsc_status",
        ),
        Index(
            "uq_wsc_workspace_service_name",
            "workspace_id",
            "service_type",
            "name",
            unique=True,
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "idx_wsc_workspace_type",
            "workspace_id",
            "service_type",
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
