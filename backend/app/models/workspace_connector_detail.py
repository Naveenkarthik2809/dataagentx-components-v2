import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.models.base import Base


class WorkspaceConnectorObject(Base):
    """Workspace-scoped override of connector objects (same shape as ConnectorObject + sample_record)."""
    __tablename__ = "workspace_connector_objects"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    workspace_connector_id = Column(UUID(as_uuid=True), ForeignKey("workspace_connectors.id", ondelete="CASCADE"), nullable=False)
    canonical_object = Column(Text, nullable=False)
    native_object = Column(Text, nullable=False)
    category = Column(Text, nullable=False)
    is_readable = Column(Boolean, default=False)
    is_writable = Column(Boolean, default=False)
    supports_sync = Column(Boolean, default=False)
    supports_full_sync = Column(Boolean, default=False)
    supports_incremental_sync = Column(Boolean, default=False)
    supports_webhook_sync = Column(Boolean, default=False)
    sample_record = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    workspace_connector = relationship("WorkspaceConnector", back_populates="objects")
    fields = relationship("WorkspaceConnectorField", back_populates="object", cascade="all, delete-orphan")


class WorkspaceConnectorField(Base):
    __tablename__ = "workspace_connector_fields"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    object_id = Column(UUID(as_uuid=True), ForeignKey("workspace_connector_objects.id", ondelete="CASCADE"), nullable=False)
    canonical_field = Column(Text, nullable=False)
    native_field = Column(Text, nullable=False)
    canonical_type = Column(Text, nullable=False)
    native_type = Column(Text, nullable=True)
    is_required = Column(Boolean, default=False)
    is_nullable = Column(Boolean, default=True)
    is_read_only = Column(Boolean, default=False)
    enum_values = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    object = relationship("WorkspaceConnectorObject", back_populates="fields")


class WorkspaceConnectorCapability(Base):
    __tablename__ = "workspace_connector_capabilities"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    workspace_connector_id = Column(UUID(as_uuid=True), ForeignKey("workspace_connectors.id", ondelete="CASCADE"), nullable=False)
    supports_pagination = Column(Boolean, default=False)
    supports_bulk = Column(Boolean, default=False)
    supports_webhooks = Column(Boolean, default=False)
    supports_soft_delete = Column(Boolean, default=False)
    supports_hard_delete = Column(Boolean, default=False)
    rate_limit_per_min = Column(Integer, nullable=True)
    pagination_type = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    workspace_connector = relationship("WorkspaceConnector", back_populates="capabilities")
