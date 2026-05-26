"""
GitHub proxy operations router — proxies GitHub API calls using workspace credentials.

All endpoints resolve the workspace's active GitHub service config
(WorkspaceServiceConfig where service_type='github' and status='active')
and delegate to the GitHubConnector via execute_operation().

🔒 PROTECTED: All endpoints require Keycloak JWT authentication
🔑 SECURITY: GitHub credentials are resolved from workspace service config (never exposed)
"""

from uuid import UUID
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.models.workspace_service_configs import WorkspaceServiceConfig
from app.services.connectors import build_connector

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
    sha: str
    force: bool = False


class CreateBranchRequest(BaseModel):
    """Request body for creating a branch."""
    branch: str
    sha: str


class CreateOrUpdateFileRequest(BaseModel):
    """Request body for creating or updating a file."""
    path: str
    content: str
    message: str
    branch: str = "main"
    sha: str | None = None  # Required for updates


class DeleteFileRequest(BaseModel):
    """Request body for deleting a file."""
    path: str
    sha: str
    message: str
    branch: str = "main"


class CreatePullRequestRequest(BaseModel):
    """Request body for creating a pull request."""
    title: str
    head: str
    base: str
    body: str = ""
    draft: bool = False


class MergePullRequestRequest(BaseModel):
    """Request body for merging a pull request."""
    merge_method: str = "merge"  # merge | squash | rebase
    commit_title: str | None = None
    commit_message: str | None = None


class CreateWebhookRequest(BaseModel):
    """Request body for creating a webhook."""
    url: str
    events: list[str] = ["push", "pull_request"]
    secret: str | None = None
    active: bool = True


class CreateReleaseRequest(BaseModel):
    """Request body for creating a release."""
    tag_name: str
    name: str | None = None
    body: str = ""
    draft: bool = False
    prerelease: bool = False
    target: str = "main"


# ─── Helper: Resolve GitHub Config & Execute ──────────────────────────────────


def _resolve_github_config(db: Session, workspace_id: UUID) -> WorkspaceServiceConfig:
    """Resolve the active GitHub service config for the workspace."""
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


def _execute(db: Session, workspace_id: UUID, operation: str, params: dict) -> dict[str, Any]:
    """Resolve GitHub config and execute an operation via the connector."""
    config_record = _resolve_github_config(db, workspace_id)
    connector = build_connector("github")
    merged_config = {**(config_record.config or {}), **(config_record.credentials or {})}
    return connector.execute_operation(operation, merged_config, params)


# ─── Repository Endpoints ─────────────────────────────────────────────────────


