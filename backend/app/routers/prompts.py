"""
Prompts router — standalone CRUD for workspace-scoped prompts.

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
from app.models.prompts import Prompt
from app.schemas.prompts import PromptCreate, PromptResponse, PromptUpdate
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Prompt)


@router.get("")
async def list_prompts(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
):
    items, meta = service.list(db, ctx.workspace_id, pagination)
    data = [PromptResponse.model_validate(item).model_dump(mode="json") for item in items]
    return success_response(data=data, meta=meta.to_dict())


@router.get("/{id}")
async def get_prompt(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    prompt = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=PromptResponse.model_validate(prompt).model_dump(mode="json"))


@router.post("", status_code=201)
async def create_prompt(
    body: PromptCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    prompt = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(
        data=PromptResponse.model_validate(prompt).model_dump(mode="json"),
        status_code=201,
    )


@router.put("/{id}")
async def update_prompt(
    id: str,
    body: PromptUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    prompt = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=PromptResponse.model_validate(prompt).model_dump(mode="json"))


@router.delete("/{id}", status_code=204)
async def delete_prompt(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)
