from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel


class WorkspaceConnectorCreate(BaseModel):
    workspace_id: Optional[str] = None
    connector_id: Optional[str] = None
    data_source_id: Optional[str] = None
    name: str
    display_name: Optional[str] = None
    api_type: str
    auth_type: str
    tenant_support: Optional[Any] = None
    credentials: Optional[Any] = None
    account_info: Optional[Any] = None
    region: Optional[str] = None
    field_mapping: Optional[Any] = None


class WorkspaceConnectorUpdate(BaseModel):
    connector_id: Optional[str] = None
    data_source_id: Optional[str] = None
    name: Optional[str] = None
    display_name: Optional[str] = None
    api_type: Optional[str] = None
    auth_type: Optional[str] = None
    tenant_support: Optional[Any] = None
    credentials: Optional[Any] = None
    account_info: Optional[Any] = None
    region: Optional[str] = None
    field_mapping: Optional[Any] = None


class WorkspaceConnectorResponse(BaseModel):
    id: UUID
    workspace_id: UUID
    connector_id: Optional[str] = None
    data_source_id: Optional[str] = None
    name: str
    display_name: Optional[str] = None
    api_type: str
    auth_type: str
    tenant_support: Optional[Any] = None
    credentials: Optional[Any] = None
    account_info: Optional[Any] = None
    region: Optional[str] = None
    field_mapping: Optional[Any] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
