from typing import Any, Optional
from pydantic import BaseModel


class SubscriptionActivateRequest(BaseModel):
    config: dict[str, Any] = {}


class OAuthRefreshRequest(BaseModel):
    connector_id: Optional[str] = None


class AgentRunRequest(BaseModel):
    persona_id: str
    messages: list[dict[str, Any]] = []
    user_message: Optional[str] = ""
