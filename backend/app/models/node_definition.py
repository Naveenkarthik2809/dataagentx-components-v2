import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSON, UUID

from app.models.base import Base


class NodeDefinition(Base):
    """Catalogue of all available flow node types. Seeded with 100+ rows."""
    __tablename__ = "node_definitions"
    __table_args__ = (UniqueConstraint("type", "subtype"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    type = Column(Text, nullable=False)        # Apps | Triggers | AI | Flow Controls | Utilities | Data | Custom
    subtype = Column(Text, nullable=False)     # unique within type, e.g. salesforce | openai | if
    label = Column(Text, nullable=False)
    icon = Column(Text, nullable=True)
    color = Column(Text, nullable=True)
    category = Column(Text, nullable=False)    # Apps | Triggers | AI | Flow Controls | Utilities | Data | Custom
    description = Column(Text, nullable=True)
    inputs = Column(Integer, nullable=False)
    outputs = Column(Integer, nullable=False)
    status = Column(Text, nullable=False)      # active | v2 | v3
    config_schema = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)
