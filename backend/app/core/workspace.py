"""
Workspace dependency — extracts and validates workspace context from requests.

Provides multi-tenant isolation by:
1. Extracting workspace_id from X-Workspace-Id header or JWT
2. Resolving the internal user ID from the Keycloak external_id
3. Returning a WorkspaceContext with user and Keycloak-provided permissions

Authorization (roles/permissions) is handled entirely by Keycloak.
The JWT already contains realm_access roles and client resource permissions.

This is a plug-in dependency — inject via Depends(get_workspace_context).
"""

import uuid as uuid_mod
from dataclasses import dataclass, field
from typing import Optional

from fastapi import Depends, Header, HTTPException, Request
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
    request: Request,
    x_workspace_id: Optional[str] = Header(None, alias="X-Workspace-Id"),
    current_user: UserContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorkspaceContext:
    """
    Extract workspace context from request headers and validate.

    - Reads X-Workspace-Id header
    - Falls back to ?workspace_id query parameter (for SSE/EventSource)
    - Falls back to workspace_id from JWT if header not provided
    - Resolves internal user ID from external_id (Keycloak sub)
    - Permissions are sourced from the Keycloak JWT (no DB lookup needed)
    - Returns 400 if no workspace_id can be determined
    """
    # Skip for exempt paths (current_user will be None)
    if current_user is None:
        return None  # type: ignore[return-value]

    # Determine workspace_id: header → query param → JWT
    workspace_id_str = x_workspace_id
    if not workspace_id_str:
        workspace_id_str = request.query_params.get("workspace_id")
    if not workspace_id_str:
        workspace_id_str = current_user.workspace_id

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

    # Resolve internal user ID from Keycloak external_id (sub claim)
    from app.models.workspaces import User
    db_user = db.query(User).filter(User.external_id == current_user.user_id).first()
    if db_user:
        current_user.user_id = str(db_user.id)

    # Permissions come directly from the Keycloak JWT
    # (realm_access.roles + resource_access client roles)
    permissions = current_user.permissions or []

    return WorkspaceContext(
        workspace_id=workspace_id,
        user=current_user,
        permissions=permissions,
    )
