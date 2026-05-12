"""
Workspace router — CRUD for workspaces.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication

Provision flow:
1. Create user in users table
2. Create workspace with owner_id = user.id
3. Create workspace_members entry linking user to workspace with role "admin"
"""

import uuid as uuid_mod
import sys
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, UserContext
from app.core.database import get_db
from app.models.workspaces import User, Workspace, WorkspaceMember

router = APIRouter(dependencies=[Depends(get_current_user)])


def _workspace_to_dict(w: Workspace) -> dict:
    return {
        "id": str(w.id),
        "name": w.name,
        "slug": w.slug,
        "description": w.description,
        "owner_id": str(w.owner_id) if w.owner_id else None,
        "created_at": w.created_at.isoformat() if w.created_at else None,
        "updated_at": w.updated_at.isoformat() if w.updated_at else None,
    }


@router.get("/me")
async def list_my_workspaces(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List workspaces the current user is a member of."""
    try:
        # Find user by external_id (Keycloak sub)
        user = db.query(User).filter(User.external_id == current_user.user_id).first()
        if not user:
            return {"success": True, "data": [], "message": "Success", "meta": None}

        # Get workspaces via workspace_members
        memberships = (
            db.query(Workspace)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .filter(WorkspaceMember.user_id == user.id, Workspace.deleted_at.is_(None))
            .all()
        )
        data = [_workspace_to_dict(w) for w in memberships]
        return {"success": True, "data": data, "message": "Success", "meta": None}
    except Exception as exc:
        print(f"[WORKSPACE /me] ERROR: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        return {"success": False, "data": None, "message": f"Error: {exc}", "meta": None}


@router.post("/provision")
async def provision_workspace(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Provision flow:
    1. Find or create user
    2. Create workspace with owner_id = user.id
    3. Add workspace_members entry (user_id, workspace_id, role=admin)
    """
    try:
        # Step 1: Find or create user
        user = db.query(User).filter(User.external_id == current_user.user_id).first()
        if not user:
            user = User(
                email=current_user.email or f"{current_user.user_id}@dataagentx.local",
                name=current_user.name or "User",
                external_id=current_user.user_id,
                status="active",
            )
            db.add(user)
            db.flush()  # Get user.id assigned
            print(f"[PROVISION] Created user: {user.name} ({user.id})", file=sys.stderr, flush=True)

        # Check if user already has a workspace
        existing_membership = (
            db.query(WorkspaceMember)
            .filter(WorkspaceMember.user_id == user.id)
            .first()
        )
        if existing_membership:
            workspace = db.query(Workspace).filter(Workspace.id == existing_membership.workspace_id).first()
            if workspace:
                return {"success": True, "data": _workspace_to_dict(workspace), "message": "Success", "meta": None}

        # Step 2: Create workspace
        user_name = current_user.name or current_user.email or "User"
        first_name = user_name.split(" ")[0] if " " in user_name else user_name
        workspace_name = f"{first_name}'s Workspace"
        slug = first_name.lower().replace(" ", "-") + "-workspace"

        workspace = Workspace(
            name=workspace_name,
            slug=slug,
            owner_id=user.id,
            description="Default workspace",
            settings={},
        )
        db.add(workspace)
        db.flush()  # Get workspace.id assigned
        print(f"[PROVISION] Created workspace: {workspace.name} ({workspace.id})", file=sys.stderr, flush=True)

        # Step 3: Add workspace_members entry
        member = WorkspaceMember(
            workspace_id=workspace.id,
            user_id=user.id,
            role="admin",
        )
        db.add(member)

        db.commit()
        db.refresh(workspace)

        print(f"[PROVISION] Done! User {user.id} -> Workspace {workspace.id} (admin)", file=sys.stderr, flush=True)
        return {"success": True, "data": _workspace_to_dict(workspace), "message": "Workspace created", "meta": None}
    except Exception as exc:
        db.rollback()
        print(f"[PROVISION] ERROR: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        import traceback
        traceback.print_exc(file=sys.stderr)
        return {"success": False, "data": None, "message": f"Error: {exc}", "meta": None}


@router.get("")
async def list_workspaces(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await list_my_workspaces(current_user=current_user, db=db)


@router.get("/{id}")
async def get_workspace(
    id: str,
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == uuid_mod.UUID(id), Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            return {"success": False, "data": None, "message": "Not found", "meta": None}
        return {"success": True, "data": _workspace_to_dict(workspace), "message": "Success", "meta": None}
    except Exception as exc:
        return {"success": False, "data": None, "message": f"Error: {exc}", "meta": None}


@router.delete("/{id}")
async def delete_workspace(
    id: str,
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == uuid_mod.UUID(id), Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            return {"success": False, "data": None, "message": "Not found", "meta": None}
        workspace.deleted_at = datetime.now(timezone.utc)
        db.commit()
        return {"success": True, "data": None, "message": "Deleted", "meta": None}
    except Exception as exc:
        db.rollback()
        return {"success": False, "data": None, "message": f"Error: {exc}", "meta": None}
