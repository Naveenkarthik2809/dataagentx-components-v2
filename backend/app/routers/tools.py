"""
Tools router — standalone CRUD for workspace-scoped tools.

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
from app.models.tools import Tool
from app.schemas.tools import ToolCreate, ToolResponse, ToolUpdate
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Tool)


@router.get("")
async def list_tools(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
):
    items, meta = service.list(db, ctx.workspace_id, pagination)
    data = [ToolResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_tool(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    tool = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=ToolResponse.model_validate(tool).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_tool(
    body: ToolCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    tool = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=ToolResponse.model_validate(tool).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_tool(
    id: str,
    body: ToolUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    tool = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=ToolResponse.model_validate(tool).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_tool(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)
