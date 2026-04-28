from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class PersonaCreate(BaseModel):
    slug: str
    name: str
    description: Optional[str] = None
    system_prompt: Optional[str] = None
    model: str
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    max_tokens: int = Field(default=1024, ge=1)
    tags: list[Any] = []
    created_by: UUID
    workspace_id: Optional[UUID] = None
    is_system: bool = False
    is_active: bool = True


class PersonaUpdate(BaseModel):
    slug: Optional[str] = None
    name: Optional[str] = None
    description: Optional[str] = None
    system_prompt: Optional[str] = None
    model: Optional[str] = None
    temperature: Optional[float] = Field(default=None, ge=0.0, le=2.0)
    max_tokens: Optional[int] = Field(default=None, ge=1)
    tags: Optional[list[Any]] = None
    is_active: Optional[bool] = None


class PersonaResponse(BaseModel):
    id: UUID
    slug: str
    name: str
    description: Optional[str] = None
    system_prompt: Optional[str] = None
    model: str
    temperature: float
    max_tokens: int
    tags: list[Any]
    created_by: UUID
    workspace_id: Optional[UUID] = None
    is_system: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
