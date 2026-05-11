"""
Workspace dependency — extracts and validates workspace context from requests.

Provides multi-tenant isolation by:
1. Extracting workspace_id from X-Workspace-Id header
2. Verifying the authenticated user is a member of that workspace
3. Returning a WorkspaceContext with user, workspace, and permissions

This is a plug-in dependency — inject via Depends(get_workspace_context).
"""

import uuid as uuid_mod
from dataclasses import dataclass, field
from typing import Optional

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.core.auth import UserContext, get_current_user
from app.core.database import get_db


@dataclass
class WorkspaceContext:
    """Resolved workspace context for the current request."""
    workspace_id: uuid_mod.UUID
    user: UserContext
    permissions: list[str] = field(default_factory=list)


def get_workspace_context(
    x_workspace_id: Optional[str] = Header(None, alias="X-Workspace-Id"),
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorkspaceContext:
    """
    Extract workspace context from request headers and validate membership.

    - Reads X-Workspace-Id header
    - Falls back to workspace_id from JWT if header not provided
    - Verifies user is a member of the workspace via user_roles table
    - Returns 400 if no workspace_id can be determined
    - Returns 404 if user is not a member (avoids info leakage)
    """
    # Skip for exempt paths (current_user will be None)
    if current_user is None:
        return None  # type: ignore[return-value]

    # Determine workspace_id
    workspace_id_str = x_workspace_id or current_user.workspace_id
    if not workspace_id_str:
        raise HTTPException(
            status_code=400,
            detail="X-Workspace-Id header is required",
        )

    try:
        workspace_id = uuid_mod.UUID(workspace_id_str)
    except (ValueError, AttributeError):
        raise HTTPException(
            status_code=400,
            detail="Invalid X-Workspace-Id format — must be a valid UUID",
        )

    # Verify workspace exists and user is a member
    # Import here to avoid circular imports (models depend on base which is in same package)
    from app.models.workspaces import UserRole

    membership = (
        db.query(UserRole)
        .filter(
            UserRole.user_id == current_user.user_id,
            UserRole.workspace_id == workspace_id,
            UserRole.deleted_at.is_(None),
        )
        .first()
    )

    if not membership:
        # Return 404 to avoid leaking workspace existence info
        raise HTTPException(
            status_code=404,
            detail="Resource not found",
        )

    # Resolve permissions from the user's role
    from app.models.workspaces import Role

    role = db.query(Role).filter(Role.id == membership.role_id).first()
    permissions = []
    if role and role.permissions:
        permissions = [
            f"{p.get('resource', '')}.{p.get('action', '')}"
            for p in role.permissions
            if p.get("effect") == "allow"
        ]

    return WorkspaceContext(
        workspace_id=workspace_id,
        user=current_user,
        permissions=permissions,
    )
