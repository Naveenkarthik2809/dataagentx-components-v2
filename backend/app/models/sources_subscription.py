import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, JSON, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.models.base import Base


class SourcesSubscription(Base):
    """CDC/streaming/webhook subscription definitions per data source."""
    __tablename__ = "sources_subscriptions"
    __table_args__ = (
        Index("idx_sources_subscriptions_workspace", "workspace_id"),
        Index("idx_sources_subscriptions_status", "status"),
        Index("idx_sources_subscriptions_flow", "flow_id"),
        Index("idx_sources_subscriptions_config", "config", postgresql_using="gin"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    data_source_id = Column(UUID(as_uuid=True), ForeignKey("data_sources.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False)
    workspace_id = Column(UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    event_type = Column(Text, nullable=False)     # cdc | stream | webhook | polling
    object_type = Column(Text, nullable=True)
    flow_id = Column(Text, nullable=True)         # logical grouping (not FK)
    config = Column(JSON, nullable=False)
    status = Column(Text, nullable=False, default="inactive")  # inactive | active | paused | error
    last_synced_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    cdc_state = relationship("SourcesCdcState", back_populates="subscription", uselist=False, cascade="all, delete-orphan")


from sqlalchemy.orm import relationship  # noqa: E402 — avoids circular at module level


class SourcesCdcState(Base):
    """Current CDC cursor position per subscription (one-row-per-subscription)."""
    __tablename__ = "sources_cdc_state"
    __table_args__ = (
        UniqueConstraint("subscription_id", name="sources_cdc_state_subscription_unique"),
        Index("idx_sources_cdc_state_subscription", "subscription_id"),
        Index("idx_sources_cdc_state_cursor_type", "cursor_type"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    subscription_id = Column(UUID(as_uuid=True), ForeignKey("sources_subscriptions.id", ondelete="CASCADE"), nullable=False, unique=True)
    cursor_value = Column(Text, nullable=True)
    cursor_type = Column(Text, nullable=True)     # salesforce_replay | postgres_lsn | mysql_binlog | api_cursor | mongo_resume_token | webhook_offset
    metadata = Column(JSON, nullable=False, default=dict)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    subscription = relationship("SourcesSubscription", back_populates="cdc_state")
