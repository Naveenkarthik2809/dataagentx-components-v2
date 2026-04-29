import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, JSON, PrimaryKeyConstraint, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.models.base import Base


class Workspace(Base):
    __tablename__ = "workspaces"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)


class WorkspaceMember(Base):
    """Composite PK (workspace_id, user_id) — matches Supabase schema."""
    __tablename__ = "workspace_members"
    __table_args__ = (
        PrimaryKeyConstraint("workspace_id", "user_id"),
    )

    workspace_id = Column(UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False)
    role = Column(Text, default="member")          # owner | admin | member
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)


class WorkspaceConnector(Base):
    __tablename__ = "workspace_connectors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    workspace_id = Column(UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    connector_id = Column(UUID(as_uuid=True), ForeignKey("connectors.id", ondelete="SET NULL"), nullable=True)
    name = Column(Text, nullable=False)
    display_name = Column(Text, nullable=True)
    api_type = Column(Text, nullable=False)
    auth_type = Column(Text, nullable=False)
    tenant_support = Column(JSON, nullable=False, default=dict)
    # Extended fields (not in Supabase spec — added for our API layer)
    data_source_id = Column(String(255), nullable=True)
    credentials = Column(JSON, nullable=True)
    account_info = Column(JSON, nullable=True)
    region = Column(String(255), nullable=True)
    field_mapping = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)

    objects = relationship("WorkspaceConnectorObject", back_populates="workspace_connector", cascade="all, delete-orphan")
    capabilities = relationship("WorkspaceConnectorCapability", back_populates="workspace_connector", uselist=False, cascade="all, delete-orphan")