@router.get("/repos")
async def list_repositories(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
    per_page: int = 30,
    page: int = 1,
    sort: str = "updated",
):
    """List repositories accessible by the workspace's GitHub integration."""
    result = _execute(db, ctx.workspace_id, "list_repos", {
        "per_page": per_page, "page": page, "sort": sort,
    })
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}")
async def get_repository(
    owner: str,
    repo: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get repository details."""
    result = _execute(db, ctx.workspace_id, "get_repo", {"owner": owner, "repo": repo})
    return success_response(data=result)


# ─── Branch Endpoints ─────────────────────────────────────────────────────────


@router.get("/repos/{owner}/{repo}/branches")
async def list_branches(
    owner: str,
    repo: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List branches for a repository."""
    result = _execute(db, ctx.workspace_id, "list_branches", {"owner": owner, "repo": repo})
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/branches/{branch}")
async def get_branch(
    owner: str,
    repo: str,
    branch: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get branch details."""
    result = _execute(db, ctx.workspace_id, "get_branch", {"owner": owner, "repo": repo, "branch": branch})
    return success_response(data=result)


@router.post("/repos/{owner}/{repo}/branches")
async def create_branch(
    owner: str,
    repo: str,
    body: CreateBranchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new branch from a SHA."""
    result = _execute(db, ctx.workspace_id, "create_branch", {
        "owner": owner, "repo": repo, "branch": body.branch, "sha": body.sha,
    })
    return success_response(data=result)


@router.delete("/repos/{owner}/{repo}/branches/{branch}")
async def delete_branch(
    owner: str,
    repo: str,
    branch: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Delete a branch."""
    result = _execute(db, ctx.workspace_id, "delete_branch", {"owner": owner, "repo": repo, "branch": branch})
    return success_response(data=result)


# ─── File / Tree Endpoints ────────────────────────────────────────────────────


@router.get("/repos/{owner}/{repo}/tree/{branch}")
async def get_file_tree(
    owner: str,
    repo: str,
    branch: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get the file tree for a branch."""
    result = _execute(db, ctx.workspace_id, "get_file_tree", {
        "owner": owner, "repo": repo, "branch": branch,
    })
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/contents/{path:path}")
async def get_file_content(
    owner: str,
    repo: str,
    path: str,
    branch: str = "main",
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get file content from a repository."""
    result = _execute(db, ctx.workspace_id, "get_file_content", {
        "owner": owner, "repo": repo, "path": path, "branch": branch,
    })
    return success_response(data=result)


@router.put("/repos/{owner}/{repo}/contents")
async def create_or_update_file(
    owner: str,
    repo: str,
    body: CreateOrUpdateFileRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create or update a file in a repository."""
    params = {
        "owner": owner, "repo": repo, "path": body.path,
        "content": body.content, "message": body.message,
        "branch": body.branch,
    }
    if body.sha:
        params["sha"] = body.sha
    result = _execute(db, ctx.workspace_id, "create_or_update_file", params)
    return success_response(data=result)


@router.delete("/repos/{owner}/{repo}/contents")
async def delete_file(
    owner: str,
    repo: str,
    body: DeleteFileRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Delete a file from a repository."""
    result = _execute(db, ctx.workspace_id, "delete_file", {
        "owner": owner, "repo": repo, "path": body.path,
        "sha": body.sha, "message": body.message, "branch": body.branch,
    })
    return success_response(data=result)


# ─── Commit Endpoints ─────────────────────────────────────────────────────────


@router.get("/repos/{owner}/{repo}/commits")
async def list_commits(
    owner: str,
    repo: str,
    branch: str = "main",
    per_page: int = 30,
    page: int = 1,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List commits for a branch."""
    result = _execute(db, ctx.workspace_id, "list_commits", {
        "owner": owner, "repo": repo, "branch": branch,
        "per_page": per_page, "page": page,
    })
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/commits/{sha}")
async def get_commit(
    owner: str,
    repo: str,
    sha: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a single commit by SHA."""
    result = _execute(db, ctx.workspace_id, "get_commit", {"owner": owner, "repo": repo, "sha": sha})
    return success_response(data=result)


@router.post("/repos/{owner}/{repo}/commits")
async def create_commit(
    owner: str,
    repo: str,
    body: CreateCommitRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a multi-file commit via Git Data API."""
    files = [f.model_dump() for f in body.files]
    result = _execute(db, ctx.workspace_id, "create_commit", {
        "owner": owner, "repo": repo, "branch": body.branch,
        "message": body.message, "files": files,
    })
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/compare/{base}...{head}")
async def compare_commits(
    owner: str,
    repo: str,
    base: str,
    head: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Compare two commits/branches."""
    result = _execute(db, ctx.workspace_id, "compare_commits", {
        "owner": owner, "repo": repo, "base": base, "head": head,
    })
    return success_response(data=result)


# ─── Push Endpoint ────────────────────────────────────────────────────────────


@router.post("/repos/{owner}/{repo}/push")
async def push_to_remote(
    owner: str,
    repo: str,
    body: PushRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Push (update ref) to remote."""
    result = _execute(db, ctx.workspace_id, "push", {
        "owner": owner, "repo": repo, "branch": body.branch,
        "sha": body.sha, "force": body.force,
    })
    return success_response(data=result)


# ─── Pull Request Endpoints ───────────────────────────────────────────────────


@router.get("/repos/{owner}/{repo}/pulls")
async def list_pull_requests(
    owner: str,
    repo: str,
    state: str = "open",
    per_page: int = 30,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List pull requests for a repository."""
    result = _execute(db, ctx.workspace_id, "list_pull_requests", {
        "owner": owner, "repo": repo, "state": state, "per_page": per_page,
    })
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/pulls/{pull_number}")
async def get_pull_request(
    owner: str,
    repo: str,
    pull_number: int,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get a single pull request."""
    result = _execute(db, ctx.workspace_id, "get_pull_request", {
        "owner": owner, "repo": repo, "pull_number": pull_number,
    })
    return success_response(data=result)


@router.post("/repos/{owner}/{repo}/pulls")
async def create_pull_request(
    owner: str,
    repo: str,
    body: CreatePullRequestRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a pull request."""
    result = _execute(db, ctx.workspace_id, "create_pull_request", {
        "owner": owner, "repo": repo,
        "title": body.title, "head": body.head, "base": body.base,
        "body": body.body, "draft": body.draft,
    })
    return success_response(data=result)


@router.put("/repos/{owner}/{repo}/pulls/{pull_number}/merge")
async def merge_pull_request(
    owner: str,
    repo: str,
    pull_number: int,
    body: MergePullRequestRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Merge a pull request."""
    params: dict[str, Any] = {
        "owner": owner, "repo": repo, "pull_number": pull_number,
        "merge_method": body.merge_method,
    }
    if body.commit_title:
        params["commit_title"] = body.commit_title
    if body.commit_message:
        params["commit_message"] = body.commit_message
    result = _execute(db, ctx.workspace_id, "merge_pull_request", params)
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/pulls/{pull_number}/files")
async def list_pr_files(
    owner: str,
    repo: str,
    pull_number: int,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List files changed in a pull request."""
    result = _execute(db, ctx.workspace_id, "list_pr_files", {
        "owner": owner, "repo": repo, "pull_number": pull_number,
    })
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/pulls/{pull_number}/reviews")
async def list_pr_reviews(
    owner: str,
    repo: str,
    pull_number: int,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List reviews on a pull request."""
    result = _execute(db, ctx.workspace_id, "list_pr_reviews", {
        "owner": owner, "repo": repo, "pull_number": pull_number,
    })
    return success_response(data=result)


# ─── Tag / Release Endpoints ──────────────────────────────────────────────────


@router.get("/repos/{owner}/{repo}/tags")
async def list_tags(
    owner: str,
    repo: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List tags for a repository."""
    result = _execute(db, ctx.workspace_id, "list_tags", {"owner": owner, "repo": repo})
    return success_response(data=result)


@router.get("/repos/{owner}/{repo}/releases")
async def list_releases(
    owner: str,
    repo: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List releases for a repository."""
    result = _execute(db, ctx.workspace_id, "list_releases", {"owner": owner, "repo": repo})
    return success_response(data=result)


@router.post("/repos/{owner}/{repo}/releases")
async def create_release(
    owner: str,
    repo: str,
    body: CreateReleaseRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a release."""
    result = _execute(db, ctx.workspace_id, "create_release", {
        "owner": owner, "repo": repo,
        "tag_name": body.tag_name, "name": body.name or body.tag_name,
        "body": body.body, "draft": body.draft,
        "prerelease": body.prerelease, "target": body.target,
    })
    return success_response(data=result)


# ─── Webhook Endpoints ────────────────────────────────────────────────────────


@router.get("/repos/{owner}/{repo}/hooks")
async def list_webhooks(
    owner: str,
    repo: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List webhooks for a repository."""
    result = _execute(db, ctx.workspace_id, "list_webhooks", {"owner": owner, "repo": repo})
    return success_response(data=result)


@router.post("/repos/{owner}/{repo}/hooks")
async def create_webhook(
    owner: str,
    repo: str,
    body: CreateWebhookRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a webhook for a repository."""
    params: dict[str, Any] = {
        "owner": owner, "repo": repo,
        "url": body.url, "events": body.events, "active": body.active,
    }
    if body.secret:
        params["secret"] = body.secret
    result = _execute(db, ctx.workspace_id, "create_webhook", params)
    return success_response(data=result)


@router.delete("/repos/{owner}/{repo}/hooks/{hook_id}")
async def delete_webhook(
    owner: str,
    repo: str,
    hook_id: int,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Delete a webhook."""
    result = _execute(db, ctx.workspace_id, "delete_webhook", {
        "owner": owner, "repo": repo, "hook_id": hook_id,
    })
    return success_response(data=result)


@router.post("/repos/{owner}/{repo}/hooks/{hook_id}/pings")
async def ping_webhook(
    owner: str,
    repo: str,
    hook_id: int,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Ping a webhook to test it."""
    result = _execute(db, ctx.workspace_id, "ping_webhook", {
        "owner": owner, "repo": repo, "hook_id": hook_id,
    })
    return success_response(data=result)


# ─── User / Org Endpoints ─────────────────────────────────────────────────────


@router.get("/user")
async def get_authenticated_user(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get the authenticated GitHub user."""
    result = _execute(db, ctx.workspace_id, "get_authenticated_user", {})
    return success_response(data=result)


@router.get("/user/orgs")
async def list_orgs(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List organizations for the authenticated user."""
    result = _execute(db, ctx.workspace_id, "list_orgs", {})
    return success_response(data=result)


@router.get("/orgs/{org}/repos")
async def list_org_repos(
    org: str,
    per_page: int = 30,
    sort: str = "updated",
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List repositories for an organization."""
    result = _execute(db, ctx.workspace_id, "list_org_repos", {
        "org": org, "per_page": per_page, "sort": sort,
    })
    return success_response(data=result)


# ─── Search Endpoints ─────────────────────────────────────────────────────────


@router.get("/search/repositories")
async def search_repos(
    q: str,
    per_page: int = 30,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Search repositories."""
    result = _execute(db, ctx.workspace_id, "search_repos", {"query": q, "per_page": per_page})
    return success_response(data=result)


@router.get("/search/code")
async def search_code(
    q: str,
    per_page: int = 30,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Search code across repositories."""
    result = _execute(db, ctx.workspace_id, "search_code", {"query": q, "per_page": per_page})
    return success_response(data=result)
