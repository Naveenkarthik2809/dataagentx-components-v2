"""
Pipeline Git router — API endpoints for pipeline-scoped Git operations.

Endpoints:
- POST /pipeline-git/repos                          — Create new repo + pipeline
- POST /pipeline-git/import-repo                    — Import from existing repo
- POST /pipeline-git/import-zip                     — Import from zip (multipart)
- POST /pipeline-git/{pipeline_id}/push             — Commit + push
- POST /pipeline-git/{pipeline_id}/pull             — Pull remote changes
- GET  /pipeline-git/{pipeline_id}/branches         — List branches
- POST /pipeline-git/{pipeline_id}/branches         — Create branch
- POST /pipeline-git/{pipeline_id}/branches/switch  — Switch branch
- GET  /pipeline-git/{pipeline_id}/diff             — Diff between refs
- POST /pipeline-git/{pipeline_id}/conflicts/resolve — Resolve conflicts
- GET  /pipeline-git/{pipeline_id}/repos/check-name — Check if repo name exists

🔒 PROTECTED: All endpoints require workspace admin role.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.response import error_response, success_response
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.routers.schemas.git_sync import (
    CreateBranchRequest,
    CreateRepoRequest,
    ImportRepoRequest,
    PullRequest,
    PushRequest,
    ResolveConflictsRequest,
    SaveBranchDraftRequest,
    SwitchBranchRequest,
)
from app.services.git_sync.models import ConflictResolution
from app.services.git_sync.git_services import (
    GitSyncServiceError,
    CommitService,
    BranchService,
    ConflictService,
    ImportExportService,
)
from app.services.git_sync.clients.factory import get_all_provider_fields, get_provider_fields

router = APIRouter()


# ─── Provider Definition Endpoints ────────────────────────────────────────────


@router.get("/providers")
async def list_providers(
    ctx: WorkspaceContext = Depends(get_workspace_context),
):
    """List all available git providers with their connection form fields."""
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
        return error_response(message=f"Unknown provider: '{provider}'", status_code=404)
    return success_response(data=fields)


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.get("/{pipeline_id}/config")
async def get_pipeline_git_config(
    pipeline_id: UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get git configuration for a pipeline (repo URL, provider, current branch)."""
    try:
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        # Load pipeline
        pipeline = (
            db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline or not pipeline.pipeline_project_id:
            return success_response(data=None)

        # Load project
        project = (
            db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )
        if not project or not project.repository_url or not project.git_provider:
            return success_response(data=None)

        # Parse owner/name from repository_url
        repo_owner = ""
        repo_name = ""
        if project.repository_url:
            parts = project.repository_url.rstrip("/").split("/")
            if len(parts) >= 2:
                repo_name = parts[-1]
                repo_owner = parts[-2]

        return success_response(data={
            "pipelineId": str(pipeline_id),
            "provider": project.git_provider,
            "repoOwner": repo_owner,
            "repoName": repo_name,
            "currentBranch": "main",
            "defaultBranch": "main",
        })
    except Exception as e:
        return error_response(message=str(e), status_code=400)


@router.get("/providers/{provider}/repos")
async def list_provider_repos(
    provider: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List repositories for the specified git provider.

    Uses the generic git client's list_repositories method —
    provider-specific logic lives in the client implementations.
    """
    from app.models.workspace_service_configs import WorkspaceServiceConfig
    from app.services.git_sync.clients.factory import build_git_client

    try:
        # Resolve workspace credentials for the provider
        config_record = (
            db.query(WorkspaceServiceConfig)
            .filter(
                WorkspaceServiceConfig.workspace_id == ctx.workspace_id,
                WorkspaceServiceConfig.service_type == provider,
                WorkspaceServiceConfig.status == "active",
                WorkspaceServiceConfig.deleted_at.is_(None),
            )
            .first()
        )
        if not config_record:
            return error_response(
                message=f"No active {provider} configuration found for this workspace. "
                "Configure in Settings → Integrations.",
                status_code=422,
            )

        # Resolve token and build client generically
        credentials = config_record.credentials or {}
        token = credentials.get("access_token") or credentials.get("token", "")
        if not token:
            return error_response(
                message=f"No {provider} token configured. Update in Settings → Integrations.",
                status_code=422,
            )

        config_data = config_record.config or {}
        base_url = config_data.get("api_base_url")

        # Build generic client — provider-specific URL resolution is inside each client
        client = build_git_client(
            provider=provider,
            token=token,
            repo_owner=config_data.get("repo_owner") or config_data.get("org") or credentials.get("org") or "",
            repo_name="",
            base_url=base_url,
        )

        # list_repositories is an abstract method implemented by each provider client
        repos_raw = await client.list_repositories()

        # Normalize to common format
        repos = [
            {
                "name": r.get("name", ""),
                "full_name": r.get("full_name", ""),
                "default_branch": r.get("default_branch", "main"),
                "private": r.get("private", False),
                "description": r.get("description") or "",
                "owner": r.get("full_name", "").split("/")[0] if "/" in r.get("full_name", "") else "",
            }
            for r in repos_raw
        ]
        return success_response(data={"repositories": repos})

    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)
    except Exception as e:
        error_msg = str(e)
        status_code = getattr(e, "status_code", 0)
        if status_code in (401, 403) or "401" in error_msg or "403" in error_msg:
            error_msg = (
                f"Authentication failed — your {provider} token is invalid or expired. "
                f"Please update it in Settings → Integrations."
            )
        return error_response(message=error_msg, status_code=500)


@router.post("/repos")
async def create_pipeline_repo(
    body: CreateRepoRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new Git repository and pipeline entity."""
    try:
        # Membership validation for non-owner users
        from app.models.workspaces import Workspace
        from app.services.workspace_members import WorkspaceMembersService

        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == ctx.workspace_id, Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            return error_response(message="Workspace not found", status_code=404)

        user_id = UUID(ctx.user.user_id)
        if workspace.owner_id != user_id:
            members_service = WorkspaceMembersService(db)
            if not members_service.is_member(ctx.workspace_id, user_id):
                return error_response(
                    message="You don't have access, ask the owner to give access",
                    status_code=403,
                )

        service = ImportExportService(db)
        result = await service.create_pipeline_repo(
            workspace_id=ctx.workspace_id,
            user_id=UUID(ctx.user.user_id),
            name=body.name,
            provider=body.provider,
            template_id=body.template_id,
            runtime_id=body.runtime_id,
            project_id=body.project_id,
        )
        return success_response(
            data={
                "pipelineId": str(result.pipeline_id),
                "repoUrl": result.repo_url,
                "defaultBranch": result.default_branch,
                "initialCommitSha": result.initial_commit_sha,
            },
            message="Pipeline repository created successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/import-repo")
async def import_pipeline_from_repo(
    body: ImportRepoRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Import a pipeline from an existing Git repository."""
    try:
        # Membership validation for non-owner users
        from app.models.workspaces import Workspace
        from app.services.workspace_members import WorkspaceMembersService

        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == ctx.workspace_id, Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            return error_response(
                message="Workspace not found",
                status_code=404,
            )

        user_id = UUID(ctx.user.user_id)
        if workspace.owner_id != user_id:
            members_service = WorkspaceMembersService(db)
            if not members_service.is_member(ctx.workspace_id, user_id):
                return error_response(
                    message="You don't have access, ask the owner to give access",
                    status_code=403,
                )

        # Cross-workspace repo check: if this repo is already imported in another
        # workspace, the user must be a member of that workspace to re-import it.
        from app.models.pipeline_projects import PipelineProject

        if body.provider == "github":
            expected_url = f"https://github.com/{body.repo_owner}/{body.repo_name}"
        elif body.provider == "gitlab":
            expected_url = f"https://gitlab.com/{body.repo_owner}/{body.repo_name}"
        else:
            expected_url = f"https://{body.provider}.com/{body.repo_owner}/{body.repo_name}"

        normalized_expected = expected_url.rstrip("/").removesuffix(".git")

        # Find if this repo exists in any OTHER workspace
        all_projects_with_url = (
            db.query(PipelineProject)
            .filter(
                PipelineProject.repository_url.isnot(None),
                PipelineProject.workspace_id != ctx.workspace_id,
                PipelineProject.deleted_at.is_(None),
            )
            .all()
        )
        for existing_project in all_projects_with_url:
            if existing_project.repository_url:
                existing_normalized = existing_project.repository_url.rstrip("/").removesuffix(".git")
                if existing_normalized == normalized_expected:
                    # Repo exists in another workspace — check if user is a member there
                    other_workspace_id = existing_project.workspace_id
                    members_svc = WorkspaceMembersService(db)
                    other_ws = (
                        db.query(Workspace)
                        .filter(Workspace.id == other_workspace_id, Workspace.deleted_at.is_(None))
                        .first()
                    )
                    is_other_owner = other_ws and other_ws.owner_id == user_id
                    is_other_member = members_svc.is_member(other_workspace_id, user_id)
                    if not is_other_owner and not is_other_member:
                        return error_response(
                            message="You don't have access, ask the owner to give access",
                            status_code=403,
                        )
                    break

        service = ImportExportService(db)
        result = await service.import_pipeline_from_repo(
            workspace_id=ctx.workspace_id,
            user_id=UUID(ctx.user.user_id),
            provider=body.provider,
            repo_owner=body.repo_owner,
            repo_name=body.repo_name,
        )
        return success_response(
            data={
                "pipeline_id": str(result.pipeline_id),
                "project_id": str(result.project_id),
                "repo_url": result.repo_url,
                "branch": result.branch,
                "import_result": {
                    "created": result.import_result.created,
                    "updated": result.import_result.updated,
                    "deleted": result.import_result.deleted,
                    "skipped_validation": result.import_result.skipped_validation,
                    "errors": [
                        {
                            "file_path": e.file_path,
                            "field_name": e.field_name,
                            "error_type": e.error_type,
                            "message": e.message,
                        }
                        for e in result.import_result.errors
                    ],
                },
            },
            message="Pipeline imported from repository successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/import-zip")
async def import_pipeline_from_zip(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
    provider: str = Query(...),
    pipeline_name: str = Query(..., min_length=1, max_length=100),
):
    """Import a pipeline from an uploaded zip file."""
    try:
        # Membership validation for non-owner users
        from app.models.workspaces import Workspace
        from app.services.workspace_members import WorkspaceMembersService

        workspace = (
            db.query(Workspace)
            .filter(Workspace.id == ctx.workspace_id, Workspace.deleted_at.is_(None))
            .first()
        )
        if not workspace:
            return error_response(message="Workspace not found", status_code=404)

        user_id = UUID(ctx.user.user_id)
        if workspace.owner_id != user_id:
            members_service = WorkspaceMembersService(db)
            if not members_service.is_member(ctx.workspace_id, user_id):
                return error_response(
                    message="You don't have access, ask the owner to give access",
                    status_code=403,
                )

        # Read the uploaded file contents
        zip_contents = await file.read()

        service = ImportExportService(db)
        result = await service.import_pipeline_from_zip(
            workspace_id=ctx.workspace_id,
            user_id=UUID(ctx.user.user_id),
            provider=provider,
            zip_contents=zip_contents,
            pipeline_name=pipeline_name,
        )
        return success_response(
            data={
                "pipeline_id": str(result.pipeline_id),
                "project_id": str(result.project_id),
                "repo_url": result.repo_url,
                "branch": result.branch,
                "initial_commit_sha": result.initial_commit_sha,
                "import_result": {
                    "created": result.import_result.created,
                    "updated": result.import_result.updated,
                    "deleted": result.import_result.deleted,
                    "skipped_validation": result.import_result.skipped_validation,
                    "errors": [
                        {
                            "file_path": e.file_path,
                            "field_name": e.field_name,
                            "error_type": e.error_type,
                            "message": e.message,
                        }
                        for e in result.import_result.errors
                    ],
                },
            },
            message="Pipeline imported from zip file successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/{pipeline_id}/status")
async def pipeline_status(
    pipeline_id: UUID,
    branch: str = Query(default=None, description="Branch to compare against (defaults to current branch)"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get the list of changed files between local state and remote.

    Compares the serialized local pipeline state against the specified
    branch on the remote repository, returning files that differ.
    """
    try:
        service = CommitService(db)
        changes = await service.pipeline_status(pipeline_id=pipeline_id, branch=branch)
        return success_response(
            data={
                "changes": [
                    {
                        "path": c["path"],
                        "status": c["status"],
                        "additions": c.get("additions", 0),
                        "deletions": c.get("deletions", 0),
                    }
                    for c in changes
                ],
            },
            message="Status retrieved successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/{pipeline_id}/discard")
async def pipeline_discard_changes(
    pipeline_id: UUID,
    body: dict,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Discard local changes for specific files by resetting to remote state.

    Accepts a list of file paths to discard. For each file, fetches the
    remote content and replaces the local pipeline state.
    """
    try:
        file_paths = body.get("filePaths", [])
        if not file_paths:
            return error_response(message="No file paths provided", status_code=400)
        branch = body.get("branch")
        service = CommitService(db)
        result = await service.pipeline_discard_changes(
            pipeline_id=pipeline_id,
            file_paths=file_paths,
            branch=branch,
        )
        return success_response(
            data={"files_reverted": result},
            message="Changes discarded successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/{pipeline_id}/push")
async def pipeline_push(
    pipeline_id: UUID,
    body: PushRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Commit and push pipeline changes to the remote repository."""
    try:
        service = CommitService(db)
        result = await service.pipeline_push(
            pipeline_id=pipeline_id,
            branch=body.branch,
            commit_message=body.commit_message,
        )
        return success_response(
            data={
                "commit_sha": result.commit_sha,
                "files_changed": result.files_changed,
                "branch": result.branch,
            },
            message="Pipeline pushed successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/{pipeline_id}/pull")
async def pipeline_pull(
    pipeline_id: UUID,
    body: PullRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Pull remote changes for a pipeline."""
    try:
        service = ConflictService(db)
        result = await service.pipeline_pull(
            pipeline_id=pipeline_id,
            branch=body.branch,
        )
        data = {
            "has_conflicts": result.has_conflicts,
        }
        if result.has_conflicts:
            data["conflicts"] = [
                {
                    "id": c.id,
                    "file_path": c.file_path,
                    "section_name": c.section_name,
                    "ours": c.ours,
                    "theirs": c.theirs,
                }
                for c in result.conflicts
            ]
        else:
            data["last_commit_sha"] = result.last_commit_sha
            data["import_result"] = {
                "created": result.import_result.created,
                "updated": result.import_result.updated,
                "deleted": result.import_result.deleted,
                "skipped_validation": result.import_result.skipped_validation,
            } if result.import_result else None
            if result.canvas_state:
                data["canvas_state"] = result.canvas_state
        return success_response(data=data, message="Pull completed")
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/{pipeline_id}/branches")
async def pipeline_list_branches(
    pipeline_id: UUID,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """List branches for a pipeline's repository."""
    try:
        service = BranchService(db)
        branches = await service.pipeline_list_branches(pipeline_id)
        return success_response(data=branches)
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/{pipeline_id}/commits")
async def pipeline_commit_history(
    pipeline_id: UUID,
    branch: str = Query(None, description="Branch name (defaults to current branch)"),
    page: int = Query(1, ge=1, description="Page number"),
    per_page: int = Query(30, ge=1, le=100, description="Items per page"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get commit history for a pipeline's repository branch."""
    try:
        service = BranchService(db)
        commits = await service.pipeline_commit_history(
            pipeline_id=pipeline_id,
            branch=branch,
            page=page,
            per_page=per_page,
        )
        return success_response(data=commits)
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/{pipeline_id}/branches")
async def pipeline_create_branch(
    pipeline_id: UUID,
    body: CreateBranchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Create a new branch on the pipeline's repository."""
    try:
        service = BranchService(db)
        result = await service.pipeline_create_branch(
            pipeline_id=pipeline_id,
            source_branch=body.source_branch,
            new_branch_name=body.new_branch_name,
        )
        return success_response(
            data={
                "name": result.name,
                "last_commit_sha": result.last_commit_sha,
                "ahead": result.ahead,
                "behind": result.behind,
            },
            message="Branch created successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/{pipeline_id}/branches/switch")
async def pipeline_switch_branch(
    pipeline_id: UUID,
    body: SwitchBranchRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Switch a pipeline to a different branch. Returns import result + any saved draft for the target branch."""
    try:
        service = BranchService(db)
        result = await service.pipeline_switch_branch(
            pipeline_id=pipeline_id,
            target_branch=body.target_branch,
        )

        return success_response(
            data={
                "created": result.created,
                "updated": result.updated,
                "deleted": result.deleted,
                "skipped_validation": result.skipped_validation,
                "canvasState": result.canvas_state,
            },
            message="Branch switched successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/{pipeline_id}/diff")
async def pipeline_get_diff(
    pipeline_id: UUID,
    base_ref: str = Query(..., alias="base", description="Base reference (branch or commit SHA)"),
    head_ref: str = Query(..., alias="head", description="Head reference (branch or commit SHA)"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get diff between two refs for a pipeline's repository."""
    try:
        service = BranchService(db)
        result = await service.pipeline_get_diff(
            pipeline_id=pipeline_id,
            base_ref=base_ref,
            head_ref=head_ref,
        )
        return success_response(
            data={
                "base_ref": result.base_ref,
                "head_ref": result.head_ref,
                "files": [
                    {
                        "path": f.path,
                        "status": f.status,
                        "additions": f.additions,
                        "deletions": f.deletions,
                        "patch": f.patch,
                    }
                    for f in result.files
                ],
            },
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.post("/{pipeline_id}/conflicts/resolve")
async def pipeline_resolve_conflicts(
    pipeline_id: UUID,
    body: ResolveConflictsRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Resolve merge conflicts for a pipeline."""
    try:
        service = ConflictService(db)
        # Convert schema items to domain model
        resolutions = [
            ConflictResolution(
                conflict_id=r.conflict_id,
                resolution=r.resolution,
                manual_content=r.manual_content,
            )
            for r in body.resolutions
        ]
        result = await service.pipeline_resolve_conflicts(
            pipeline_id=pipeline_id,
            resolutions=resolutions,
        )
        response_data = {
            "commit_sha": result.commit_sha,
            "files_changed": result.files_changed,
            "branch": result.branch,
        }
        if result.canvas_state:
            response_data["canvas_state"] = result.canvas_state
        return success_response(
            data=response_data,
            message="Conflicts resolved successfully",
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


@router.get("/repos/check-name")
async def check_repo_name(
    provider: str = Query(..., description="Git provider (github or gitlab)"),
    name: str = Query(..., min_length=1, max_length=100, description="Repository name to check"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Check if a repository name already exists on the provider."""
    try:
        service = ImportExportService(db)
        from app.services.git_sync.clients.factory import build_git_client

        record = service._get_config_record_for_provider(ctx.workspace_id, provider)
        if not record:
            return error_response(
                message=f"No active {provider} configuration found for this workspace",
                status_code=400,
            )
        token = service._get_token(record)
        config_data = record.config or {}
        credentials = record.credentials or {}
        repo_owner = (
            config_data.get("repo_owner")
            or config_data.get("org")
            or config_data.get("username")
            or credentials.get("org")
            or credentials.get("username")
            or ""
        )
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=name,
            base_url=base_url,
        )
        exists = await client.check_repo_exists(name)
        return success_response(
            data={"exists": exists, "name": name, "provider": provider},
        )
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)


# ─── File Diff Endpoint ────────────────────────────────────────────────────────


@router.get("/{pipeline_id}/file-diff")
async def get_file_diff(
    pipeline_id: UUID,
    path: str = Query(..., description="File path to diff"),
    branch: str = Query(default="main", description="Branch to compare against"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get local vs remote content for a specific file.

    Returns both the locally-serialized version and the remote version
    for side-by-side diff display.
    """
    try:
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer

        # Load pipeline and project
        pipeline = (
            db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline or not pipeline.pipeline_project_id:
            return error_response(message="Pipeline not found", status_code=404)

        pipeline_project = (
            db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline_project:
            return error_response(message="Pipeline project not found", status_code=404)

        # Serialize ALL project pipelines to get local content
        all_pipelines = (
            db.query(Pipeline)
            .filter(
                Pipeline.pipeline_project_id == pipeline_project.id,
                Pipeline.deleted_at.is_(None),
            )
            .all()
        )

        serializer = PipelineSerializer()
        local_files: dict[str, str] = {}
        for p in all_pipelines:
            result = serializer.serialize(p, "")
            for f in result.files:
                local_files[f.relative_path] = f.content

        local_content = local_files.get(path, "")

        # Fetch remote content
        remote_content = ""
        try:
            service = BranchService(db)
            client, _ = await service._get_pipeline_git_client(pipeline_id)
            remote_content = await client.get_file_content(branch, path)
        except Exception:
            pass

        return success_response(data={
            "local": local_content,
            "remote": remote_content,
            "path": path,
        })
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)
    except Exception as e:
        return error_response(message=str(e), status_code=500)


# ─── Pull Request Endpoints ───────────────────────────────────────────────────


@router.get("/{pipeline_id}/pull-request-url")
async def get_pull_request_url(
    pipeline_id: UUID,
    branch: str = Query(..., description="Source branch for the PR"),
    target_branch: str = Query(default="main", description="Target branch for the PR"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get the URL to create or view a pull request for the given branch.

    Uses the git client's get_pull_request_url method which is implemented
    per provider (GitHub/GitLab) via the factory pattern.
    """
    try:
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        pipeline = (
            db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline or not pipeline.pipeline_project_id:
            return error_response(message="Pipeline not found or has no project", status_code=404)

        project = (
            db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )
        if not project or not project.repository_url or not project.git_provider:
            return error_response(message="No Git repository configured", status_code=400)

        # Resolve client via the standard pipeline git client resolution
        service = BranchService(db)
        client, _ = await service._get_pipeline_git_client(pipeline_id)

        # Delegate to the provider-specific implementation
        result = await client.get_pull_request_url(branch, target_branch)

        return success_response(data={
            **result,
            "provider": project.git_provider,
        })
    except GitSyncServiceError as e:
        return error_response(message=str(e), status_code=400)
    except Exception as e:
        return error_response(message=str(e), status_code=400)


# ─── Branch Draft Endpoints ───────────────────────────────────────────────────


@router.post("/{pipeline_id}/drafts/save")
async def save_branch_draft(
    pipeline_id: UUID,
    body: SaveBranchDraftRequest,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Save the current canvas state as a per-user draft for a specific branch.

    Draft structure: branch_drafts[branch][userId] = { nodes, connections, savedAt, version }
    Each user's draft is isolated — saving never overwrites another user's work.
    """
    try:
        from app.models.pipelines import Pipeline
        from datetime import datetime, timezone

        pipeline = (
            db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            return error_response(message="Pipeline not found", status_code=404)

        user_id = ctx.user.user_id
        now = datetime.now(timezone.utc).isoformat()

        # Use connections if provided, fall back to edges for backward compatibility
        connections = body.connections if body.connections else body.edges

        # Read current branch_drafts, update per-user entry
        branch_drafts = dict(pipeline.branch_drafts or {})
        branch_data = branch_drafts.get(body.branch, {})
        if not isinstance(branch_data, dict):
            branch_data = {}

        # Compute version (increment from previous)
        existing_user_draft = branch_data.get(user_id, {})
        prev_version = existing_user_draft.get("version", 0) if isinstance(existing_user_draft, dict) else 0

        branch_data[user_id] = {
            "nodes": body.nodes,
            "connections": connections,
            "savedAt": now,
            "version": prev_version + 1,
        }
        branch_drafts[body.branch] = branch_data
        pipeline.branch_drafts = branch_drafts

        # Also update the legacy `drafts` array for backward compatibility
        # (other code paths still read from it)
        draft_entry = {
            "id": f"draft-{body.branch}-{user_id[:8]}",
            "name": f"Auto-save ({body.branch})",
            "nodes": body.nodes,
            "connections": connections,
            "savedAt": now,
            "nodeCount": len(body.nodes),
            "connectionCount": len(connections),
            "status": "draft",
        }
        pipeline.drafts = [draft_entry]

        db.commit()

        return success_response(
            data={
                "branch": body.branch,
                "userId": user_id,
                "savedAt": now,
                "version": prev_version + 1,
            },
            message="Branch draft saved",
        )
    except Exception as e:
        db.rollback()
        return error_response(message=str(e), status_code=400)


@router.get("/{pipeline_id}/drafts/{branch:path}")
async def get_branch_draft(
    pipeline_id: UUID,
    branch: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: Session = Depends(get_db),
):
    """Get the current user's saved draft for a specific branch.

    Returns the user's own draft from branch_drafts[branch][userId].
    Falls back to legacy drafts array if no per-user draft exists.
    """
    try:
        from app.models.pipelines import Pipeline

        pipeline = (
            db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            return error_response(message="Pipeline not found", status_code=404)

        user_id = ctx.user.user_id
        branch_drafts = pipeline.branch_drafts or {}

        # Try per-user draft first
        branch_data = branch_drafts.get(branch, {})
        if isinstance(branch_data, dict) and user_id in branch_data:
            return success_response(data=branch_data[user_id])

        # Fallback: legacy branch_drafts format (no userId key)
        if isinstance(branch_data, dict) and "nodes" in branch_data:
            return success_response(data=branch_data)

        # Fallback: use the latest entry from the legacy drafts array
        if pipeline.drafts and len(pipeline.drafts) > 0:
            latest = pipeline.drafts[-1] if isinstance(pipeline.drafts, list) else None
            if latest and isinstance(latest, dict):
                return success_response(data={
                    "nodes": latest.get("nodes", []),
                    "connections": latest.get("connections", []),
                    "savedAt": latest.get("savedAt", latest.get("saved_at", "")),
                    "version": 0,
                })

        return success_response(data=None)
    except Exception as e:
        return error_response(message=str(e), status_code=400)
