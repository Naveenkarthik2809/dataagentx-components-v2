import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Index, Numeric, Text
from sqlalchemy.dialects.postgresql import JSON, UUID
from sqlalchemy.orm import relationship

from app.models.base import Base


class Flow(Base):
    __tablename__ = "flows"
    __table_args__ = (
        Index("idx_flows_user_id", "user_id"),
        Index("idx_flows_workspace_id", "workspace_id"),
        Index("idx_flows_status", "status"),
        Index("idx_flows_is_template", "is_template"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False)
    workspace_id = Column(UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=True)
    job_id = Column(UUID(as_uuid=True), ForeignKey("jobs.id", ondelete="CASCADE"), nullable=True)
    name = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    status = Column(Text, nullable=False, default="draft")          # draft | active | paused
    trigger_type = Column(Text, nullable=False, default="manual")   # webhook | schedule | manual | event
    is_template = Column(Boolean, default=False)
    category = Column(Text, nullable=False, default="automation")   # ai | integration | automation | data | etl | elt
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    nodes = relationship("FlowNode", back_populates="flow", cascade="all, delete-orphan")
    connections = relationship("FlowConnection", back_populates="flow", cascade="all, delete-orphan")


class FlowNode(Base):
    __tablename__ = "flow_nodes"
    __table_args__ = (
        Index("idx_flow_nodes_flow_id", "flow_id"),
        Index("idx_flow_nodes_type", "type"),
        Index("idx_flow_nodes_subtype", "subtype"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    flow_id = Column(UUID(as_uuid=True), ForeignKey("flows.id", ondelete="CASCADE"), nullable=False)
    type = Column(Text, nullable=False)       # trigger | action | condition | ai | integration | transform | extract | load | custom
    subtype = Column(Text, nullable=False)    # e.g. webhook | salesforce | openai | if | javascript
    label = Column(Text, nullable=False)
    config = Column(JSON, default=dict)
    position_x = Column(Numeric, nullable=False)
    position_y = Column(Numeric, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    flow = relationship("Flow", back_populates="nodes")


class FlowConnection(Base):
    __tablename__ = "flow_connections"
    __table_args__ = (
        Index("idx_flow_connections_flow_id", "flow_id"),
        Index("idx_flow_connections_source_node_id", "source_node_id"),
        Index("idx_flow_connections_target_node_id", "target_node_id"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    flow_id = Column(UUID(as_uuid=True), ForeignKey("flows.id", ondelete="CASCADE"), nullable=False)
    source_node_id = Column(UUID(as_uuid=True), ForeignKey("flow_nodes.id", ondelete="CASCADE"), nullable=False)
    target_node_id = Column(UUID(as_uuid=True), ForeignKey("flow_nodes.id", ondelete="CASCADE"), nullable=False)
    source_handle = Column(Text, default="output")
    target_handle = Column(Text, default="input")
    mapping = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    flow = relationship("Flow", back_populates="connections")
