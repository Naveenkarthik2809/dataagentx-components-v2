"""
GitHub proxy operations router — proxies GitHub API calls using workspace credentials.

Provides:
- Repository listing
- Branch listing
- File tree browsing
- File content retrieval
- Commit creation
- Push to remote

All endpoints resolve the workspace's active GitHub service config
(WorkspaceServiceConfig where service_type='github' and status='active')
and proxy requests to the GitHub API using those credentials.

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
🔑 SECURITY: GitHub credentials are resolved from workspace service config (never exposed)
"""

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.workspace_service_configs import WorkspaceServiceConfig

router = APIRouter()


# ─── Request/Response Schemas ─────────────────────────────────────────────────


class CommitFileChange(BaseModel):
    """A single file change within a commit."""
    path: str
    content: str
    action: str = "create"  # 'create' | 'update' | 'delete'


class CreateCommitRequest(BaseModel):
    """Request body for creating a commit."""
    message: str
    branch: str
    files: list[CommitFileChange]


class PushRequest(BaseModel):
    """Request body for pushing to remote."""
    branch: str


# ─── Helper: Resolve GitHub Config ────────────────────────────────────────────


def resolve_github_config(
    db: Session, workspace_id: UUID
) -> WorkspaceServiceConfig:
    """Resolve the active GitHub service config for the workspace.

    Queries WorkspaceServiceConfig where service_type='github' and status='active'.
    Raises 422 if no active GitHub config is found.
    """
    config = (
        db.query(WorkspaceServiceConfig)
        .filter(
            WorkspaceServiceConfig.workspace_id == workspace_id,
            WorkspaceServiceConfig.service_type == "github",
            WorkspaceServiceConfig.status == "active",
            WorkspaceServiceConfig.deleted_at.is_(None),
        )
        .first()
    )
    if not config:
        raise HTTPException(
            status_code=422,
            detail="No GitHub account configured for this workspace. "
            "Configure in Settings → Integrations.",
        )
    return config


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.get("/repos")
async def list_repositories(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List repositories accessible by the workspace's GitHub integration.

    Placeholder implementation — actual GitHub API integration will be added later.
    """
    config = resolve_github_config(db, ctx.workspace_id)
    return {
        "repositories": [],
        "total_count": 0,
        "message": "Placeholder: GitHub repository listing not yet implemented.",
        "service_config_id": str(config.id),
    }


@router.get("/repos/{owner}/{repo}/branches")
async def list_branches(
    owner: str,
    repo: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List branches for a repository.

    Placeholder implementation — actual GitHub API integration will be added later.
    """
    config = resolve_github_config(db, ctx.workspace_id)
    return {
        "owner": owner,
        "repo": repo,
        "branches": [],
        "default_branch": "main",
        "message": "Placeholder: GitHub branch listing not yet implemented.",
        "service_config_id": str(config.id),
    }


@router.get("/repos/{owner}/{repo}/tree/{branch}")
async def get_file_tree(
    owner: str,
    repo: str,
    branch: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Get the file tree for a branch.

    Placeholder implementation — actual GitHub API integration will be added later.
    """
    config = resolve_github_config(db, ctx.workspace_id)
    return {
        "owner": owner,
        "repo": repo,
        "branch": branch,
        "tree": [],
        "truncated": False,
        "message": "Placeholder: GitHub file tree not yet implemented.",
        "service_config_id": str(config.id),
    }


@router.get("/repos/{owner}/{repo}/contents/{path:path}")
async def get_file_content(
    owner: str,
    repo: str,
    path: str,
    branch: str = "main",
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Get file content from a repository.

    Placeholder implementation — actual GitHub API integration will be added later.
    """
    config = resolve_github_config(db, ctx.workspace_id)
    return {
        "owner": owner,
        "repo": repo,
        "path": path,
        "branch": branch,
        "content": None,
        "encoding": "base64",
        "size": 0,
        "message": "Placeholder: GitHub file content retrieval not yet implemented.",
        "service_config_id": str(config.id),
    }


@router.post("/repos/{owner}/{repo}/commits")
async def create_commit(
    owner: str,
    repo: str,
    body: CreateCommitRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Create a commit with file changes.

    Placeholder implementation — actual GitHub API integration will be added later.
    """
    config = resolve_github_config(db, ctx.workspace_id)
    return {
        "owner": owner,
        "repo": repo,
        "branch": body.branch,
        "commit_sha": None,
        "commit_message": body.message,
        "files_changed": len(body.files),
        "status": "not_implemented",
        "message": "Placeholder: GitHub commit creation not yet implemented.",
        "service_config_id": str(config.id),
    }


@router.post("/repos/{owner}/{repo}/push")
async def push_to_remote(
    owner: str,
    repo: str,
    body: PushRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Push commits to remote.

    Placeholder implementation — actual GitHub API integration will be added later.
    """
    config = resolve_github_config(db, ctx.workspace_id)
    return {
        "owner": owner,
        "repo": repo,
        "branch": body.branch,
        "status": "not_implemented",
        "message": "Placeholder: GitHub push not yet implemented.",
        "service_config_id": str(config.id),
    }
