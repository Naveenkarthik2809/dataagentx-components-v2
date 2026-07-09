"""
Resource Permissions router — API endpoints for managing resource-level access.

Endpoints:
- GET  /resource-permissions/                       — List permissions for a resource
- POST /resource-permissions/                       — Grant permission to a user
- DELETE /resource-permissions/{permission_id}      — Revoke a permission
- GET  /resource-permissions/me                     — List current user's permissions
- GET  /resource-permissions/check                  — Check if current user has access

🔒 PROTECTED: All endpoints require authenticated workspace context.
"""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel as PydanticBaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import error_response, success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.services.resource_permission_service import ResourcePermissionService

router = APIRouter()


# ─── Request/Response Schemas ─────────────────────────────────────────────────


class GrantPermissionRequest(PydanticBaseModel):
    user_id: str
    resource_type: str  # 'pipeline_project' or 'pipeline'
    resource_id: str
    role: str  # 'owner' or 'editor'


class RevokePermissionRequest(PydanticBaseModel):
    user_id: str
    resource_type: str
    resource_id: str


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.get("/")
async def list_resource_permissions(
    resource_type: str = Query(..., description="Resource type: pipeline_project or pipeline"),
    resource_id: str = Query(..., description="UUID of the resource"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List all active permissions for a specific resource."""
    try:
        resource_uuid = UUID(resource_id)
    except (ValueError, TypeError):
        return error_response(message="Invalid resource_id format", status_code=400)

    if resource_type not in ("pipeline_project", "pipeline"):
        return error_response(message="resource_type must be 'pipeline_project' or 'pipeline'", status_code=400)

    service = ResourcePermissionService(db)
    permissions = service.list_resource_permissions(
        workspace_id=ctx.workspace_id,
        resource_type=resource_type,
        resource_id=resource_uuid,
    )

    return success_response(data=[
        {
            "id": str(p.id),
            "user_id": str(p.user_id),
            "resource_type": p.resource_type,
            "resource_id": str(p.resource_id),
            "role": p.role,
            "granted_by": str(p.granted_by) if p.granted_by else None,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p in permissions
    ])


@router.post("/")
async def grant_permission(
    body: GrantPermissionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Grant a permission on a resource to a user."""
    # Validate inputs
    if body.resource_type not in ("pipeline_project", "pipeline"):
        return error_response(message="resource_type must be 'pipeline_project' or 'pipeline'", status_code=400)
    if body.role not in ("owner", "editor"):
        return error_response(message="role must be 'owner' or 'editor'", status_code=400)

    try:
        user_uuid = UUID(body.user_id)
        resource_uuid = UUID(body.resource_id)
    except (ValueError, TypeError):
        return error_response(message="Invalid UUID format for user_id or resource_id", status_code=400)

    acting_user_id = UUID(ctx.user.user_id)

    # Verify the resource exists
    if not _verify_resource_exists(db, ctx.workspace_id, body.resource_type, resource_uuid):
        return error_response(message=f"Resource '{body.resource_id}' not found", status_code=404)

    # Verify the target user exists
    from app.models.workspaces import User
    target_user = db.query(User).filter(User.id == user_uuid).first()
    if not target_user:
        return error_response(message=f"User '{body.user_id}' not found", status_code=404)

    service = ResourcePermissionService(db)
    permission = service.grant_permission(
        workspace_id=ctx.workspace_id,
        user_id=user_uuid,
        resource_type=body.resource_type,
        resource_id=resource_uuid,
        role=body.role,
        granted_by=acting_user_id,
    )
    db.commit()

    return success_response(
        data={
            "id": str(permission.id),
            "user_id": str(permission.user_id),
            "resource_type": permission.resource_type,
            "resource_id": str(permission.resource_id),
            "role": permission.role,
            "granted_by": str(permission.granted_by) if permission.granted_by else None,
            "created_at": permission.created_at.isoformat() if permission.created_at else None,
        },
        message="Permission granted successfully",
    )


@router.delete("/{permission_id}")
async def revoke_permission_by_id(
    permission_id: UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Revoke a specific permission by its ID (soft-delete)."""
    from datetime import datetime, timezone
    from app.models.resource_permissions import ResourcePermission

    permission = (
        db.query(ResourcePermission)
        .filter(
            ResourcePermission.id == permission_id,
            ResourcePermission.workspace_id == ctx.workspace_id,
            ResourcePermission.deleted_at.is_(None),
        )
        .first()
    )
    if not permission:
        return error_response(message="Permission not found", status_code=404)

    permission.deleted_at = datetime.now(timezone.utc)
    db.commit()

    return success_response(data=None, message="Permission revoked successfully")


@router.post("/revoke")
async def revoke_permission(
    body: RevokePermissionRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Revoke a user's permission on a specific resource."""
    try:
        user_uuid = UUID(body.user_id)
        resource_uuid = UUID(body.resource_id)
    except (ValueError, TypeError):
        return error_response(message="Invalid UUID format", status_code=400)

    if body.resource_type not in ("pipeline_project", "pipeline"):
        return error_response(message="resource_type must be 'pipeline_project' or 'pipeline'", status_code=400)

    service = ResourcePermissionService(db)
    revoked = service.revoke_permission(
        workspace_id=ctx.workspace_id,
        user_id=user_uuid,
        resource_type=body.resource_type,
        resource_id=resource_uuid,
    )
    db.commit()

    if not revoked:
        return error_response(message="No active permission found for this user on this resource", status_code=404)

    return success_response(data=None, message="Permission revoked successfully")


@router.get("/me")
async def get_my_permissions(
    resource_type: Optional[str] = Query(None, description="Filter by resource type"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List all permissions for the current authenticated user in this workspace."""
    acting_user_id = UUID(ctx.user.user_id)

    if resource_type and resource_type not in ("pipeline_project", "pipeline"):
        return error_response(message="resource_type must be 'pipeline_project' or 'pipeline'", status_code=400)

    service = ResourcePermissionService(db)
    permissions = service.list_user_permissions(
        workspace_id=ctx.workspace_id,
        user_id=acting_user_id,
        resource_type=resource_type,
    )

    return success_response(data=[
        {
            "id": str(p.id),
            "resource_type": p.resource_type,
            "resource_id": str(p.resource_id),
            "role": p.role,
            "granted_by": str(p.granted_by) if p.granted_by else None,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p in permissions
    ])


@router.get("/check")
async def check_permission(
    resource_type: str = Query(..., description="Resource type: pipeline_project or pipeline"),
    resource_id: str = Query(..., description="UUID of the resource"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Check if the current user has access to a specific resource.

    Returns the user's role on the resource, or null if no access.
    """
    try:
        resource_uuid = UUID(resource_id)
    except (ValueError, TypeError):
        return error_response(message="Invalid resource_id format", status_code=400)

    if resource_type not in ("pipeline_project", "pipeline"):
        return error_response(message="resource_type must be 'pipeline_project' or 'pipeline'", status_code=400)

    acting_user_id = UUID(ctx.user.user_id)
    service = ResourcePermissionService(db)
    role = service.get_user_role(
        workspace_id=ctx.workspace_id,
        user_id=acting_user_id,
        resource_type=resource_type,
        resource_id=resource_uuid,
    )

    return success_response(data={
        "has_access": role is not None,
        "role": role,
        "resource_type": resource_type,
        "resource_id": resource_id,
    })


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _verify_resource_exists(db: Session, workspace_id: UUID, resource_type: str, resource_id: UUID) -> bool:
    """Verify that a resource exists and belongs to the workspace."""
    if resource_type == "pipeline_project":
        from app.models.pipeline_projects import PipelineProject
        return (
            db.query(PipelineProject)
            .filter(
                PipelineProject.id == resource_id,
                PipelineProject.workspace_id == workspace_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        ) is not None
    elif resource_type == "pipeline":
        from app.models.pipelines import Pipeline
        return (
            db.query(Pipeline)
            .filter(
                Pipeline.id == resource_id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        ) is not None
    return False
