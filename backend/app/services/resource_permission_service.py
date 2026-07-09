"""
ResourcePermissionService — Manages resource-level permissions.

Provides methods to grant, check, and revoke permissions on
pipeline_projects and pipelines. Designed to be called from
service layers (import, create) to automatically assign permissions.
"""

from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.resource_permissions import ResourcePermission


class ResourcePermissionService:
    """Manages resource-level permission records."""

    def __init__(self, db: Session):
        self.db = db

    def grant_permission(
        self,
        workspace_id: UUID,
        user_id: UUID,
        resource_type: str,
        resource_id: UUID,
        role: str,
        granted_by: Optional[UUID] = None,
    ) -> ResourcePermission:
        """Grant a permission on a resource to a user.

        If the user already has a permission on this resource, it is updated
        (upsert semantics). If the existing permission was soft-deleted, it
        is reactivated with the new role.

        Args:
            workspace_id: Workspace scope.
            user_id: User receiving the permission.
            resource_type: 'pipeline_project' or 'pipeline'.
            resource_id: UUID of the target resource.
            role: 'owner' or 'editor'.
            granted_by: User who granted this (usually the acting user).

        Returns:
            The created or updated ResourcePermission record.
        """
        # Check for existing record (including soft-deleted)
        existing = (
            self.db.query(ResourcePermission)
            .filter(
                ResourcePermission.workspace_id == workspace_id,
                ResourcePermission.user_id == user_id,
                ResourcePermission.resource_type == resource_type,
                ResourcePermission.resource_id == resource_id,
            )
            .first()
        )

        if existing:
            # Reactivate if soft-deleted, and update role
            existing.deleted_at = None
            existing.role = role
            if granted_by:
                existing.granted_by = granted_by
            self.db.flush()
            return existing

        permission = ResourcePermission(
            workspace_id=workspace_id,
            user_id=user_id,
            resource_type=resource_type,
            resource_id=resource_id,
            role=role,
            granted_by=granted_by,
        )
        self.db.add(permission)
        self.db.flush()
        return permission

    def grant_owner(
        self,
        workspace_id: UUID,
        user_id: UUID,
        resource_type: str,
        resource_id: UUID,
        granted_by: Optional[UUID] = None,
    ) -> ResourcePermission:
        """Shortcut to grant 'owner' role on a resource."""
        return self.grant_permission(
            workspace_id=workspace_id,
            user_id=user_id,
            resource_type=resource_type,
            resource_id=resource_id,
            role="owner",
            granted_by=granted_by,
        )

    def grant_editor(
        self,
        workspace_id: UUID,
        user_id: UUID,
        resource_type: str,
        resource_id: UUID,
        granted_by: Optional[UUID] = None,
    ) -> ResourcePermission:
        """Shortcut to grant 'editor' role on a resource."""
        return self.grant_permission(
            workspace_id=workspace_id,
            user_id=user_id,
            resource_type=resource_type,
            resource_id=resource_id,
            role="editor",
            granted_by=granted_by,
        )

    def has_permission(
        self,
        workspace_id: UUID,
        user_id: UUID,
        resource_type: str,
        resource_id: UUID,
        required_role: Optional[str] = None,
    ) -> bool:
        """Check if a user has any active permission on a resource.

        Args:
            workspace_id: Workspace scope.
            user_id: User to check.
            resource_type: 'pipeline_project' or 'pipeline'.
            resource_id: UUID of the target resource.
            required_role: If specified, checks for this exact role.
                           If None, any role (owner or editor) grants access.

        Returns:
            True if user has permission, False otherwise.
        """
        query = (
            self.db.query(ResourcePermission)
            .filter(
                ResourcePermission.workspace_id == workspace_id,
                ResourcePermission.user_id == user_id,
                ResourcePermission.resource_type == resource_type,
                ResourcePermission.resource_id == resource_id,
                ResourcePermission.deleted_at.is_(None),
            )
        )
        if required_role:
            query = query.filter(ResourcePermission.role == required_role)
        return query.first() is not None

    def get_user_role(
        self,
        workspace_id: UUID,
        user_id: UUID,
        resource_type: str,
        resource_id: UUID,
    ) -> Optional[str]:
        """Get the user's role on a resource, or None if no permission."""
        perm = (
            self.db.query(ResourcePermission)
            .filter(
                ResourcePermission.workspace_id == workspace_id,
                ResourcePermission.user_id == user_id,
                ResourcePermission.resource_type == resource_type,
                ResourcePermission.resource_id == resource_id,
                ResourcePermission.deleted_at.is_(None),
            )
            .first()
        )
        return perm.role if perm else None

    def revoke_permission(
        self,
        workspace_id: UUID,
        user_id: UUID,
        resource_type: str,
        resource_id: UUID,
    ) -> bool:
        """Soft-delete a user's permission on a resource.

        Returns True if a permission was found and revoked, False otherwise.
        """
        from datetime import datetime, timezone

        perm = (
            self.db.query(ResourcePermission)
            .filter(
                ResourcePermission.workspace_id == workspace_id,
                ResourcePermission.user_id == user_id,
                ResourcePermission.resource_type == resource_type,
                ResourcePermission.resource_id == resource_id,
                ResourcePermission.deleted_at.is_(None),
            )
            .first()
        )
        if not perm:
            return False
        perm.deleted_at = datetime.now(timezone.utc)
        self.db.flush()
        return True

    def list_resource_permissions(
        self,
        workspace_id: UUID,
        resource_type: str,
        resource_id: UUID,
    ) -> list[ResourcePermission]:
        """List all active permissions for a specific resource."""
        return (
            self.db.query(ResourcePermission)
            .filter(
                ResourcePermission.workspace_id == workspace_id,
                ResourcePermission.resource_type == resource_type,
                ResourcePermission.resource_id == resource_id,
                ResourcePermission.deleted_at.is_(None),
            )
            .all()
        )

    def list_user_permissions(
        self,
        workspace_id: UUID,
        user_id: UUID,
        resource_type: Optional[str] = None,
    ) -> list[ResourcePermission]:
        """List all active permissions for a user in a workspace."""
        query = (
            self.db.query(ResourcePermission)
            .filter(
                ResourcePermission.workspace_id == workspace_id,
                ResourcePermission.user_id == user_id,
                ResourcePermission.deleted_at.is_(None),
            )
        )
        if resource_type:
            query = query.filter(ResourcePermission.resource_type == resource_type)
        return query.all()

    def grant_pipeline_permissions_from_project(
        self,
        workspace_id: UUID,
        user_id: UUID,
        pipeline_project_id: UUID,
        pipeline_ids: list[UUID],
        granted_by: Optional[UUID] = None,
    ) -> None:
        """Grant editor permission on all pipelines within a project.

        Used during import flows when pipelines are created/updated.
        The user gets 'owner' on the project and 'editor' on each pipeline.
        This ensures the importing user has full access to everything they imported.

        Args:
            workspace_id: Workspace scope.
            user_id: User performing the import.
            pipeline_project_id: The pipeline project being imported.
            pipeline_ids: All pipeline IDs within the project.
            granted_by: User granting (usually same as user_id for imports).
        """
        # Owner on project
        self.grant_owner(
            workspace_id=workspace_id,
            user_id=user_id,
            resource_type="pipeline_project",
            resource_id=pipeline_project_id,
            granted_by=granted_by,
        )
        # Editor on each pipeline
        for pid in pipeline_ids:
            self.grant_editor(
                workspace_id=workspace_id,
                user_id=user_id,
                resource_type="pipeline",
                resource_id=pid,
                granted_by=granted_by,
            )
