"""
PipelineProjectService — extends GenericCRUDService with settings merge
and pipeline variable validation.

Overrides the update() method to deep-merge the `settings` JSONB column
rather than replacing it, and validates pipeline variable names/count
stored in `settings.parameters`.

Overrides the list() method to support search, status filtering, sorting,
and resource-level permission filtering (only returns projects the user
has access to).
"""

import re
import uuid as uuid_mod
from typing import Any, Optional

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.pagination import PaginationParams, PaginationMeta, paginate_query
from app.models.pipeline_projects import PipelineProject
from app.models.resource_permissions import ResourcePermission
from app.models.workspaces import Workspace
from app.services.base import GenericCRUDService

# Valid variable name pattern: alphanumeric + underscore
VARIABLE_NAME_PATTERN = re.compile(r"^[a-zA-Z0-9_]+$")
MAX_VARIABLES = 100

# Allowed sort fields mapped to model columns
SORT_FIELDS = {
    "name": PipelineProject.name,
    "created_at": PipelineProject.created_at,
    "updated_at": PipelineProject.updated_at,
}


def validate_parameters(parameters: dict[str, Any]) -> None:
    """Validate pipeline variable names and count.

    Raises HTTPException(422) if:
    - Any variable name contains characters outside [a-zA-Z0-9_]
    - The number of variables exceeds MAX_VARIABLES (100)
    """
    if len(parameters) > MAX_VARIABLES:
        raise HTTPException(
            status_code=422,
            detail=f"Maximum {MAX_VARIABLES} variables allowed per project. Got {len(parameters)}.",
        )
    for name in parameters:
        if not VARIABLE_NAME_PATTERN.match(name):
            raise HTTPException(
                status_code=422,
                detail=f"Invalid variable name '{name}'. Only [a-zA-Z0-9_] characters are allowed.",
            )


class PipelineProjectService(GenericCRUDService):
    """Pipeline project service with settings merge and permission filtering."""

    def __init__(self):
        super().__init__(PipelineProject)

    def list(
        self,
        db: Session,
        workspace_id: uuid_mod.UUID,
        pagination: PaginationParams,
        include_deleted: bool = False,
        search: Optional[str] = None,
        status: Optional[str] = None,
        sort: Optional[str] = None,
        order: Optional[str] = "asc",
        user_id: Optional[uuid_mod.UUID] = None,
    ) -> tuple[list[Any], PaginationMeta]:
        """List pipeline projects filtered by user permission.

        When user_id is provided:
        - If the user is the workspace owner (workspace.owner_id == user_id),
          returns ALL projects in the workspace regardless of permission records.
        - If the user is not the owner, returns ONLY projects the user has an
          active resource_permission record for within the workspace.

        If user_id is None, falls back to workspace-scoped listing (backward-compat).
        """
        if user_id:
            # Check if user is the workspace owner
            workspace = db.query(Workspace).filter(Workspace.id == workspace_id).first()
            if workspace and workspace.owner_id == user_id:
                # Owner: see ALL projects in workspace
                query = db.query(self.model).filter(
                    self.model.workspace_id == workspace_id,
                )
            else:
                # Non-owner member: only see projects with resource_permission
                permitted_project_ids = (
                    db.query(ResourcePermission.resource_id)
                    .filter(
                        ResourcePermission.user_id == user_id,
                        ResourcePermission.workspace_id == workspace_id,
                        ResourcePermission.resource_type == "pipeline_project",
                        ResourcePermission.deleted_at.is_(None),
                    )
                    .subquery()
                )
                query = db.query(self.model).filter(
                    self.model.id.in_(permitted_project_ids),
                )
        else:
            # Fallback: workspace-scoped listing
            query = db.query(self.model).filter(
                self.model.workspace_id == workspace_id,
            )

        if not include_deleted:
            query = query.filter(self.model.deleted_at.is_(None))

        # Search by name or description (case-insensitive)
        if search:
            search_term = f"%{search}%"
            query = query.filter(
                or_(
                    self.model.name.ilike(search_term),
                    self.model.description.ilike(search_term),
                )
            )

        # Filter by status
        if status:
            query = query.filter(self.model.status == status)

        # Apply sorting
        sort_column = SORT_FIELDS.get(sort, self.model.created_at)
        if order == "desc":
            query = query.order_by(sort_column.desc())
        else:
            query = query.order_by(sort_column.asc())

        # Don't pass id_column so paginate_query won't override our sort order
        return paginate_query(query, pagination, id_column=None)

    def get_with_permission(
        self,
        db: Session,
        id: uuid_mod.UUID,
        workspace_id: uuid_mod.UUID,
        user_id: uuid_mod.UUID,
    ) -> Any:
        """Get a single pipeline project, only if the user has permission.

        Access is granted if:
        1. The user is the workspace owner (sees everything), OR
        2. The user has a resource_permission record for this project.

        Returns 404 if not found or no access (prevents information leakage).
        """
        # Workspace owner bypass — same logic as list()
        workspace = db.query(Workspace).filter(Workspace.id == workspace_id).first()
        is_owner = workspace and workspace.owner_id == user_id

        if not is_owner:
            # Non-owner: check permission record
            has_access = (
                db.query(ResourcePermission)
                .filter(
                    ResourcePermission.user_id == user_id,
                    ResourcePermission.resource_type == "pipeline_project",
                    ResourcePermission.resource_id == id,
                    ResourcePermission.deleted_at.is_(None),
                )
                .first()
            )
            if not has_access:
                raise HTTPException(status_code=404, detail="Resource not found")

        # Fetch the record scoped to workspace
        record = (
            db.query(self.model)
            .filter(
                self.model.id == id,
                self.model.workspace_id == workspace_id,
                self.model.deleted_at.is_(None),
            )
            .first()
        )
        if not record:
            raise HTTPException(status_code=404, detail="Resource not found")

        return record

    def update(self, db, id, workspace_id, user_id, data: dict) -> Any:
        """Override update to deep-merge settings and validate parameters."""
        if "settings" in data:
            record = self.get(db, id, workspace_id)
            existing_settings = record.settings or {}
            incoming_settings = data["settings"]

            # Deep merge: existing settings + incoming settings
            merged = {**existing_settings, **incoming_settings}

            # Validate parameters if present in the incoming update
            if "parameters" in incoming_settings:
                validate_parameters(incoming_settings["parameters"])
                # Merge parameters specifically (don't replace entire parameters dict)
                existing_params = existing_settings.get("parameters", {})
                merged["parameters"] = {**existing_params, **incoming_settings["parameters"]}

            data["settings"] = merged

        return super().update(db, id, workspace_id, user_id, data)
