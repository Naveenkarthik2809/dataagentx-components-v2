"""
Agent Webhook Deliveries router — list + retrieve (sub-resource of agents).

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.pagination import PaginationParams, get_pagination
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.agents import AgentWebhookDelivery
from app.schemas.agents import AgentWebhookDeliveryResponse
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(AgentWebhookDelivery)


@router.get("")
async def list_agent_webhook_deliveries(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    agent_id: str | None = None,
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    if agent_id:
        items = [i for i in items if str(i.agent_id) == agent_id]
    data = [AgentWebhookDeliveryResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_agent_webhook_delivery(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=AgentWebhookDeliveryResponse.model_validate(item).model_dump(mode="json"))
