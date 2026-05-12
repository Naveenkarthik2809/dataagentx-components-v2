"""
Workspace router — CRUD for workspaces.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
Uses SQLAlchemy ORM with the Workspace model.
"""

import uuid as uuid_mod
import sys
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, UserContext
from app.core.database import get_db
from app.models.workspaces import Workspace

router = APIRouter(dependencies=[Depends(get_current_user)])


def _workspace_to_dict(w: Workspace) -> dict:
    """Serialize a Workspace ORM object to a dict."""
    return {
        "id": str(w.id),
        "name": w.name,
        "slug": w.slug,
        "description": w.description,
        "plan": w.plan,
        "status": w.status,
        "owner_id": str(w.owner_id) if w.owner_id else None,
        "member_count": w.member_count,
        "created_at": w.created_at.isoformat() if w.created_at else None,
        "updated_at": w.updated_at.isoformat() if w.updated_at else None,
    }


@router.get("/me")
async def list_my_workspaces(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all workspaces accessible to the current user."""
    try:
        workspaces = (
            db.query(Workspace)
            .filter(Workspace.deleted_at.is_(None))
            .order_by(Workspace.name)
            .all()
        )
        data = [_workspace_to_dict(w) for w in workspaces]
        return {"success": True, "data": data, "message": "Success", "meta": None}
    except Exception as exc:
        print(f"[WORKSPACE /me] ERROR: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        return {"success": False, "data": None, "message": f"Error: {exc}", "meta": None}


@router.post("/provision")
async def provision_workspace(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Provision a default workspace for the current user."""
    try:
        # Check if any workspace already exists
        existing = (
            db.query(Workspace)
            .filter(Workspace.deleted_at.is_(None))
            .first()
        )
        if existing:
            return {"success": True, "data": _workspace_to_dict(existing), "message": "Success", "meta": None}

        # Create workspace named "<FirstName>'s Workspace"
        user_name = current_user.name or current_user.email or "User"
        first_name = user_name.split(" ")[0] if " " in user_name else user_name
        workspace_name = f"{first_name}'s Workspace"
        slug = first_name.lower().replace(" ", "-") + "-workspace"
        workspace_id = uuid_mod.uuid4()

        workspace = Workspace(
            id=workspace_id,
            name=workspace_name,
            slug=slug,
            description="Default workspace",
            plan="pro",
            status="active",
            owner_id=workspace_id,  # self-reference placeholder
            member_count=1,
            settings={},
        )
        db.add(workspace)
        db.commit()
        db.refresh(workspace)

        print(f"[WORKSPACE /provision] Created: {workspace_name} ({workspace_id})", file=sys.stderr, flush=True)
        return {"success": True, "data": _workspace_to_dict(workspace), "message": "Workspace created", "meta": None}
    except Exception as exc:
        db.rollback()
        print(f"[WORKSPACE /provision] ERROR: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        import traceback
        traceback.print_exc(file=sys.stderr)
        return {"success": False, "data": None, "message": f"Error: {exc}", "meta": None}


@router.get("")
async def list_workspaces(
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all workspaces."""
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
