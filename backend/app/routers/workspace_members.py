"""
Workspace Members router — CRUD for workspace members.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
"""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.schemas.workspace_members import AddMemberRequest
from app.services.workspace_members import WorkspaceMembersService

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("")
async def list_members(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service = WorkspaceMembersService(db)
    members = service.list_members(ctx.workspace_id)
    return success_response(data=members)


@router.post("", status_code=201)
async def add_member(
    body: AddMemberRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service = WorkspaceMembersService(db)
    member = service.add_member(
        workspace_id=ctx.workspace_id,
        acting_user_id=UUID(ctx.user.user_id),
        email=body.email,
        role=body.role.value,
    )
    return success_response(data=member, status_code=201)


@router.delete("/{member_id}")
async def remove_member(
    member_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    service = WorkspaceMembersService(db)
    service.remove_member(
        workspace_id=ctx.workspace_id,
        acting_user_id=UUID(ctx.user.user_id),
        member_id=UUID(member_id),
    )
    return success_response(message="Member removed successfully")
