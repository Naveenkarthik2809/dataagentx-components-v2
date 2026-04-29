import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.models.base import Base


class Connector(Base):
    """Global (platform-level) connector registry. Seeded by platform team."""
    __tablename__ = "connectors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(Text, nullable=False)
    display_name = Column(Text, nullable=True)
    api_type = Column(Text, nullable=False)       # rest | graphql
    auth_type = Column(Text, nullable=False)      # oauth2 | apikey | credentials
    tenant_support = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    objects = relationship("ConnectorObject", back_populates="connector", cascade="all, delete-orphan")
    capabilities = relationship("ConnectorCapability", back_populates="connector", uselist=False, cascade="all, delete-orphan")


class ConnectorObject(Base):
    __tablename__ = "connector_objects"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    connector_id = Column(UUID(as_uuid=True), ForeignKey("connectors.id", ondelete="CASCADE"), nullable=False)
    canonical_object = Column(Text, nullable=False)
    native_object = Column(Text, nullable=False)
    category = Column(Text, nullable=False)
    is_readable = Column(Boolean, default=False)
    is_writable = Column(Boolean, default=False)
    supports_sync = Column(Boolean, default=False)
    supports_full_sync = Column(Boolean, default=False)
    supports_incremental_sync = Column(Boolean, default=False)
    supports_webhook_sync = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    connector = relationship("Connector", back_populates="objects")
    fields = relationship("ConnectorField", back_populates="object", cascade="all, delete-orphan")


class ConnectorField(Base):
    __tablename__ = "connector_fields"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    object_id = Column(UUID(as_uuid=True), ForeignKey("connector_objects.id", ondelete="CASCADE"), nullable=False)
    canonical_field = Column(Text, nullable=False)
    native_field = Column(Text, nullable=False)
    canonical_type = Column(Text, nullable=False)
    native_type = Column(Text, nullable=True)
    is_required = Column(Boolean, default=False)
    is_nullable = Column(Boolean, default=True)
    is_read_only = Column(Boolean, default=False)
    enum_values = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    object = relationship("ConnectorObject", back_populates="fields")


class ConnectorCapability(Base):
    __tablename__ = "connector_capabilities"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    connector_id = Column(UUID(as_uuid=True), ForeignKey("connectors.id", ondelete="CASCADE"), nullable=False)
    supports_pagination = Column(Boolean, default=False)
    supports_bulk = Column(Boolean, default=False)
    supports_webhooks = Column(Boolean, default=False)
    supports_soft_delete = Column(Boolean, default=False)
    supports_hard_delete = Column(Boolean, default=False)
    rate_limit_per_min = Column(Integer, nullable=True)
    pagination_type = Column(Text, nullable=True)   # cursor | offset
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)

    connector = relationship("Connector", back_populates="capabilities")
