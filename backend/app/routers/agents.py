"""
Agents router — CRUD + run + RAG reindex actions.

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
from app.models.agents import Agent
from app.schemas.agents import AgentCreate, AgentResponse, AgentUpdate
from app.services.agents import build_agent_service
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Agent)
agent_service = build_agent_service()


@router.get("")
async def list_agents(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    data = [AgentResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_agent(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    agent = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=AgentResponse.model_validate(agent).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_agent(
    body: AgentCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    # Auto-set owner_id from auth context if not provided
    if "owner_id" not in data or data["owner_id"] is None:
        data["owner_id"] = ctx.user.user_id
    agent = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=AgentResponse.model_validate(agent).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_agent(
    id: str,
    body: AgentUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    agent = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=AgentResponse.model_validate(agent).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_agent(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Custom Actions ───────────────────────────────────────────────────────────


@router.post("/{id}/run")
async def run_agent(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    result = agent_service.run(
        db, UUID(id), ctx.workspace_id, "manual", ctx.user.user_id
    )
    return success_response(data=result)


@router.post("/{id}/rag/{rid}/reindex")
async def reindex_rag(
    id: str,
    rid: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    result = agent_service.reindex_rag(db, UUID(id), rid, ctx.workspace_id)
    return success_response(data=result)
