"""
Workspace router — CRUD for workspaces.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication

Provision flow:
1. Create user in users table
2. Create workspace with owner_id = user.id
3. Create workspace_members entry linking user to workspace with role "admin"

Route ordering: /me and /provision are registered BEFORE /{id} to avoid path conflicts.
"""

import uuid as uuid_mod
import sys
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, UserContext
from app.core.database import get_db
from app.core.pagination import PaginationParams, PaginationMeta, get_pagination, paginate_query
from app.core.response import success_response, error_response
from app.models.workspaces import User, Workspace, WorkspaceMember
from app.schemas.workspaces import WorkspaceCreate, WorkspaceUpdate
from app.services.base import GenericCRUDService

router = APIRouter(dependencies=[Depends(get_current_user)])
service = GenericCRUDService(Workspace)


def _workspace_to_dict(w: Workspace) -> dict:
    return {
        "id": str(w.id),
        "name": w.name,
        "slug": w.slug,
        "description": w.description,
        "region": w.region,
        "timezone": w.timezone,
        "owner_id": str(w.owner_id) if w.owner_id else None,
        "created_at": w.created_at.isoformat() if w.created_at else None,
        "updated_at": w.updated_at.isoformat() if w.updated_at else None,
    }


# ─── Legacy Endpoints (registered first to avoid /{id} path conflicts) ───────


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
            return success_response(data=[], message="Success")

        # Get workspaces via workspace_members
        memberships = (
            db.query(Workspace)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .filter(WorkspaceMember.user_id == user.id, Workspace.deleted_at.is_(None))
            .all()
        )
        data = [_workspace_to_dict(w) for w in memberships]
        return success_response(data=data)
    except Exception as exc:
        print(f"[WORKSPACE /me] ERROR: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        return error_response(message=f"Error: {exc}", status_code=500)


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
                return success_response(data=_workspace_to_dict(workspace))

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
        return success_response(
            data=_workspace_to_dict(workspace),
            message="Workspace created",
            status_code=201,
        )
    except Exception as exc:
        db.rollback()
        print(f"[PROVISION] ERROR: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        import traceback
        traceback.print_exc(file=sys.stderr)
        return error_response(message=f"Error: {exc}", status_code=500)


# ─── Standard CRUD Endpoints ─────────────────────────────────────────────────


@router.get("")
async def list_workspaces(
    current_user: UserContext = Depends(get_current_user),
    pagination: PaginationParams = Depends(get_pagination),
    db: Session = Depends(get_db),
):
    """List workspaces the current user is a member of, with pagination."""
    try:
        # Find user by external_id (Keycloak sub)
        user = db.query(User).filter(User.external_id == current_user.user_id).first()
        if not user:
            meta = PaginationMeta(
                totalCount=0,
                totalPages=0,
                currentPage=pagination.page or 1,
                pageSize=pagination.page_size,
            )
            return success_response(data=[], meta=meta.to_dict())

        # Build workspace query scoped to user's memberships
        query = (
            db.query(Workspace)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .filter(WorkspaceMember.user_id == user.id, Workspace.deleted_at.is_(None))
        )
        items, meta = paginate_query(query, pagination, id_column=Workspace.id)
        data = [_workspace_to_dict(w) for w in items]
        return success_response(data=data, meta=meta.to_dict())
    except Exception as exc:
        print(f"[WORKSPACE LIST] ERROR: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        return error_response(message=f"Error: {exc}", status_code=500)


@router.get("/{id}")
async def get_workspace(
    id: str,
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get a single workspace by ID."""
    try:
        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == uuid_mod.UUID(id), Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            return error_response(message="Not found", status_code=404)
        return success_response(data=_workspace_to_dict(workspace))
    except ValueError:
        return error_response(message="Invalid workspace ID format", status_code=400)
    except Exception as exc:
        return error_response(message=f"Error: {exc}", status_code=500)


@router.post("", status_code=201)
async def create_workspace(
    body: WorkspaceCreate,
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new workspace."""
    try:
        # Find user by external_id
        user = db.query(User).filter(User.external_id == current_user.user_id).first()
        if not user:
            return error_response(message="User not found", status_code=404)

        data = body.model_dump(exclude_unset=True)
        workspace = Workspace(
            owner_id=user.id,
            **data,
        )
        db.add(workspace)
        db.flush()

        # Add creator as admin member
        member = WorkspaceMember(
            workspace_id=workspace.id,
            user_id=user.id,
            role="admin",
        )
        db.add(member)

        db.commit()
        db.refresh(workspace)

        return success_response(
            data=_workspace_to_dict(workspace),
            status_code=201,
        )
    except Exception as exc:
        db.rollback()
        return error_response(message=f"Error: {exc}", status_code=500)


@router.put("/{id}")
async def update_workspace(
    id: str,
    body: WorkspaceUpdate,
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update an existing workspace."""
    try:
        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == uuid_mod.UUID(id), Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            return error_response(message="Not found", status_code=404)

        data = body.model_dump(exclude_unset=True)
        for key, value in data.items():
            if hasattr(workspace, key):
                setattr(workspace, key, value)
        workspace.updated_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(workspace)

        return success_response(data=_workspace_to_dict(workspace))
    except ValueError:
        return error_response(message="Invalid workspace ID format", status_code=400)
    except Exception as exc:
        db.rollback()
        return error_response(message=f"Error: {exc}", status_code=500)


@router.delete("/{id}", status_code=204)
async def delete_workspace(
    id: str,
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Soft-delete a workspace."""
    try:
        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == uuid_mod.UUID(id), Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            raise HTTPException(status_code=404, detail="Not found")

        workspace.deleted_at = datetime.now(timezone.utc)
        db.commit()
        return None
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error: {exc}")
