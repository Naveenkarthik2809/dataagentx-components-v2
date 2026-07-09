"""
Contracts router — CRUD + validate action.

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
from app.models.reports import Contract
from app.schemas.reports import ContractCreate, ContractUpdate
from app.services.base import GenericCRUDService
from app.services.contracts import build_contract_service

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Contract)
contract_service = build_contract_service()


@router.get("")
async def list_contracts(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
    include_deleted: bool = False,
):
    items, meta = service.list(db, ctx.workspace_id, pagination, include_deleted=include_deleted)
    return success_response(data=[item.__dict__ for item in items], meta=meta.to_dict())


@router.get("/{id}")
async def get_contract(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    item = service.get(db, UUID(id), ctx.workspace_id)
    return success_response(data=item.__dict__)


@router.post("", status_code=201)
async def create_contract(
    body: ContractCreate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.create(db, ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=item.__dict__, status_code=201)


@router.put("/{id}")
async def update_contract(
    id: str,
    body: ContractUpdate,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    item = service.update(db, UUID(id), ctx.workspace_id, ctx.user.user_id, data)
    return success_response(data=item.__dict__)


@router.delete("/{id}", status_code=204)
async def delete_contract(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service.delete(db, UUID(id), ctx.workspace_id, ctx.user.user_id)


# ─── Custom Actions ───────────────────────────────────────────────────────────


@router.post("/{id}/validate")
async def validate_contract(
    id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    result = contract_service.validate(db, UUID(id), ctx.workspace_id)
    return success_response(data=result)
