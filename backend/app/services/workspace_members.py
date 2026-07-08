"""
WorkspaceMembersService — Manages workspace member CRUD operations.

Handles listing, adding, and removing workspace members with
owner-only mutation enforcement, email-based user lookup, and
cross-table joins for enriched member data.

Not extending GenericCRUDService because workspace_members doesn't
follow the standard workspace-scoped pattern — it IS the workspace
scoping mechanism.
"""

from typing import Optional
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.workspaces import User, Workspace, WorkspaceMember


class WorkspaceMembersService:
    """Service for workspace member CRUD operations."""

    def __init__(self, db: Session):
        self.db = db

    def _get_workspace(self, workspace_id: UUID) -> Workspace:
        """Fetch workspace or raise 404."""
        workspace = (
            self.db.query(Workspace)
            .filter(Workspace.id == workspace_id, Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            raise HTTPException(status_code=404, detail="Workspace not found")
        return workspace

    def _assert_owner(self, workspace: Workspace, user_id: UUID) -> None:
        """Raise 403 if user is not the workspace owner."""
        if workspace.owner_id != user_id:
            raise HTTPException(
                status_code=403,
                detail="Only the workspace owner can perform this action",
            )

    def list_members(self, workspace_id: UUID) -> list[dict]:
        """Return all members of a workspace with user details."""
        results = (
            self.db.query(WorkspaceMember, User)
            .join(User, WorkspaceMember.user_id == User.id)
            .filter(WorkspaceMember.workspace_id == workspace_id)
            .all()
        )
        return [
            {
                "id": str(member.id),
                "user_id": str(member.user_id),
                "email": user.email,
                "name": user.name,
                "role": member.role,
                "created_at": member.created_at.isoformat() if member.created_at else None,
            }
            for member, user in results
        ]

    def add_member(
        self,
        workspace_id: UUID,
        acting_user_id: UUID,
        email: str,
        role: str = "admin",
    ) -> dict:
        """Add a user to the workspace by email. Owner-only."""
        workspace = self._get_workspace(workspace_id)
        self._assert_owner(workspace, acting_user_id)

        # Lookup user by email
        user = self.db.query(User).filter(User.email == email).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        # Check existing membership
        existing = (
            self.db.query(WorkspaceMember)
            .filter(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == user.id,
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=409,
                detail="User is already a member of this workspace",
            )

        # Create membership record
        member = WorkspaceMember(
            workspace_id=workspace_id,
            user_id=user.id,
            role=role,
        )
        self.db.add(member)
        self.db.commit()
        self.db.refresh(member)

        return {
            "id": str(member.id),
            "user_id": str(member.user_id),
            "email": user.email,
            "name": user.name,
            "role": member.role,
            "created_at": member.created_at.isoformat() if member.created_at else None,
        }

    def remove_member(
        self,
        workspace_id: UUID,
        acting_user_id: UUID,
        member_id: UUID,
    ) -> None:
        """Remove a member from the workspace. Owner-only. Cannot remove self."""
        workspace = self._get_workspace(workspace_id)
        self._assert_owner(workspace, acting_user_id)

        # Find member record
        member = (
            self.db.query(WorkspaceMember)
            .filter(
                WorkspaceMember.id == member_id,
                WorkspaceMember.workspace_id == workspace_id,
            )
            .first()
        )
        if not member:
            raise HTTPException(status_code=404, detail="Member not found")

        # Prevent owner from removing themselves
        if member.user_id == acting_user_id:
            raise HTTPException(
                status_code=400,
                detail="Cannot remove yourself from the workspace",
            )

        self.db.delete(member)
        self.db.commit()

    def is_member(self, workspace_id: UUID, user_id: UUID) -> bool:
        """Check if a user is a member of the workspace."""
        exists = (
            self.db.query(WorkspaceMember)
            .filter(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == user_id,
            )
            .first()
        )
        return exists is not None
