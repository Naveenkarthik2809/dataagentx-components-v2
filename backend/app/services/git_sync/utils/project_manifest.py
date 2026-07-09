"""
Project Manifest — generates and parses .dataagentx/project.yaml.

The project manifest tracks which pipelines belong to a pipeline project
and their paths in the Git repository. It's the source of truth for
understanding the repo structure during pull/import operations.
"""

from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

import yaml


PROJECT_MANIFEST_PATH = ".dataagentx/project.yaml"
SCHEMA_VERSION = "1.0.0"


def generate_project_manifest(
    project_id: UUID,
    project_name: str,
    workspace_id: UUID,
    pipelines: list[dict],
    created_at: Optional[str] = None,
) -> str:
    """Generate the .dataagentx/project.yaml content.

    Args:
        project_id: UUID of the PipelineProject.
        project_name: Human-readable project name.
        workspace_id: UUID of the workspace.
        pipelines: List of pipeline dicts with keys: id, slug, name, path.
        created_at: ISO timestamp. Should be passed from existing manifest to avoid churn.

    Returns:
        YAML string content for project.yaml.
    """
    # Sort pipelines by slug for deterministic output (no SHA churn on reorder)
    sorted_pipelines = sorted(pipelines, key=lambda p: p.get("slug", ""))

    manifest = {
        "schema_version": SCHEMA_VERSION,
        "project_id": str(project_id),
        "project_name": project_name,
        "workspace_id": str(workspace_id),
        "created_at": created_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "pipelines": [
            {
                "id": str(p["id"]),
                "slug": p["slug"],
                "name": p["name"],
                "path": p["path"],
            }
            for p in sorted_pipelines
        ],
    }
    return yaml.dump(manifest, default_flow_style=False, sort_keys=False)


def parse_project_manifest(content: str) -> Optional[dict]:
    """Parse a project.yaml content string into a dict.

    Returns:
        Parsed manifest dict or None if parsing fails.
        Keys: schema_version, project_id, project_name, workspace_id, created_at, pipelines.
    """
    try:
        data = yaml.safe_load(content)
        if not isinstance(data, dict):
            return None
        return data
    except yaml.YAMLError:
        return None
