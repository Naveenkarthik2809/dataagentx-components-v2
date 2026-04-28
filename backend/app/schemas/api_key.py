from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class ApiKeyCreate(BaseModel):
    provider: str
    model: str
    label: str
    api_key: str
    user_id: Optional[UUID] = None
    workspace_id: Optional[UUID] = None


class ApiKeyResponse(BaseModel):
    id: UUID
    user_id: UUID
    workspace_id: Optional[UUID] = None
    provider: str
    model: str
    label: str
    is_active: bool
    last_used_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
