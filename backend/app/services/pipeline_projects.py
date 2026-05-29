"""
PipelineProjectService — extends GenericCRUDService with settings merge
and pipeline variable validation.

Overrides the update() method to deep-merge the `settings` JSONB column
rather than replacing it, and validates pipeline variable names/count
stored in `settings.parameters`.

Overrides the list() method to support search, status filtering, and sorting.
"""

import re
import uuid as uuid_mod
from typing import Any, Optional

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.pagination import PaginationParams, PaginationMeta, paginate_query
from app.models.pipeline_projects import PipelineProject
from app.services.base import GenericCRUDService

# Valid variable name pattern: alphanumeric + underscore
VARIABLE_NAME_PATTERN = re.compile(r"^[a-zA-Z0-9_]+$")
MAX_VARIABLES = 100

# Allowed sort fields mapped to model columns
SORT_FIELDS = {
    "name": PipelineProject.name,
    "environment": PipelineProject.environment,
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
    """Pipeline project service with settings merge support."""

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
    ) -> tuple[list[Any], PaginationMeta]:
        """List pipeline projects with search, status filter, and sorting."""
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
