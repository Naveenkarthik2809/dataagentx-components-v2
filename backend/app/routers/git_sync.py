"""
Git Sync router — API endpoints for bidirectional GitHub synchronization.

Endpoints:
- POST /git-sync/config           — Create/update configuration
- GET  /git-sync/status           — Current sync status
- POST /git-sync/export           — Trigger manual export
- POST /git-sync/import           — Trigger import (with ?dry_run=true)
- POST /git-sync/pull             — Manual pull
- POST /git-sync/promote          — Create promotion PR
- GET  /git-sync/branches         — List branches
- GET  /git-sync/branches/{branch}/commits — Commit history
- GET  /git-sync/conflicts        — List unresolved conflicts
- POST /git-sync/conflicts/{id}/resolve — Resolve a conflict
- GET  /git-sync/history          — Sync history

🔒 PROTECTED: All endpoints require workspace admin role.
"""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import error_response, success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.services.git_sync.clients.factory import get_all_provider_fields, get_provider_fields
from app.services.git_sync.service import GitSyncService, GitSyncServiceError

router = APIRouter()


# ─── Provider Definition Endpoints ────────────────────────────────────────────


@router.get("/providers")
async def list_providers(
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """List all available git providers with their connection form fields.

    Returns form field definitions that the frontend uses to dynamically
    render the configuration form for each provider.
    """
    providers = get_all_provider_fields()
    return success_response(data=providers)


@router.get("/providers/{provider}")
async def get_provider_definition(
    provider: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """Get connection form field definitions for a specific provider."""
    fields = get_provider_fields(provider)
    if fields is None:
        return error_response(
            message=f"Unknown provider: '{provider}'", status_code=404
        )
    return success_response(data=fields)


# ─── Request Schemas ──────────────────────────────────────────────────────────


class GitSyncConfigRequest(BaseModel):
    """Request body for configuring git-sync."""

    provider: str = "github"  # "github" or "gitlab"
    repo_owner: str = Field(max_length=39)
    repo_name: str = Field(max_length=100)
    branch: str = Field(max_length=255)
    path_prefix: str = Field(max_length=255, default="")
    sync_mode: str = "bidirectional"
    commit_prefix: str = Field(max_length=50, default="[dataagentx]")
    auto_sync: bool = False
    environment_binding: Optional[str] = None
    api_base_url: Optional[str] = None  # For self-hosted GitLab/GitHub Enterprise


class ExportRequest(BaseModel):
    """Request body for manual export."""

    commit_message: Optional[str] = Field(None, min_length=1, max_length=72)


class PromoteRequest(BaseModel):
    """Request body for promotion."""

    target_branch: str


class ConflictResolveRequest(BaseModel):
    """Request body for conflict resolution."""

    strategy: str  # platform_wins, git_wins, manual, skip
    merged_content: Optional[dict] = None


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.post("/config")
async def save_config(
    body: GitSyncConfigRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create or update git-sync configuration."""
    try:
        service = GitSyncService(db)
        result = await service.save_config(
            workspace_id=ctx.workspace_id,
            user_id=UUID(ctx.user.user_id),
            config_data=body.model_dump(exclude_unset=True),
        )
        return success_response(data=result, message="Git sync configuration saved")
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/status")
async def get_status(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get current sync status."""
    service = GitSyncService(db)
    status = service.get_status(ctx.workspace_id)
    return success_response(data=status)


@router.post("/export")
async def trigger_export(
    body: ExportRequest = ExportRequest(),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Trigger a manual export to GitHub."""
    try:
        service = GitSyncService(db)
        result = await service.trigger_export(
            workspace_id=ctx.workspace_id,
            user_id=UUID(ctx.user.user_id),
            commit_message=body.commit_message,
        )
        return success_response(
            data={
                "commit_sha": result.commit_sha,
                "files_changed": result.files_changed,
                "branch": result.branch,
            },
            message="Export completed successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/import")
async def trigger_import(
    dry_run: bool = Query(False),
    branch: Optional[str] = Query(None),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Trigger an import from GitHub. Use ?dry_run=true for preview."""
    try:
        service = GitSyncService(db)
        result = await service.trigger_import(
            workspace_id=ctx.workspace_id,
            branch=branch,
            dry_run=dry_run,
        )
        return success_response(
            data={
                "created": result.created,
                "updated": result.updated,
                "deleted": result.deleted,
                "skipped_validation": result.skipped_validation,
                "skipped_conflicts": result.skipped_conflicts,
                "dry_run": dry_run,
                "actions": [
                    {
                        "entity_type": a.entity_type,
                        "entity_name": a.entity_name,
                        "action": a.action.value,
                        "file_path": a.file_path,
                    }
                    for a in result.actions
                ] if dry_run else None,
            },
            message="Import completed" if not dry_run else "Dry run complete",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/pull")
async def trigger_pull(
    branch: Optional[str] = Query(None),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Manual pull from Git branch."""
    try:
        service = GitSyncService(db)
        result = await service.trigger_pull(
            workspace_id=ctx.workspace_id,
            branch=branch,
        )
        return success_response(
            data={
                "created": result.created,
                "updated": result.updated,
                "deleted": result.deleted,
                "skipped_conflicts": result.skipped_conflicts,
            },
            message="Pull completed",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/promote")
async def trigger_promote(
    body: PromoteRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a promotion PR to target branch."""
    try:
        service = GitSyncService(db)
        result = await service.trigger_promote(
            workspace_id=ctx.workspace_id,
            target_branch=body.target_branch,
        )
        return success_response(
            data={
                "pr_url": result.pr_url,
                "pr_number": result.pr_number,
                "head_branch": result.head_branch,
                "base_branch": result.base_branch,
                "approval_required": result.approval_required,
            },
            message="Pull request created",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/branches")
async def list_branches(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List repository branches."""
    try:
        service = GitSyncService(db)
        branches = await service.list_branches(ctx.workspace_id)
        return success_response(data=branches)
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/branches/{branch}/commits")
async def get_commit_history(
    branch: str,
    page: int = Query(1, ge=1),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get commit history for a branch."""
    try:
        service = GitSyncService(db)
        commits = await service.get_commit_history(ctx.workspace_id, branch, page=page)
        return success_response(data=commits)
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/conflicts")
async def list_conflicts(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List unresolved conflicts."""
    service = GitSyncService(db)
    conflicts = service.list_conflicts(ctx.workspace_id)
    return success_response(data=conflicts)


@router.post("/conflicts/{conflict_id}/resolve")
async def resolve_conflict(
    conflict_id: str,
    body: ConflictResolveRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Resolve a conflict with the given strategy."""
    try:
        service = GitSyncService(db)
        result = service.resolve_conflict(
            conflict_id=UUID(conflict_id),
            strategy=body.strategy,
            user_id=UUID(ctx.user.user_id),
            merged_content=body.merged_content,
        )
        return success_response(data=result, message="Conflict resolved")
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/history")
async def get_history(
    action_type: Optional[str] = Query(None),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get sync operation history."""
    from app.services.git_sync.utils.audit import GitSyncAuditLogger

    audit = GitSyncAuditLogger(db)
    entries = audit.get_history(ctx.workspace_id, action_type=action_type)
    return success_response(
        data=[
            {
                "id": str(e.id),
                "action_type": e.action_type,
                "branch": e.branch,
                "commit_sha": e.commit_sha,
                "result": e.result,
                "error_message": e.error_message,
                "started_at": e.started_at.isoformat() if e.started_at else None,
                "completed_at": e.completed_at.isoformat() if e.completed_at else None,
            }
            for e in entries
        ]
    )
