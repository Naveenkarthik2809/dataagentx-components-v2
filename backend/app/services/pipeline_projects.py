"""
PipelineProjectService — extends GenericCRUDService with settings merge
and pipeline variable validation.

Overrides the update() method to deep-merge the `settings` JSONB column
rather than replacing it, and validates pipeline variable names/count
stored in `settings.parameters`.
"""

import re
from typing import Any

from fastapi import HTTPException

from app.models.pipeline_projects import PipelineProject
from app.services.base import GenericCRUDService

# Valid variable name pattern: alphanumeric + underscore
VARIABLE_NAME_PATTERN = re.compile(r"^[a-zA-Z0-9_]+$")
MAX_VARIABLES = 100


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
