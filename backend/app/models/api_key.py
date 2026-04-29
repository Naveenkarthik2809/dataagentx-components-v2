import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import UUID

from app.models.base import Base


class ApiKey(Base):
    __tablename__ = "user_api_keys"
    __table_args__ = (
        # Partial unique indexes matching Supabase spec (NULL != NULL in SQL)
        Index(
            "uq_user_api_keys_personal",
            "user_id", "provider", "label",
            unique=True,
            postgresql_where="workspace_id IS NULL",
        ),
        Index(
            "uq_user_api_keys_workspace",
            "user_id", "workspace_id", "provider", "label",
            unique=True,
            postgresql_where="workspace_id IS NOT NULL",
        ),
        Index("idx_user_api_keys_user_provider", "user_id", "provider"),
        Index("idx_user_api_keys_workspace_provider", "workspace_id", "provider"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False)
    workspace_id = Column(UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=True)
    provider = Column(Text, nullable=False)           # openai | anthropic | gemini | ollama | localai
    model = Column(Text, nullable=False)
    label = Column(Text, nullable=False)
    api_key_encrypted = Column("api_key", Text, nullable=False)   # stored encrypted; DB column is `api_key`
    is_active = Column(Boolean, nullable=False, default=True)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
