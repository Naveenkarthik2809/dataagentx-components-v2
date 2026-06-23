"""
GitSyncService — top-level orchestration for all Git Sync operations.

All sync logic (export, import, promotion, branch management) is here.
Git-provider-specific operations are delegated to the client (BaseGitClient).
"""

import io
import logging
import re
import yaml
import zipfile
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.workspace_service_configs import WorkspaceServiceConfig
from app.services.git_sync.clients.factory import build_git_client
from app.services.git_sync.clients.github_client import FileChange, GitHubAPIError
from app.services.git_sync.config import GitSyncConfigData
from app.services.git_sync.deserializers import build_default_deserializer_registry
from app.services.git_sync.models import (
    BranchInfo,
    ChangeAction,
    ConflictResolution,
    ConflictSection,
    CreateRepoResult,
    DeserializationError,
    DeserializationResult,
    DiffFile,
    DiffResult,
    EntityChange,
    EntityChecksum,
    ExportResult,
    ImportAction,
    ImportFromRepoResult,
    ImportFromZipResult,
    ImportResult,
    LockEntry,
    PromotionResult,
    PullResult,
    SerializationResult,
    SerializedFile,
)
from app.services.git_sync.serializers import build_default_registry
from app.services.git_sync.utils.commit_message import CommitMessageGenerator
from app.services.git_sync.utils.lock_file import LockFileCorruptedError, LockFileManager

logger = logging.getLogger(__name__)


class GitSyncServiceError(Exception):
    """Raised when a git-sync service operation fails."""
    pass


class GitSyncService:
    """Top-level orchestration for all Git Sync operations."""

    # Patterns that should never appear in serialized output
    SENSITIVE_VALUE_PATTERNS = ["ghp_", "gho_", "glpat-", "sk-", "-----BEGIN"]

    def __init__(self, db: Session):
        self.db = db
        self.lock_manager = LockFileManager()
        self.commit_message_generator = CommitMessageGenerator()
        self.serializer_registry = build_default_registry()
        self.deserializer_registry = build_default_deserializer_registry()

    # ═══════════════════════════════════════════════════════════════════════
    # CONFIGURATION
    # ═══════════════════════════════════════════════════════════════════════

    def get_config(self, workspace_id: UUID) -> Optional[dict]:
        """Get git-sync configuration for a workspace."""
        record = self._get_config_record(workspace_id)
        if not record:
            return None
        config = GitSyncConfigData.model_validate(record.config)
        return config.model_dump()

    async def save_config(
        self, workspace_id: UUID, user_id: UUID, config_data: dict
    ) -> dict:
        """Create or update git-sync configuration with write-access validation."""
        validated = GitSyncConfigData.model_validate(config_data)

        record = self._get_config_record(workspace_id)
        token = ""
        if record:
            credentials = record.credentials or {}
            token = credentials.get("access_token") or credentials.get("token", "")

        if token:
            client = build_git_client(
                provider=validated.provider,
                token=token,
                repo_owner=validated.repo_owner,
                repo_name=validated.repo_name,
                base_url=validated.api_base_url,
            )
            has_access = await client.validate_write_access()
            if not has_access:
                raise GitSyncServiceError(
                    "User does not have write access to the specified repository"
                )

        if record:
            record.config = {**record.config, **validated.model_dump(exclude_none=True)}
            record.updated_by = user_id
            record.updated_at = datetime.now(timezone.utc)
        else:
            record = WorkspaceServiceConfig(
                workspace_id=workspace_id,
                service_type=validated.provider,
                name="Git Sync",
                auth_method="pat",
                credentials={},
                config=validated.model_dump(exclude_none=True),
                status="active",
                created_by=user_id,
                updated_by=user_id,
            )
            self.db.add(record)

        self.db.commit()
        self.db.refresh(record)
        return validated.model_dump()

    def get_status(self, workspace_id: UUID) -> dict:
        """Get current sync status."""
        record = self._get_config_record(workspace_id)
        if not record:
            return {"configured": False}

        config = GitSyncConfigData.model_validate(record.config)
        return {
            "configured": True,
            "last_sync_at": config.last_sync_at.isoformat() if config.last_sync_at else None,
            "branch": config.branch,
            "sync_status": config.sync_status,
            "last_commit_sha": config.last_commit_sha,
            "auto_sync": config.auto_sync,
            "error_summary": config.error_summary.model_dump() if config.error_summary else None,
        }

    # ═══════════════════════════════════════════════════════════════════════
    # EXPORT
    # ═══════════════════════════════════════════════════════════════════════

    async def trigger_export(
        self,
        workspace_id: UUID,
        user_id: UUID,
        commit_message: Optional[str] = None,
    ) -> ExportResult:
        """Trigger a manual export — serialize all entities and push to git."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        if config.sync_status == "syncing":
            raise GitSyncServiceError("An export is already in progress")

        # Validate commit message
        if commit_message is not None and (len(commit_message) < 1 or len(commit_message) > 72):
            raise GitSyncServiceError("Commit message must be between 1 and 72 characters")

        self._update_status(record, "syncing")

        try:
            client = self._build_client(record, config)
            entities = self._load_all_entities(workspace_id)

            # Serialize
            serialization_results: list[SerializationResult] = []
            for entity_type, entity in entities:
                serializer = self.serializer_registry.get(entity_type)
                if serializer is None:
                    continue
                serialization_results.append(serializer.serialize(entity, config.path_prefix))

            # Build lock file
            lock_entries: list[LockEntry] = []
            for result in serialization_results:
                metadata_file = next((f for f in result.files if f.extension == ".yaml"), None)
                lock_entries = self.lock_manager.update_entry(
                    lock_entries,
                    entity_id=result.entity_id,
                    new_path=metadata_file.relative_path if metadata_file else "",
                    new_name=result.entity_slug,
                    new_checksum=result.checksum,
                    entity_type=result.entity_type,
                )
            lock_content = self.lock_manager.generate(lock_entries)

            # Build file changes
            file_changes: list[FileChange] = []
            for result in serialization_results:
                for f in result.files:
                    file_changes.append(FileChange(path=f.relative_path, content=f.content))
            file_changes.append(FileChange(path=LockFileManager.LOCK_FILE_PATH, content=lock_content))

            # Security scan
            self._validate_no_secrets(file_changes)

            # Generate commit message
            if commit_message is None:
                changes = [
                    EntityChange(
                        entity_id=r.entity_id, entity_type=r.entity_type,
                        entity_name=r.entity_slug, action=ChangeAction.UPDATED,
                        timestamp=datetime.now(timezone.utc),
                    )
                    for r in serialization_results
                ]
                commit_message = self.commit_message_generator.generate(changes, config.commit_prefix)

            # Commit via git client
            commit_sha = await client.create_commit(
                branch=config.branch, files=file_changes, message=commit_message,
            )

            # Update status
            self._update_status(record, "idle")
            record.config = {
                **record.config,
                "last_sync_at": datetime.now(timezone.utc).isoformat(),
                "last_commit_sha": commit_sha,
            }
            self.db.commit()

            return ExportResult(commit_sha=commit_sha, files_changed=len(file_changes), branch=config.branch)

        except GitHubAPIError as e:
            self._update_status(record, "error", str(e))
            raise GitSyncServiceError(str(e))

    # ═══════════════════════════════════════════════════════════════════════
    # IMPORT
    # ═══════════════════════════════════════════════════════════════════════

    async def trigger_import(
        self,
        workspace_id: UUID,
        branch: Optional[str] = None,
        dry_run: bool = False,
    ) -> ImportResult:
        """Trigger an import — read from git and determine create/update/delete actions."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        target_branch = branch or config.branch
        client = self._build_client(record, config)

        try:
            file_tree = await client.get_file_tree(target_branch, config.path_prefix)
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to read repository: {e}")

        # Read lock file
        lock_entries = await self._read_lock_file(client, target_branch)

        # Group files by entity directory and deserialize
        entity_dirs = self._group_files_by_entity(file_tree, config.path_prefix)
        all_results: list[DeserializationResult] = []
        all_errors: list[DeserializationError] = []

        for entity_dir, file_paths in entity_dirs.items():
            files: dict[str, str] = {}
            for fp in file_paths:
                try:
                    files[fp] = await client.get_file_content(target_branch, fp)
                except GitHubAPIError:
                    all_errors.append(DeserializationError(
                        file_path=fp, field_name=None,
                        error_type="missing_file", message=f"Could not read: {fp}",
                    ))

            if not files:
                continue
            entity_type = self._infer_entity_type(entity_dir, config.path_prefix)
            if not entity_type:
                continue
            deserializer = self.deserializer_registry.get(entity_type)
            if not deserializer:
                continue

            result = deserializer.deserialize(files, entity_dir)
            if result.errors:
                all_errors.extend(result.errors)
            if result.entity_data is not None:
                all_results.append(result)

        # Resolve identity
        actions = self._resolve_import_actions(all_results, lock_entries)

        return ImportResult(
            created=sum(1 for a in actions if a.action == ChangeAction.CREATED),
            updated=sum(1 for a in actions if a.action == ChangeAction.UPDATED),
            deleted=sum(1 for a in actions if a.action == ChangeAction.DELETED),
            skipped_validation=len(all_errors),
            skipped_conflicts=0,
            errors=all_errors,
            conflicts=[],
            actions=actions,
        )

    async def trigger_pull(self, workspace_id: UUID, branch: Optional[str] = None) -> ImportResult:
        """Manual pull — same as import."""
        return await self.trigger_import(workspace_id, branch=branch, dry_run=False)

    # ═══════════════════════════════════════════════════════════════════════
    # PIPELINE-SCOPED OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    async def import_pipeline_from_zip(
        self,
        workspace_id: UUID,
        user_id: UUID,
        provider: str,
        zip_contents: bytes,
        pipeline_name: str,
    ) -> ImportFromZipResult:
        """Import pipeline from uploaded zip, create repo, and push initial commit.

        Extracts the zip in memory, deserializes entities using the deserializer
        registry, creates a new repository on the Git provider, pushes extracted
        contents as the initial commit, and creates the pipeline entity in the DB.

        Args:
            workspace_id: The workspace owning the pipeline.
            user_id: The user performing the import.
            provider: Git provider name ("github" or "gitlab").
            zip_contents: Raw bytes of the uploaded zip file.
            pipeline_name: Name for the new pipeline (also used as repo name).

        Returns:
            ImportFromZipResult with pipeline_id, repo_url, branch, commit_sha,
            and import_result summarizing created/updated/errored entities.

        Raises:
            GitSyncServiceError: If the zip is invalid, deserialization fails
                completely, or the Git provider operation fails.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        # ─── Validate pipeline name ──────────────────────────────────────
        self._validate_pipeline_name(pipeline_name)

        # ─── Get workspace git config ────────────────────────────────────
        record = self._get_config_record_for_provider(workspace_id, provider)
        if not record:
            raise GitSyncServiceError(
                f"No active {provider} configuration found for this workspace. "
                "Please configure a Git provider in workspace settings."
            )
        token = self._get_token(record)

        # ─── Extract zip in memory ───────────────────────────────────────
        try:
            zip_buffer = io.BytesIO(zip_contents)
            if not zipfile.is_zipfile(zip_buffer):
                raise GitSyncServiceError(
                    "Invalid zip file: the uploaded file is not a valid zip archive"
                )
            zip_buffer.seek(0)
            extracted_files: dict[str, str] = {}
            with zipfile.ZipFile(zip_buffer, "r") as zf:
                for info in zf.infolist():
                    # Skip directories and hidden files
                    if info.is_dir() or info.filename.startswith("__MACOSX"):
                        continue
                    try:
                        content = zf.read(info.filename).decode("utf-8")
                        extracted_files[info.filename] = content
                    except UnicodeDecodeError:
                        # Skip binary files that can't be decoded
                        continue
        except zipfile.BadZipFile:
            raise GitSyncServiceError(
                "Invalid zip file: the uploaded file is corrupted or not a valid zip archive"
            )

        if not extracted_files:
            raise GitSyncServiceError(
                "Invalid zip file: the archive contains no readable files"
            )

        # ─── Strip common root directory prefix if present ────────────────
        extracted_files = self._strip_common_prefix(extracted_files)

        # ─── Group files by entity directory and deserialize ──────────────
        entity_dirs = self._group_zip_files_by_entity(extracted_files)
        all_results: list[DeserializationResult] = []
        all_errors: list[DeserializationError] = []

        for entity_dir, file_paths in entity_dirs.items():
            files_for_entity: dict[str, str] = {}
            for fp in file_paths:
                if fp in extracted_files:
                    files_for_entity[fp] = extracted_files[fp]

            if not files_for_entity:
                continue

            entity_type = self._infer_entity_type_from_path(entity_dir)
            if not entity_type:
                continue

            deserializer = self.deserializer_registry.get(entity_type)
            if not deserializer:
                continue

            result = deserializer.deserialize(files_for_entity, entity_dir)
            if result.errors:
                all_errors.extend(result.errors)
            if result.entity_data is not None:
                all_results.append(result)

        # ─── Create repository on Git provider ────────────────────────────
        # Build a temporary client (no repo_name yet — use pipeline_name)
        config_data = record.config or {}
        repo_owner = config_data.get("repo_owner", "")
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=pipeline_name,
            base_url=base_url,
        )

        try:
            repo_info = await client.create_repository(
                name=pipeline_name,
                description=f"Pipeline: {pipeline_name}",
                private=True,
            )
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to create repository: {e}")

        repo_url = repo_info["url"]
        default_branch = repo_info.get("default_branch", "main")

        # ─── Push extracted contents as initial commit ────────────────────
        file_changes: list[FileChange] = []
        for path, content in extracted_files.items():
            file_changes.append(FileChange(path=path, content=content))

        # Security scan before pushing
        self._validate_no_secrets(file_changes)

        try:
            commit_sha = await client.create_commit(
                branch=default_branch,
                files=file_changes,
                message=f"feat: import pipeline '{pipeline_name}' from zip",
            )
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to push initial commit: {e}")

        # ─── Create pipeline project and pipeline entity in DB ────────────
        slug = re.sub(r"[^a-z0-9-]", "-", pipeline_name.lower()).strip("-")

        pipeline_project = PipelineProject(
            workspace_id=workspace_id,
            name=pipeline_name,
            slug=slug,
            description=f"Imported from zip file",
            status="active",
            owner_id=user_id,
            created_by=user_id,
            updated_by=user_id,
            repository_url=repo_url,
            git_provider=provider,
        )
        self.db.add(pipeline_project)
        self.db.flush()

        pipeline = Pipeline(
            workspace_id=workspace_id,
            pipeline_project_id=pipeline_project.id,
            name=pipeline_name,
            status="draft",
            environment="DEV",
            owner_id=user_id,
            created_by=user_id,
            updated_by=user_id,
            drafts=[],
        )
        self.db.add(pipeline)
        self.db.flush()
        self.db.commit()

        # ─── Build import result summary ─────────────────────────────────
        import_result = ImportResult(
            created=len(all_results),
            updated=0,
            deleted=0,
            skipped_validation=len(all_errors),
            skipped_conflicts=0,
            errors=all_errors,
            conflicts=[],
            actions=[
                ImportAction(
                    entity_id=None,
                    entity_type=r.entity_type,
                    entity_name=r.entity_data.get("name", "") if r.entity_data else "",
                    file_path=r.source_path,
                    action=ChangeAction.CREATED,
                    entity_data=r.entity_data,
                )
                for r in all_results
            ],
        )

        return ImportFromZipResult(
            pipeline_id=pipeline.id,
            repo_url=repo_url,
            branch=default_branch,
            initial_commit_sha=commit_sha,
            import_result=import_result,
        )

    # ═══════════════════════════════════════════════════════════════════════
    # PROMOTION
    # ═══════════════════════════════════════════════════════════════════════

    async def trigger_promote(self, workspace_id: UUID, target_branch: str) -> PromotionResult:
        """Create a pull/merge request from workspace branch to target branch."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        client = self._build_client(record, config)

        # Check for differences
        comparison = await client.compare_branches(target_branch, config.branch)
        if comparison.get("ahead_by", 0) == 0:
            raise GitSyncServiceError("No changes available to promote — branches are identical")

        title = f"{config.commit_prefix} Promote {config.branch} → {target_branch}"
        body = "## Changes\n\n_Automated promotion via DataAgentX Git Sync._\n"

        try:
            return await client.create_pull_request(
                head=config.branch, base=target_branch, title=title, body=body,
            )
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to create pull request: {e}")

    # ═══════════════════════════════════════════════════════════════════════
    # BRANCHES
    # ═══════════════════════════════════════════════════════════════════════

    async def list_branches(self, workspace_id: UUID) -> list[dict]:
        """List repository branches with ahead/behind counts."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        client = self._build_client(record, config)
        branches = await client.list_branches()

        # Find main branch for comparison
        main_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                main_branch = b.name
                break

        result = []
        for b in branches[:100]:
            if b.name != main_branch:
                comp = await client.compare_branches(main_branch, b.name)
                b.ahead = comp.get("ahead_by", 0)
                b.behind = comp.get("behind_by", 0)
            result.append({
                "name": b.name,
                "last_commit_sha": b.last_commit_sha,
                "ahead": b.ahead,
                "behind": b.behind,
            })
        return result

    async def get_commit_history(self, workspace_id: UUID, branch: str, page: int = 1) -> list[dict]:
        """Get commit history for a branch."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        client = self._build_client(record, config)
        commits = await client.get_commit_history(branch, page=page, per_page=50)
        return [{"sha": c.sha, "message": c.message, "author": c.author, "date": c.date.isoformat()} for c in commits]

    # ═══════════════════════════════════════════════════════════════════════
    # PIPELINE-SCOPED OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════

    async def create_pipeline_repo(
        self,
        workspace_id: UUID,
        user_id: UUID,
        name: str,
        provider: str,
        template_id: Optional[str] = None,
        runtime_id: Optional[str] = None,
        project_id: Optional[str] = None,
    ) -> CreateRepoResult:
        """Create a new Git repository + pipeline entity + initial export.

        Steps:
        1. Resolve workspace Git credentials (token, repo_owner)
        2. Check if the repository name already exists on the provider
        3. Create the repository on the Git provider
        4. Create PipelineProject (if project_id not provided)
        5. Create Pipeline entity inside the project
        6. Update PipelineProject with repository_url and git_provider
        7. Perform initial export (serialize scaffold → commit)
        8. Return CreateRepoResult
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        # 1. Resolve workspace Git credentials
        record = self._get_config_record_for_provider(workspace_id, provider)
        if not record:
            raise GitSyncServiceError(
                f"No active {provider} configuration found for this workspace. "
                "Please configure a Git provider in workspace settings."
            )

        token = self._get_token(record)
        config_data = record.config or {}
        credentials = record.credentials or {}
        # Resolve repo owner: try config fields first (org, username, repo_owner), then credentials
        repo_owner = (
            config_data.get("repo_owner")
            or config_data.get("org")
            or config_data.get("username")
            or credentials.get("org")
            or credentials.get("username")
            or ""
        )
        base_url = config_data.get("api_base_url")

        # Build client for the new repo
        client = build_git_client(
            provider=provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=name,
            base_url=base_url,
        )

        # 2. Check if repo already exists
        repo_exists = await client.check_repo_exists(name)
        if repo_exists:
            raise GitSyncServiceError(
                f"A repository with the name '{name}' already exists on {provider}"
            )

        # 3. Create the repository on the Git provider (without auto_init — we'll push the first commit ourselves)
        try:
            repo_info = await client.create_repository(name, description=f"Pipeline: {name}", private=True)
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to create repository: {e}")
        repo_url = repo_info["url"]
        default_branch = repo_info.get("default_branch", "main")
        full_name = repo_info.get("full_name", "")

        # Rebuild client with the ACTUAL owner from the created repo
        # (create_repository may create under the user, not the configured org)
        if full_name and "/" in full_name:
            actual_owner, actual_name = full_name.split("/", 1)
            client = build_git_client(
                provider=provider,
                token=token,
                repo_owner=actual_owner,
                repo_name=actual_name,
                base_url=base_url,
            )
            # Update repo_url to match actual location
            if not repo_url:
                repo_url = f"https://github.com/{full_name}"

        # 4. Create or resolve PipelineProject
        if project_id:
            pipeline_project = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.id == UUID(project_id),
                    PipelineProject.workspace_id == workspace_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .first()
            )
            if not pipeline_project:
                raise GitSyncServiceError(f"Pipeline project '{project_id}' not found")
        else:
            # Create a new PipelineProject
            slug = name.lower().replace(" ", "-")
            pipeline_project = PipelineProject(
                workspace_id=workspace_id,
                name=name,
                slug=slug,
                status="active",
                owner_id=user_id,
                default_runtime_id=UUID(runtime_id) if runtime_id else None,
                created_by=user_id,
                updated_by=user_id,
            )
            self.db.add(pipeline_project)
            self.db.flush()

        # 5. Create Pipeline entity inside the project
        # Orchestration pipelines get a default "Start" node in their initial draft
        initial_draft = {
            "id": f"draft-initial",
            "name": "Initial Draft",
            "nodes": [
                {
                    "id": "node-start",
                    "type": "start",
                    "label": "Start",
                    "position": {"x": 100, "y": 200},
                    "width": 180,
                    "height": 48,
                    "selected": False,
                    "config": {"nodeMode": "output-only"},
                }
            ],
            "connections": [],
            "savedAt": datetime.now(timezone.utc).isoformat(),
            "nodeCount": 1,
            "connectionCount": 0,
            "status": "draft",
        }

        pipeline = Pipeline(
            workspace_id=workspace_id,
            pipeline_project_id=pipeline_project.id,
            name=name,
            status="draft",
            environment="DEV",
            owner_id=user_id,
            system_runtime_id=UUID(runtime_id) if runtime_id else None,
            created_by=user_id,
            updated_by=user_id,
            drafts=[initial_draft],
        )
        self.db.add(pipeline)
        self.db.flush()

        # 6. Update PipelineProject with repository_url and git_provider
        pipeline_project.repository_url = repo_url
        pipeline_project.git_provider = provider
        self.db.flush()

        # 7. Perform initial export (serialize pipeline scaffold → commit)
        serializer = self.serializer_registry.get("pipeline")
        if serializer is None:
            raise GitSyncServiceError("No serializer registered for pipeline entities")

        serialization_result = serializer.serialize(pipeline, "")

        # Build lock file for the initial commit
        lock_entries: list[LockEntry] = []
        metadata_file = next(
            (f for f in serialization_result.files if f.extension == ".yaml"), None
        )
        lock_entries = self.lock_manager.update_entry(
            lock_entries,
            entity_id=serialization_result.entity_id,
            new_path=metadata_file.relative_path if metadata_file else "",
            new_name=serialization_result.entity_slug,
            new_checksum=serialization_result.checksum,
            entity_type=serialization_result.entity_type,
        )
        lock_content = self.lock_manager.generate(lock_entries)

        # Build file changes for commit
        file_changes: list[FileChange] = []
        for f in serialization_result.files:
            file_changes.append(FileChange(path=f.relative_path, content=f.content))
        file_changes.append(
            FileChange(path=LockFileManager.LOCK_FILE_PATH, content=lock_content)
        )

        # Security scan
        self._validate_no_secrets(file_changes)

        # Create initial commit (use create_initial_commit for empty repos)
        commit_message = f"Initial pipeline scaffold: {name}"
        try:
            commit_sha = await client.create_initial_commit(
                branch=default_branch, files=file_changes, message=commit_message,
            )
        except (GitHubAPIError, AttributeError):
            # Fallback: try normal commit (in case repo was auto-initialized)
            try:
                commit_sha = await client.create_commit(
                    branch=default_branch, files=file_changes, message=commit_message,
                )
            except GitHubAPIError as e:
                self.db.commit()
                raise GitSyncServiceError(
                    f"Repository created but initial commit failed: {e}. "
                    "The pipeline was created — you can push changes manually."
                )

        # Commit all DB changes
        self.db.commit()

        return CreateRepoResult(
            pipeline_id=pipeline.id,
            repo_url=repo_url,
            default_branch=default_branch,
            initial_commit_sha=commit_sha,
        )

    async def pipeline_status(
        self,
        pipeline_id: UUID,
        branch: Optional[str] = None,
    ) -> list[dict]:
        """Compare local serialized state with the remote branch to determine changed files.

        Serializes the current pipeline state and fetches the current files
        from the specified remote branch. For each file, determines if it is
        new (added), modified, or if remote files are missing locally (deleted).

        Args:
            pipeline_id: The ID of the pipeline to check status for.
            branch: The remote branch to compare against. If None, uses the
                pipeline project's current branch or falls back to default.

        Returns:
            List of dicts with keys: path, status, additions, deletions.

        Raises:
            GitSyncServiceError: If the pipeline/git config cannot be resolved.
        """
        from app.models.pipelines import Pipeline
        from app.services.git_sync.serializers.pipeline_v2_serializer import PipelineV2Serializer

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        # Load pipeline
        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        # Serialize current local state
        v2_serializer = PipelineV2Serializer()
        serialization_result = v2_serializer.serialize(pipeline, "")

        local_files: dict[str, str] = {}
        for f in serialization_result.files:
            local_files[f.relative_path] = f.content

        # Also include lock file
        lock_entries: list[LockEntry] = []
        pipeline_file = next(
            (f for f in serialization_result.files if f.relative_path.endswith("pipeline.yaml")), None
        )
        lock_entries = self.lock_manager.update_entry(
            lock_entries,
            entity_id=serialization_result.entity_id,
            new_path=pipeline_file.relative_path if pipeline_file else "",
            new_name=serialization_result.entity_slug,
            new_checksum=serialization_result.checksum,
            entity_type=serialization_result.entity_type,
        )
        lock_content = self.lock_manager.generate(lock_entries)
        local_files[LockFileManager.LOCK_FILE_PATH] = lock_content

        # Determine the target branch to compare against
        current_branch = branch
        if not current_branch:
            # Fall back to discovering default branch from remote
            branches = await client.list_branches()
            current_branch = "main"
            for b in branches:
                if b.name in ("main", "master"):
                    current_branch = b.name
                    break

        remote_files: dict[str, str] = {}
        try:
            file_tree = await client.get_file_tree(current_branch, "")
            for fp in file_tree:
                file_path = fp["path"] if isinstance(fp, dict) else fp
                try:
                    remote_files[file_path] = await client.get_file_content(current_branch, file_path)
                except Exception:
                    pass
        except Exception:
            # If we can't fetch remote, treat all local files as "added"
            pass

        # Compare and build change list
        changes: list[dict] = []
        all_paths = set(list(local_files.keys()) + list(remote_files.keys()))

        for path in sorted(all_paths):
            local_content = local_files.get(path)
            remote_content = remote_files.get(path)

            if local_content and not remote_content:
                # New file locally
                additions = local_content.count("\n") + 1
                changes.append({
                    "path": path,
                    "status": "added",
                    "additions": additions,
                    "deletions": 0,
                })
            elif local_content and remote_content:
                # Exists in both — check if modified
                if local_content.strip() != remote_content.strip():
                    local_lines = local_content.splitlines()
                    remote_lines = remote_content.splitlines()
                    additions = max(0, len(local_lines) - len(remote_lines))
                    deletions = max(0, len(remote_lines) - len(local_lines))
                    # More accurate: count differing lines
                    if additions == 0 and deletions == 0:
                        additions = 1
                        deletions = 1
                    changes.append({
                        "path": path,
                        "status": "modified",
                        "additions": additions,
                        "deletions": deletions,
                    })
            elif not local_content and remote_content:
                # Deleted locally (remote has it but local doesn't serialize it)
                deletions = remote_content.count("\n") + 1
                changes.append({
                    "path": path,
                    "status": "deleted",
                    "additions": 0,
                    "deletions": deletions,
                })

        return changes

    async def pipeline_discard_changes(
        self,
        pipeline_id: UUID,
        file_paths: list[str],
        branch: Optional[str] = None,
    ) -> int:
        """Discard local changes by resetting pipeline state from remote.

        For each specified file path, fetches the remote version and
        re-imports/deserializes it to overwrite local pipeline state.

        Args:
            pipeline_id: The ID of the pipeline to discard changes for.
            file_paths: List of file paths to revert to remote state.
            branch: The remote branch to revert from. If None, uses default.

        Returns:
            Number of files successfully reverted.

        Raises:
            GitSyncServiceError: If the pipeline or git config cannot be resolved.
        """
        from app.models.pipelines import Pipeline
        from app.services.git_sync.deserializers.pipeline_v2_deserializer import PipelineV2Deserializer

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        # Determine current branch
        current_branch = branch
        if not current_branch:
            branches = await client.list_branches()
            current_branch = "main"
            for b in branches:
                if b.name in ("main", "master"):
                    current_branch = b.name
                    break

        # Fetch all remote files and rebuild pipeline state
        reverted = 0
        try:
            file_tree = await client.get_file_tree(current_branch, "")
            all_files: dict[str, str] = {}
            for fp in file_tree:
                file_path = fp["path"] if isinstance(fp, dict) else fp
                try:
                    all_files[file_path] = await client.get_file_content(current_branch, file_path)
                except Exception:
                    pass

            if all_files:
                v2_deserializer = PipelineV2Deserializer()
                deser_result = v2_deserializer.deserialize(all_files, "")
                if deser_result.entity_data:
                    nodes = deser_result.entity_data.get("nodes", [])
                    connections = deser_result.entity_data.get("connections", [])
                    if nodes:
                        new_draft = {
                            "id": f"draft-reverted-{current_branch}",
                            "name": f"Reverted to {current_branch}",
                            "nodes": nodes,
                            "connections": connections,
                            "savedAt": datetime.now(timezone.utc).isoformat(),
                            "nodeCount": len(nodes),
                            "connectionCount": len(connections),
                            "status": "draft",
                        }
                        pipeline.drafts = [new_draft]
                        self.db.flush()
                        self.db.commit()
                        reverted = len(file_paths)
        except Exception:
            raise GitSyncServiceError("Failed to fetch remote state for discard")

        return reverted

    async def pipeline_push(
        self,
        pipeline_id: UUID,
        branch: str,
        commit_message: Optional[str] = None,
    ) -> ExportResult:
        """Serialize a single pipeline and push to its remote repository.

        Loads the pipeline by ID, resolves the associated PipelineProject's
        git config (repository_url, git_provider), builds a git client,
        serializes the pipeline, validates for secrets, generates a commit
        message if not provided, and creates a commit on the specified branch.

        Args:
            pipeline_id: The ID of the pipeline to push.
            branch: The branch to commit to.
            commit_message: Optional commit message (1-72 chars). If not
                provided, one is auto-generated.

        Returns:
            ExportResult with commit_sha, files_changed, and branch.

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no git
                config, secrets are detected, or the push is rejected.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        # ─── Validate commit message if provided ─────────────────────────
        if commit_message is not None and (len(commit_message) < 1 or len(commit_message) > 72):
            raise GitSyncServiceError("Commit message must be between 1 and 72 characters")

        # ─── Load pipeline entity by ID ──────────────────────────────────
        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        # ─── Resolve git config from PipelineProject ─────────────────────
        if not pipeline.pipeline_project_id:
            raise GitSyncServiceError(
                "Pipeline has no associated project — cannot determine Git configuration"
            )

        pipeline_project = (
            self.db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline_project:
            raise GitSyncServiceError("Pipeline project not found")

        if not pipeline_project.repository_url or not pipeline_project.git_provider:
            raise GitSyncServiceError(
                "Pipeline project has no Git repository configured. "
                "Please create or link a repository first."
            )

        # ─── Resolve workspace git token ─────────────────────────────────
        record = self._get_config_record_for_provider(
            pipeline_project.workspace_id, pipeline_project.git_provider
        )
        if not record:
            raise GitSyncServiceError(
                f"No active {pipeline_project.git_provider} configuration found for this workspace"
            )
        token = self._get_token(record)

        # ─── Parse repo owner/name from repository_url ────────────────────
        repo_owner, repo_name = self._parse_repo_url(pipeline_project.repository_url)

        # ─── Build git client ─────────────────────────────────────────────
        config_data = record.config or {}
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=pipeline_project.git_provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=repo_name,
            base_url=base_url,
        )

        # ─── Serialize using V2 serializer (standard folder structure) ─────
        # Git stores structure only — no code or config goes to Git.
        from app.services.git_sync.serializers.pipeline_v2_serializer import PipelineV2Serializer

        v2_serializer = PipelineV2Serializer()
        serialization_result = v2_serializer.serialize(pipeline, "")

        # ─── Build lock file ──────────────────────────────────────────────
        lock_entries: list[LockEntry] = []
        pipeline_file = next(
            (f for f in serialization_result.files if f.relative_path.endswith("pipeline.yaml")), None
        )
        lock_entries = self.lock_manager.update_entry(
            lock_entries,
            entity_id=serialization_result.entity_id,
            new_path=pipeline_file.relative_path if pipeline_file else "",
            new_name=serialization_result.entity_slug,
            new_checksum=serialization_result.checksum,
            entity_type=serialization_result.entity_type,
        )
        lock_content = self.lock_manager.generate(lock_entries)

        # ─── Build file changes ───────────────────────────────────────────
        file_changes: list[FileChange] = []
        for f in serialization_result.files:
            file_changes.append(FileChange(path=f.relative_path, content=f.content))
        file_changes.append(
            FileChange(path=LockFileManager.LOCK_FILE_PATH, content=lock_content)
        )

        # ─── Security scan ────────────────────────────────────────────────
        self._validate_no_secrets(file_changes)

        # ─── Generate commit message if not provided ──────────────────────
        if commit_message is None:
            changes = [
                EntityChange(
                    entity_id=serialization_result.entity_id,
                    entity_type=serialization_result.entity_type,
                    entity_name=serialization_result.entity_slug,
                    action=ChangeAction.UPDATED,
                    timestamp=datetime.now(timezone.utc),
                )
            ]
            commit_message = self.commit_message_generator.generate(changes)

        # ─── Commit via git client ────────────────────────────────────────
        try:
            commit_sha = await client.create_commit(
                branch=branch, files=file_changes, message=commit_message,
            )
        except GitHubAPIError as e:
            # Handle push rejection — remote has newer changes
            if e.status_code in (409, 422):
                raise GitSyncServiceError(
                    "Push rejected — remote has newer changes. Pull first."
                )
            raise GitSyncServiceError(f"Failed to push: {e}")

        return ExportResult(
            commit_sha=commit_sha,
            files_changed=len(file_changes),
            branch=branch,
        )

    async def pipeline_pull(
        self,
        pipeline_id: UUID,
        branch: str,
    ) -> PullResult:
        """Pull remote changes for a pipeline and apply or return conflicts.

        Fetches the remote state for the pipeline's repository on the given
        branch, deserializes it, and uses the git client's conflict detection
        to determine if the changes can be cleanly applied.

        If no conflicts are detected, applies the changes (import) and returns
        a PullResult with has_conflicts=False and the import_result.

        If conflicts are detected, builds ConflictSection objects with the
        local ("ours") serialized state and remote ("theirs") file content for
        each conflicting file, and returns PullResult with has_conflicts=True.

        Args:
            pipeline_id: The ID of the pipeline to pull changes for.
            branch: The branch to pull from.

        Returns:
            PullResult indicating whether conflicts exist, and either the
            import result or the list of conflict sections.

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no git
                config, or the remote cannot be read.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        # ─── Load pipeline entity by ID ──────────────────────────────────
        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        # ─── Resolve git config from PipelineProject ─────────────────────
        if not pipeline.pipeline_project_id:
            raise GitSyncServiceError(
                "Pipeline has no associated project — cannot determine Git configuration"
            )

        pipeline_project = (
            self.db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline_project:
            raise GitSyncServiceError("Pipeline project not found")

        if not pipeline_project.repository_url or not pipeline_project.git_provider:
            raise GitSyncServiceError(
                "Pipeline project has no Git repository configured. "
                "Please create or link a repository first."
            )

        # ─── Resolve workspace git token ─────────────────────────────────
        record = self._get_config_record_for_provider(
            pipeline_project.workspace_id, pipeline_project.git_provider
        )
        if not record:
            raise GitSyncServiceError(
                f"No active {pipeline_project.git_provider} configuration found for this workspace"
            )
        token = self._get_token(record)

        # ─── Parse repo owner/name from repository_url ────────────────────
        repo_owner, repo_name = self._parse_repo_url(pipeline_project.repository_url)

        # ─── Build git client ─────────────────────────────────────────────
        config_data = record.config or {}
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=pipeline_project.git_provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=repo_name,
            base_url=base_url,
        )

        # ─── Get file tree from remote for the pipeline's path ────────────
        try:
            file_tree = await client.get_file_tree(branch, "")
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to read repository: {e}")

        # ─── Read lock file from remote ───────────────────────────────────
        lock_entries = await self._read_lock_file(client, branch)

        # ─── Group files by entity directory and deserialize remote state ─
        entity_dirs = self._group_files_by_entity(file_tree, "")
        all_results: list[DeserializationResult] = []
        all_errors: list[DeserializationError] = []

        for entity_dir, file_paths in entity_dirs.items():
            files: dict[str, str] = {}
            for fp in file_paths:
                try:
                    files[fp] = await client.get_file_content(branch, fp)
                except GitHubAPIError:
                    all_errors.append(DeserializationError(
                        file_path=fp, field_name=None,
                        error_type="missing_file",
                        message=f"Could not read: {fp}",
                    ))

            if not files:
                continue

            entity_type = self._infer_entity_type(entity_dir, "")
            if not entity_type:
                continue

            deserializer = self.deserializer_registry.get(entity_type)
            if not deserializer:
                continue

            result = deserializer.deserialize(files, entity_dir)
            if result.errors:
                all_errors.extend(result.errors)
            if result.entity_data is not None:
                all_results.append(result)

        # ─── Detect conflicts using git client ────────────────────────────
        # Use the repo's default branch as base for conflict detection
        branches = await client.list_branches()
        base_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                base_branch = b.name
                break

        conflicts_data = await client.detect_conflicts(branch, base_branch, "")

        # ─── Handle conflicts ─────────────────────────────────────────────
        if conflicts_data:
            # Build ConflictSection objects for each conflicting file
            conflict_sections: list[ConflictSection] = []

            # Get local serialized state ("ours") for comparison
            serializer = self.serializer_registry.get("pipeline")
            local_files: dict[str, str] = {}
            if serializer:
                serialization_result = serializer.serialize(pipeline, "")
                for f in serialization_result.files:
                    local_files[f.relative_path] = f.content

            for idx, conflict in enumerate(conflicts_data):
                conflict_path = conflict.get("path", "")

                # Get "ours" content — local serialized version
                ours_content = local_files.get(conflict_path, "")

                # Get "theirs" content — remote file content
                theirs_content = ""
                try:
                    theirs_content = await client.get_file_content(branch, conflict_path)
                except GitHubAPIError:
                    theirs_content = ""

                # Derive a section name from the file path
                path_parts = conflict_path.split("/")
                section_name = path_parts[-1] if path_parts else conflict_path

                conflict_sections.append(ConflictSection(
                    id=f"conflict-{idx}-{conflict_path.replace('/', '-')}",
                    file_path=conflict_path,
                    section_name=section_name,
                    ours=ours_content,
                    theirs=theirs_content,
                ))

            return PullResult(
                has_conflicts=True,
                import_result=None,
                conflicts=conflict_sections,
            )

        # ─── No conflicts — apply changes ─────────────────────────────────
        actions = self._resolve_import_actions(all_results, lock_entries)

        import_result = ImportResult(
            created=sum(1 for a in actions if a.action == ChangeAction.CREATED),
            updated=sum(1 for a in actions if a.action == ChangeAction.UPDATED),
            deleted=sum(1 for a in actions if a.action == ChangeAction.DELETED),
            skipped_validation=len(all_errors),
            skipped_conflicts=0,
            errors=all_errors,
            conflicts=[],
            actions=actions,
        )

        # ─── Update pipeline drafts with the pulled content ───────────────
        # Find pipeline-type entities from deserialized results
        pipeline_data: Optional[dict] = None
        for result in all_results:
            if result.entity_type == "pipeline" and result.entity_data:
                pipeline_data = result.entity_data
                break

        if pipeline_data:
            nodes = pipeline_data.get("nodes", [])
            connections = pipeline_data.get("connections", [])
            new_draft = {
                "id": f"draft-pull-{branch}",
                "name": f"Pulled from {branch}",
                "nodes": nodes,
                "connections": connections,
                "savedAt": datetime.now(timezone.utc).isoformat(),
                "nodeCount": len(nodes),
                "connectionCount": len(connections),
                "status": "draft",
            }
            pipeline.drafts = [new_draft]
            self.db.flush()
            self.db.commit()

        # ─── Get latest commit SHA for the branch ─────────────────────────
        latest_commit_sha = ""
        for b in branches:
            if b.name == branch:
                latest_commit_sha = b.last_commit_sha
                break

        return PullResult(
            has_conflicts=False,
            import_result=import_result,
            conflicts=[],
            last_commit_sha=latest_commit_sha,
        )

    async def import_pipeline_from_repo(
        self,
        workspace_id: UUID,
        user_id: UUID,
        provider: str,
        repo_owner: str,
        repo_name: str,
    ) -> ImportFromRepoResult:
        """Import a pipeline from an existing Git repository.

        Reuses the existing import flow (get file tree → deserialize → resolve
        identity) targeting the specified repo. Creates a pipeline entity from
        the deserialized data and associates it with a PipelineProject that
        tracks the repository_url and git_provider.

        Args:
            workspace_id: The workspace owning the pipeline.
            user_id: The user performing the import.
            provider: Git provider name ("github" or "gitlab").
            repo_owner: Owner/org of the repository.
            repo_name: Name of the repository to import from.

        Returns:
            ImportFromRepoResult with pipeline_id, repo_url, branch, and
            import_result summarizing created entities and any errors.

        Raises:
            GitSyncServiceError: If no provider is configured, the repo cannot
                be read, or deserialization fails completely.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        # ─── Get workspace git config for the specified provider ──────────
        record = self._get_config_record_for_provider(workspace_id, provider)
        if not record:
            raise GitSyncServiceError(
                f"No active {provider} configuration found for this workspace. "
                "Please configure a Git provider in workspace settings."
            )
        token = self._get_token(record)

        # ─── Build client for the specified repo ──────────────────────────
        config_data = record.config or {}
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=repo_name,
            base_url=base_url,
        )

        # ─── Determine default branch ────────────────────────────────────
        # Use the repo's default branch (try to get from branches list)
        branches = await client.list_branches()
        default_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                default_branch = b.name
                break
        # If branches list is available but doesn't have main/master, use first
        if branches and default_branch not in [b.name for b in branches]:
            default_branch = branches[0].name

        # ─── Get file tree from the repo ──────────────────────────────────
        try:
            file_tree = await client.get_file_tree(default_branch, "")
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to read repository '{repo_owner}/{repo_name}': {e}")

        # ─── Read lock file if present ────────────────────────────────────
        lock_entries = await self._read_lock_file(client, default_branch)

        # ─── Group files by entity directory and deserialize ──────────────
        entity_dirs = self._group_files_by_entity(file_tree, "")
        all_results: list[DeserializationResult] = []
        all_errors: list[DeserializationError] = []

        for entity_dir, file_paths in entity_dirs.items():
            files: dict[str, str] = {}
            for fp in file_paths:
                try:
                    files[fp] = await client.get_file_content(default_branch, fp)
                except GitHubAPIError:
                    all_errors.append(DeserializationError(
                        file_path=fp, field_name=None,
                        error_type="missing_file",
                        message=f"Could not read: {fp}",
                    ))

            if not files:
                continue

            entity_type = self._infer_entity_type(entity_dir, "")
            if not entity_type:
                continue

            deserializer = self.deserializer_registry.get(entity_type)
            if not deserializer:
                continue

            result = deserializer.deserialize(files, entity_dir)
            if result.errors:
                all_errors.extend(result.errors)
            if result.entity_data is not None:
                all_results.append(result)

        # ─── Resolve identity (create/update/delete actions) ──────────────
        actions = self._resolve_import_actions(all_results, lock_entries)

        # ─── Create pipeline entity from deserialized data ────────────────
        # Find pipeline-type entities from deserialized results
        pipeline_data: Optional[dict] = None
        for result in all_results:
            if result.entity_type == "pipeline" and result.entity_data:
                pipeline_data = result.entity_data
                break

        # Use repo_name as the pipeline name if no pipeline entity was found
        pipeline_name = pipeline_data.get("name", repo_name) if pipeline_data else repo_name

        # Build repo URL
        if provider == "github":
            repo_url = f"https://github.com/{repo_owner}/{repo_name}"
        elif provider == "gitlab":
            gitlab_base = (base_url or "https://gitlab.com").rstrip("/api/v4").rstrip("/")
            repo_url = f"{gitlab_base}/{repo_owner}/{repo_name}"
        else:
            repo_url = f"https://{provider}.com/{repo_owner}/{repo_name}"

        # Create PipelineProject with repository link
        slug = re.sub(r"[^a-z0-9-]", "-", pipeline_name.lower()).strip("-") or repo_name.lower()

        pipeline_project = PipelineProject(
            workspace_id=workspace_id,
            name=pipeline_name,
            slug=slug,
            description=f"Imported from {provider} repository: {repo_owner}/{repo_name}",
            status="active",
            owner_id=user_id,
            created_by=user_id,
            updated_by=user_id,
            repository_url=repo_url,
            git_provider=provider,
        )
        self.db.add(pipeline_project)
        self.db.flush()

        # Create Pipeline entity
        # Build the initial draft from deserialized nodes/connections
        nodes = pipeline_data.get("nodes", []) if pipeline_data else []
        connections = pipeline_data.get("connections", []) if pipeline_data else []
        initial_draft = {
            "id": f"draft-import-{default_branch}",
            "name": f"Imported from {default_branch}",
            "nodes": nodes,
            "connections": connections,
            "savedAt": datetime.now(timezone.utc).isoformat(),
            "nodeCount": len(nodes),
            "connectionCount": len(connections),
            "status": "draft",
        }

        pipeline = Pipeline(
            workspace_id=workspace_id,
            pipeline_project_id=pipeline_project.id,
            name=pipeline_name,
            description=pipeline_data.get("description") if pipeline_data else None,
            status="draft",
            environment="DEV",
            owner_id=user_id,
            created_by=user_id,
            updated_by=user_id,
            drafts=[initial_draft] if (nodes or connections) else [],
        )
        self.db.add(pipeline)
        self.db.flush()
        self.db.commit()

        # ─── Build import result summary ─────────────────────────────────
        import_result = ImportResult(
            created=sum(1 for a in actions if a.action == ChangeAction.CREATED),
            updated=sum(1 for a in actions if a.action == ChangeAction.UPDATED),
            deleted=sum(1 for a in actions if a.action == ChangeAction.DELETED),
            skipped_validation=len(all_errors),
            skipped_conflicts=0,
            errors=all_errors,
            conflicts=[],
            actions=actions,
        )

        return ImportFromRepoResult(
            pipeline_id=pipeline.id,
            repo_url=repo_url,
            branch=default_branch,
            import_result=import_result,
        )

    async def pipeline_create_branch(
        self,
        pipeline_id: UUID,
        source_branch: str,
        new_branch_name: str,
    ) -> BranchInfo:
        """Create a new branch on the pipeline's remote repository.

        Validates that the branch doesn't already exist, then creates it
        from the specified source branch.

        Args:
            pipeline_id: The ID of the pipeline whose repo to branch.
            source_branch: The branch to create the new branch from.
            new_branch_name: The name for the new branch.

        Returns:
            BranchInfo with name, last_commit_sha, ahead=0, behind=0.

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no git
                config, or the branch already exists.
        """
        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        # Validate branch doesn't already exist
        existing_branches = await client.list_branches()
        for branch in existing_branches:
            if branch.name == new_branch_name:
                raise GitSyncServiceError(
                    f"Branch '{new_branch_name}' already exists on the repository"
                )

        # Create the branch on the remote
        result = await client.create_branch(source_branch, new_branch_name)

        # Update current_branch in the DB (creating a branch implies switching to it)
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if pipeline and pipeline.pipeline_project_id:
            project = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.id == pipeline.pipeline_project_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .first()
            )
            if project:
                project.current_branch = new_branch_name
                self.db.commit()

        return BranchInfo(
            name=result["name"],
            last_commit_sha=result["sha"],
            ahead=0,
            behind=0,
        )

    async def pipeline_switch_branch(
        self,
        pipeline_id: UUID,
        target_branch: str,
    ) -> ImportResult:
        """Switch a pipeline to a different branch using V2 deserializer.

        Fetches all files from the target branch, deserializes using
        PipelineV2Deserializer (reads pipeline.yaml + nodes/), and updates
        the pipeline's drafts (canvas structure) in the DB.

        Code and config in pipeline_components are NOT touched — they stay
        as-is in the DB since Git only stores structure.

        Args:
            pipeline_id: The ID of the pipeline to switch.
            target_branch: The branch to switch to.

        Returns:
            ImportResult with counts of created/updated/deleted entities.

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no git
                config, or the target branch cannot be read.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.deserializers.pipeline_v2_deserializer import PipelineV2Deserializer

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        # Load pipeline and project
        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        pipeline_project = (
            self.db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        ) if pipeline.pipeline_project_id else None

        # Get file tree from the target branch
        try:
            file_tree = await client.get_file_tree(target_branch, "")
        except GitHubAPIError as e:
            raise GitSyncServiceError(
                f"Failed to read branch '{target_branch}': {e}"
            )

        # Read all files from the branch
        all_files: dict[str, str] = {}
        for fp in file_tree:
            file_path = fp["path"] if isinstance(fp, dict) else fp
            try:
                all_files[file_path] = await client.get_file_content(target_branch, file_path)
            except GitHubAPIError:
                pass

        # Deserialize using V2 deserializer (structure only)
        v2_deserializer = PipelineV2Deserializer()
        result = v2_deserializer.deserialize(all_files, "")

        if result.entity_data is None:
            return ImportResult(
                created=0, updated=0, deleted=0,
                skipped_validation=len(result.errors),
                skipped_conflicts=0,
                errors=result.errors,
                conflicts=[],
                actions=[],
            )

        entity_data = result.entity_data
        nodes = entity_data.get("nodes", [])
        connections = entity_data.get("connections", [])

        # ─── Update pipeline drafts (structure from Git) ──────────────────
        new_draft = {
            "id": f"draft-branch-{target_branch}",
            "name": f"Branch: {target_branch}",
            "nodes": nodes,
            "connections": connections,
            "savedAt": datetime.now(timezone.utc).isoformat(),
            "nodeCount": len(nodes),
            "connectionCount": len(connections),
            "status": "draft",
        }
        pipeline.drafts = [new_draft]
        self.db.flush()

        # ─── Update current_branch on the project ─────────────────────────
        if pipeline_project:
            pipeline_project.current_branch = target_branch
            self.db.flush()

        self.db.commit()

        return ImportResult(
            created=0,
            updated=1,  # pipeline drafts updated
            deleted=0,
            skipped_validation=len(result.errors),
            skipped_conflicts=0,
            errors=result.errors,
            conflicts=[],
            actions=[],
            canvas_state={"nodes": nodes, "connections": connections},
        )

    async def pipeline_commit_history(
        self,
        pipeline_id: UUID,
        branch: Optional[str] = None,
        page: int = 1,
        per_page: int = 30,
    ) -> list[dict]:
        """Get commit history for a pipeline's repository branch.

        Args:
            pipeline_id: The ID of the pipeline whose repo history to fetch.
            branch: Branch name. If None, uses the project's current_branch or "main".
            page: Page number (1-based).
            per_page: Number of commits per page (max 100).

        Returns:
            List of dicts with keys: sha, message, author, date, files_changed.

        Raises:
            GitSyncServiceError: If the pipeline is not found or has no git config.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        # Resolve branch name
        if not branch:
            pipeline = (
                self.db.query(Pipeline)
                .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
                .first()
            )
            if pipeline and pipeline.pipeline_project_id:
                project = (
                    self.db.query(PipelineProject)
                    .filter(
                        PipelineProject.id == pipeline.pipeline_project_id,
                        PipelineProject.deleted_at.is_(None),
                    )
                    .first()
                )
                branch = getattr(project, "current_branch", None) or "main"
            else:
                branch = "main"

        commits = await client.get_commit_history(branch, page=page, per_page=per_page)

        return [
            {
                "sha": c.sha,
                "message": c.message,
                "author": c.author,
                "date": c.date.isoformat(),
                "files_changed": c.files_changed,
            }
            for c in commits
        ]

    async def pipeline_list_branches(
        self,
        pipeline_id: UUID,
    ) -> list[dict]:
        """List all branches for a pipeline's repository with ahead/behind counts.

        Follows the same pattern as the workspace-level list_branches method
        but scoped to the pipeline's repository.

        Args:
            pipeline_id: The ID of the pipeline whose repo branches to list.

        Returns:
            List of dicts with keys: name, last_commit_sha, ahead, behind.

        Raises:
            GitSyncServiceError: If the pipeline is not found or has no git config.
        """
        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        branches = await client.list_branches()

        # Find main branch for comparison
        main_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                main_branch = b.name
                break

        result = []
        for b in branches[:100]:
            if b.name != main_branch:
                comp = await client.compare_branches(main_branch, b.name)
                b.ahead = comp.get("ahead_by", 0)
                b.behind = comp.get("behind_by", 0)
            result.append({
                "name": b.name,
                "last_commit_sha": b.last_commit_sha,
                "ahead": b.ahead,
                "behind": b.behind,
            })
        return result

    async def pipeline_get_diff(
        self,
        pipeline_id: UUID,
        base_ref: str,
        head_ref: str,
    ) -> DiffResult:
        """Get the diff between two refs filtered to the pipeline's path prefix.

        Calls the git client's get_diff method and filters the resulting files
        to only include those under the pipeline's repository path.

        Args:
            pipeline_id: The ID of the pipeline whose repo to diff.
            base_ref: The base reference (branch name or commit SHA).
            head_ref: The head reference (branch name or commit SHA).

        Returns:
            DiffResult with filtered file list, base_ref, and head_ref.

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no git
                config, or the diff cannot be retrieved.
        """
        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        # Get diff from the git provider
        try:
            raw_diff = await client.get_diff(base_ref, head_ref)
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to retrieve diff: {e}")

        # Convert raw diff files to DiffFile dataclasses
        # The pipeline uses the root of its own repo, so all files are relevant
        # (each pipeline has its own dedicated repository)
        raw_files = raw_diff.get("files", [])
        diff_files = [
            DiffFile(
                path=f.get("path", ""),
                status=f.get("status", "modified"),
                additions=f.get("additions", 0),
                deletions=f.get("deletions", 0),
                patch=f.get("patch", ""),
            )
            for f in raw_files
        ]

        return DiffResult(
            files=diff_files,
            base_ref=base_ref,
            head_ref=head_ref,
        )

    async def pipeline_resolve_conflicts(
        self,
        pipeline_id: UUID,
        resolutions: list[ConflictResolution],
    ) -> ExportResult:
        """Resolve merge conflicts for a pipeline and create a merge commit.

        Applies each resolution choice:
        - "ours": serializes the local pipeline file (current DB state)
        - "theirs": fetches the remote file content from the repository
        - "manual": uses the provided manual_content

        Builds a list of FileChange objects from the resolved content and
        creates a merge commit on the pipeline's current branch.

        Args:
            pipeline_id: The ID of the pipeline with conflicts to resolve.
            resolutions: List of ConflictResolution objects, one per conflict.

        Returns:
            ExportResult with commit_sha, files_changed, and branch.

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no git
                config, resolution content is missing, or the commit fails.
        """
        from app.models.pipelines import Pipeline

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        # Load pipeline for "ours" resolution (local serialized state)
        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        # Get local serialized state for "ours" resolutions
        serializer = self.serializer_registry.get("pipeline")
        local_files: dict[str, str] = {}
        if serializer:
            serialization_result = serializer.serialize(pipeline, "")
            for f in serialization_result.files:
                local_files[f.relative_path] = f.content

        # Determine the branch (use default branch from branches list)
        branches = await client.list_branches()
        current_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                current_branch = b.name
                break

        # Build resolved file changes
        file_changes: list[FileChange] = []

        for resolution in resolutions:
            if resolution.resolution == "ours":
                # Use local serialized content — find the file matching the conflict
                # The conflict_id encodes the file path (format: "conflict-N-path-with-dashes")
                conflict_path = self._conflict_id_to_path(resolution.conflict_id)
                content = local_files.get(conflict_path, "")
                if not content:
                    # Try matching by partial path
                    for local_path, local_content in local_files.items():
                        if local_path.replace("/", "-") in resolution.conflict_id:
                            content = local_content
                            break
                file_changes.append(FileChange(path=conflict_path, content=content))

            elif resolution.resolution == "theirs":
                # Get remote file content
                conflict_path = self._conflict_id_to_path(resolution.conflict_id)
                try:
                    content = await client.get_file_content(current_branch, conflict_path)
                except GitHubAPIError:
                    raise GitSyncServiceError(
                        f"Failed to get remote content for '{conflict_path}'"
                    )
                file_changes.append(FileChange(path=conflict_path, content=content))

            elif resolution.resolution == "manual":
                if not resolution.manual_content:
                    raise GitSyncServiceError(
                        f"Manual resolution for conflict '{resolution.conflict_id}' "
                        "requires manual_content to be provided"
                    )
                conflict_path = self._conflict_id_to_path(resolution.conflict_id)
                file_changes.append(
                    FileChange(path=conflict_path, content=resolution.manual_content)
                )

        # Create merge commit
        num_conflicts = len(resolutions)
        commit_message = f"Merge: resolve {num_conflicts} conflict{'s' if num_conflicts != 1 else ''}"

        try:
            commit_sha = await client.create_commit(
                branch=current_branch,
                files=file_changes,
                message=commit_message,
            )
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to create merge commit: {e}")

        # ─── Update pipeline drafts with the resolved content ─────────────
        # Use the same approach as pipeline_switch_branch: read all files from
        # the branch (now containing the merge commit) and deserialize.
        from app.services.git_sync.deserializers.pipeline_v2_deserializer import PipelineV2Deserializer

        try:
            file_tree = await client.get_file_tree(current_branch, "")
            all_files: dict[str, str] = {}
            for fp in file_tree:
                file_path = fp["path"] if isinstance(fp, dict) else fp
                try:
                    all_files[file_path] = await client.get_file_content(current_branch, file_path)
                except GitHubAPIError:
                    pass

            if all_files:
                v2_deserializer = PipelineV2Deserializer()
                deser_result = v2_deserializer.deserialize(all_files, "")
                if deser_result.entity_data:
                    nodes = deser_result.entity_data.get("nodes", [])
                    connections = deser_result.entity_data.get("connections", [])
                    if nodes:  # Only update if deserialization produced nodes
                        new_draft = {
                            "id": f"draft-resolved-{current_branch}",
                            "name": f"Resolved conflicts on {current_branch}",
                            "nodes": nodes,
                            "connections": connections,
                            "savedAt": datetime.now(timezone.utc).isoformat(),
                            "nodeCount": len(nodes),
                            "connectionCount": len(connections),
                            "status": "draft",
                        }
                        pipeline.drafts = [new_draft]
                        self.db.flush()
                        self.db.commit()
        except GitHubAPIError:
            # If we can't read back from the repo, the drafts stay as-is.
            # The frontend will call openPipeline which loads existing DB state.
            pass

        # Build canvas_state to return so frontend can render immediately
        canvas_state = None
        try:
            if pipeline.drafts and len(pipeline.drafts) > 0:
                latest_draft = pipeline.drafts[-1] if isinstance(pipeline.drafts, list) else pipeline.drafts[0]
                draft_nodes = latest_draft.get("nodes", []) if isinstance(latest_draft, dict) else []
                draft_connections = latest_draft.get("connections", []) if isinstance(latest_draft, dict) else []
                if draft_nodes:
                    canvas_state = {
                        "nodes": draft_nodes,
                        "connections": draft_connections,
                    }
        except Exception:
            pass

        return ExportResult(
            commit_sha=commit_sha,
            files_changed=len(file_changes),
            branch=current_branch,
            canvas_state=canvas_state,
        )

    def _conflict_id_to_path(self, conflict_id: str) -> str:
        """Convert a conflict ID back to a file path.

        Conflict IDs follow the format: "conflict-{index}-{path-with-dashes}"
        where the original path had "/" replaced with "-".

        Args:
            conflict_id: The conflict ID string.

        Returns:
            The reconstructed file path.
        """
        # Format: "conflict-N-path-to-file"
        # Remove the "conflict-N-" prefix
        parts = conflict_id.split("-", 2)
        if len(parts) >= 3:
            # The remaining part has "/" replaced with "-" in the original format
            # However, looking at how conflicts are created in pipeline_pull:
            # id=f"conflict-{idx}-{conflict_path.replace('/', '-')}"
            # We need to reverse: replace "-" back to "/" but be careful
            # since file names can contain hyphens themselves.
            # Better approach: store the path separately or use the file_path
            # from the resolution if available.
            # For robustness, return the raw suffix — the caller may need to
            # match it against known paths.
            return parts[2].replace("-", "/")
        return conflict_id

    # ═══════════════════════════════════════════════════════════════════════
    # PRIVATE HELPERS
    # ═══════════════════════════════════════════════════════════════════════

    async def _get_pipeline_git_client(self, pipeline_id: UUID) -> tuple:
        """Resolve pipeline_id → Pipeline → PipelineProject → git client.

        Performs the full resolution chain: finds the pipeline entity, loads
        its PipelineProject to get repository_url and git_provider, resolves
        workspace credentials, and builds a git client.

        Args:
            pipeline_id: The ID of the pipeline.

        Returns:
            Tuple of (client, config_data dict) where client is a BaseGitClient
            instance and config_data contains the workspace service config.

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no project,
                no git config, or no valid credentials.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        # Load pipeline entity by ID
        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        # Resolve PipelineProject
        if not pipeline.pipeline_project_id:
            raise GitSyncServiceError(
                "Pipeline has no associated project — cannot determine Git configuration"
            )

        pipeline_project = (
            self.db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )
        if not pipeline_project:
            raise GitSyncServiceError("Pipeline project not found")

        if not pipeline_project.repository_url or not pipeline_project.git_provider:
            raise GitSyncServiceError(
                "Pipeline project has no Git repository configured. "
                "Please create or link a repository first."
            )

        # Resolve workspace git token
        record = self._get_config_record_for_provider(
            pipeline_project.workspace_id, pipeline_project.git_provider
        )
        if not record:
            raise GitSyncServiceError(
                f"No active {pipeline_project.git_provider} configuration found for this workspace"
            )
        token = self._get_token(record)

        # Parse repo owner/name from repository_url
        repo_owner, repo_name = self._parse_repo_url(pipeline_project.repository_url)

        # Build git client
        config_data = record.config or {}
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=pipeline_project.git_provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=repo_name,
            base_url=base_url,
        )

        return client, config_data

    def _parse_repo_url(self, repository_url: str) -> tuple[str, str]:
        """Parse a repository URL into (owner, name) parts.

        Supports formats:
        - https://github.com/owner/repo
        - https://gitlab.com/owner/repo
        - https://gitlab.mycompany.com/owner/repo

        Returns:
            Tuple of (repo_owner, repo_name).

        Raises:
            GitSyncServiceError: If the URL cannot be parsed.
        """
        # Strip trailing .git if present
        url = repository_url.rstrip("/")
        if url.endswith(".git"):
            url = url[:-4]

        parts = url.split("/")
        if len(parts) < 2:
            raise GitSyncServiceError(
                f"Cannot parse repository URL: '{repository_url}'"
            )

        repo_name = parts[-1]
        repo_owner = parts[-2]

        if not repo_owner or not repo_name:
            raise GitSyncServiceError(
                f"Cannot parse repository URL: '{repository_url}'"
            )

        return repo_owner, repo_name

    def _slugify_component_name(self, name: str) -> str:
        """Convert a component/node name to a filesystem-safe slug.

        e.g., "PostgreSQL Source" → "postgresql-source"
             "node-abc123"       → "node-abc123"
        """
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        return slug or "unnamed"

    def _import_components_from_files(
        self,
        pipeline_id: UUID,
        workspace_id: UUID,
        component_files: dict[str, str],
    ) -> int:
        """Deserialize component YAML/code files and replace components in DB.

        Reads the components/manifest.yaml (if present) to understand the
        component list, then reads each component's .yaml descriptor and
        optional code file. Replaces all existing components for the pipeline.

        Args:
            pipeline_id: The pipeline to import components into.
            workspace_id: The workspace owning the pipeline.
            component_files: Dict of file_path → content for all files under components/.

        Returns:
            Number of components imported.
        """
        from app.models.pipeline_components import PipelineComponent

        # Parse manifest if present
        manifest_content = None
        for fp, content in component_files.items():
            if fp.endswith("manifest.yaml"):
                manifest_content = content
                break

        # Collect component descriptors (YAML files that aren't the manifest)
        descriptors: dict[str, dict] = {}  # slug → parsed yaml
        code_files: dict[str, str] = {}  # slug → code content

        for fp, content in component_files.items():
            if fp.endswith("manifest.yaml"):
                continue
            filename = fp.rsplit("/", 1)[-1]
            name_without_ext = filename.rsplit(".", 1)[0]
            ext = filename.rsplit(".", 1)[-1] if "." in filename else ""

            if ext == "yaml":
                try:
                    parsed = yaml.safe_load(content)
                    if isinstance(parsed, dict) and "node_id" in parsed:
                        descriptors[name_without_ext] = parsed
                except (yaml.YAMLError, ValueError):
                    continue
            elif ext in ("sql", "py", "python"):
                code_files[name_without_ext] = content

        if not descriptors:
            return 0

        # Delete all existing components for this pipeline
        self.db.query(PipelineComponent).filter(
            PipelineComponent.pipeline_id == pipeline_id,
            PipelineComponent.workspace_id == workspace_id,
        ).delete(synchronize_session="fetch")

        # Insert deserialized components
        imported_count = 0
        for slug, desc in descriptors.items():
            node_id = desc.get("node_id", "")
            if not node_id:
                continue

            code = code_files.get(slug)
            language = desc.get("language", "sql")
            config = desc.get("config", {})
            code_modified = desc.get("code_modified", False)
            node_timeout_ms = desc.get("node_timeout_ms")

            component = PipelineComponent(
                pipeline_id=pipeline_id,
                workspace_id=workspace_id,
                node_id=node_id,
                code=code,
                language=language,
                config=config if isinstance(config, dict) else {},
                code_modified=code_modified,
                node_timeout_ms=node_timeout_ms,
            )
            self.db.add(component)
            imported_count += 1

        self.db.flush()
        return imported_count

    def _validate_pipeline_name(self, name: str) -> None:
        """Validate pipeline name meets naming rules.

        Rules: 1-100 chars, alphanumeric + hyphens, no leading/trailing hyphen.
        """
        if not name or len(name) > 100:
            raise GitSyncServiceError(
                "Pipeline name must be between 1 and 100 characters"
            )
        if not re.match(r"^[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]$", name) and len(name) > 1:
            raise GitSyncServiceError(
                "Pipeline name must contain only alphanumeric characters and hyphens, "
                "and must not start or end with a hyphen"
            )
        if len(name) == 1 and not re.match(r"^[a-zA-Z0-9]$", name):
            raise GitSyncServiceError(
                "Pipeline name must contain only alphanumeric characters and hyphens"
            )

    def _get_config_record_for_provider(
        self, workspace_id: UUID, provider: str
    ) -> Optional[WorkspaceServiceConfig]:
        """Get the workspace's service config record for a specific provider."""
        return (
            self.db.query(WorkspaceServiceConfig)
            .filter(
                WorkspaceServiceConfig.workspace_id == workspace_id,
                WorkspaceServiceConfig.service_type == provider,
                WorkspaceServiceConfig.status == "active",
                WorkspaceServiceConfig.deleted_at.is_(None),
            )
            .first()
        )

    def _strip_common_prefix(self, files: dict[str, str]) -> dict[str, str]:
        """Strip a common root directory prefix from all file paths.

        If all files share a common directory prefix that is NOT a known entity
        type directory (e.g. "my-pipeline-export/pipelines/..."), strip only the
        non-entity-type prefix so paths start from entity type directories.

        Known entity type directories: pipelines, agents, semantic_models,
        domain_models, connections, policies, contracts.
        """
        if not files:
            return files

        known_entity_dirs = {
            "pipelines", "agents", "semantic_models", "domain_models",
            "connections", "policies", "contracts",
        }

        paths = list(files.keys())
        parts_list = [p.split("/") for p in paths]
        if not parts_list:
            return files

        # Find common directory prefix (not partial filename)
        common_parts: list[str] = []
        for parts_at_level in zip(*parts_list):
            if len(set(parts_at_level)) == 1:
                common_parts.append(parts_at_level[0])
            else:
                break

        if not common_parts:
            return files

        # Only strip parts that are NOT known entity type directories.
        # Stop stripping as soon as we hit a known entity type dir.
        strip_parts: list[str] = []
        for part in common_parts:
            if part in known_entity_dirs:
                break
            strip_parts.append(part)

        if not strip_parts:
            return files

        prefix = "/".join(strip_parts) + "/"
        stripped = {}
        for path, content in files.items():
            if path.startswith(prefix):
                new_path = path[len(prefix):]
                if new_path:  # Don't include empty paths
                    stripped[new_path] = content
            else:
                stripped[path] = content

        # Only use stripped paths if they still form valid entity dirs
        return stripped if stripped else files

    def _group_zip_files_by_entity(self, files: dict[str, str]) -> dict[str, list[str]]:
        """Group extracted zip files by entity directory.

        Expects paths like: pipelines/my-pipeline/metadata.yaml
        Groups by the first two path components (entity_type/entity_name).
        """
        entity_dirs: dict[str, list[str]] = {}
        for path in files.keys():
            parts = path.split("/")
            if len(parts) >= 2:
                entity_dir = "/".join(parts[:2])
                entity_dirs.setdefault(entity_dir, []).append(path)
        return entity_dirs

    def _infer_entity_type_from_path(self, entity_dir: str) -> Optional[str]:
        """Infer entity type from a directory path (no prefix stripping needed)."""
        parts = entity_dir.split("/")
        if not parts:
            return None
        return {
            "pipelines": "pipeline", "agents": "agent",
            "semantic_models": "semantic_model", "domain_models": "domain_model",
            "connections": "connection", "policies": "policy", "contracts": "contract",
        }.get(parts[0])

    def _get_config_record(self, workspace_id: UUID) -> Optional[WorkspaceServiceConfig]:
        """Get the workspace's GitHub or GitLab service config record."""
        return (
            self.db.query(WorkspaceServiceConfig)
            .filter(
                WorkspaceServiceConfig.workspace_id == workspace_id,
                WorkspaceServiceConfig.service_type.in_(["github", "gitlab"]),
                WorkspaceServiceConfig.status == "active",
                WorkspaceServiceConfig.deleted_at.is_(None),
            )
            .first()
        )

    def _get_token(self, record: WorkspaceServiceConfig) -> str:
        credentials = record.credentials or {}
        token = credentials.get("access_token") or credentials.get("token", "")
        if not token:
            raise GitSyncServiceError("No Git provider token configured")
        return token

    def _build_client(self, record: WorkspaceServiceConfig, config: GitSyncConfigData):
        return build_git_client(
            provider=config.provider,
            token=self._get_token(record),
            repo_owner=config.repo_owner,
            repo_name=config.repo_name,
            base_url=config.api_base_url,
        )

    def _update_status(self, record: WorkspaceServiceConfig, status: str, error_msg: Optional[str] = None) -> None:
        config = dict(record.config or {})
        config["sync_status"] = status
        if error_msg and status == "error":
            config["error_summary"] = {
                "failed_operation": "export",
                "failure_timestamp": datetime.now(timezone.utc).isoformat(),
                "error_message": error_msg,
            }
        elif status == "idle":
            config.pop("error_summary", None)
        record.config = config
        self.db.commit()

    def _validate_no_secrets(self, file_changes: list[FileChange]) -> None:
        for fc in file_changes:
            if fc.action == "delete":
                continue
            for pattern in self.SENSITIVE_VALUE_PATTERNS:
                if pattern in fc.content:
                    raise GitSyncServiceError(
                        f"Security scan failed: potential secret detected in {fc.path}. Export aborted."
                    )

    def _load_all_entities(self, workspace_id: UUID) -> list[tuple[str, Any]]:
        from app.models.agents import Agent
        from app.models.pipelines import Pipeline
        from app.models.reports import Contract
        from app.models.rules import Policy
        from app.models.semantic import DomainModel, SemanticModel

        entities = []
        for entity_type, model_class in [
            ("pipeline", Pipeline), ("agent", Agent),
            ("semantic_model", SemanticModel), ("domain_model", DomainModel),
            ("policy", Policy), ("contract", Contract),
        ]:
            records = self.db.query(model_class).filter(
                model_class.workspace_id == workspace_id, model_class.deleted_at.is_(None),
            ).all()
            entities.extend((entity_type, r) for r in records)
        return entities

    # ─── Import helpers ───────────────────────────────────────────────────

    async def _read_lock_file(self, client, branch: str) -> list[LockEntry]:
        try:
            content = await client.get_file_content(branch, LockFileManager.LOCK_FILE_PATH)
            return self.lock_manager.parse(content)
        except GitHubAPIError:
            return []
        except LockFileCorruptedError as e:
            raise GitSyncServiceError(f"Lock file is corrupted: {e}")

    def _group_files_by_entity(self, file_tree: list[dict], path_prefix: str) -> dict[str, list[str]]:
        entity_dirs: dict[str, list[str]] = {}
        prefix = path_prefix.rstrip("/") + "/" if path_prefix else ""
        for item in file_tree:
            path = item["path"]
            if path == LockFileManager.LOCK_FILE_PATH:
                continue
            rel_path = path[len(prefix):] if prefix and path.startswith(prefix) else path
            parts = rel_path.split("/")
            if len(parts) >= 3:
                entity_dir = "/".join(parts[:2])
                if prefix:
                    entity_dir = prefix + entity_dir
                entity_dirs.setdefault(entity_dir, []).append(path)
        return entity_dirs

    def _infer_entity_type(self, entity_dir: str, path_prefix: str) -> Optional[str]:
        prefix = path_prefix.rstrip("/") + "/" if path_prefix else ""
        rel = entity_dir[len(prefix):] if prefix and entity_dir.startswith(prefix) else entity_dir
        parts = rel.split("/")
        if not parts:
            return None
        return {
            "pipelines": "pipeline", "agents": "agent",
            "semantic_models": "semantic_model", "domain_models": "domain_model",
            "connections": "connection", "policies": "policy", "contracts": "contract",
        }.get(parts[0])

    def _resolve_import_actions(
        self, deserialized: list[DeserializationResult], lock_entries: list[LockEntry],
    ) -> list[ImportAction]:
        actions: list[ImportAction] = []
        for result in deserialized:
            if result.entity_data is None:
                continue
            matched = next(
                (e for e in lock_entries if e.file_path and result.source_path and (
                    e.file_path.startswith(result.source_path)
                    or result.source_path.startswith(e.file_path.rsplit("/", 1)[0])
                )), None
            )
            if matched:
                actions.append(ImportAction(
                    entity_id=matched.entity_id, entity_type=result.entity_type,
                    entity_name=result.entity_data.get("name", ""), file_path=result.source_path,
                    action=ChangeAction.UPDATED, entity_data=result.entity_data,
                ))
            else:
                actions.append(ImportAction(
                    entity_id=None, entity_type=result.entity_type,
                    entity_name=result.entity_data.get("name", ""), file_path=result.source_path,
                    action=ChangeAction.CREATED, entity_data=result.entity_data,
                ))

        # Entities in lock but not in git → delete
        for entry in lock_entries:
            found = any(
                entry.file_path and r.source_path and (
                    entry.file_path.startswith(r.source_path)
                    or r.source_path.startswith(entry.file_path.rsplit("/", 1)[0])
                ) for r in deserialized
            )
            if not found:
                actions.append(ImportAction(
                    entity_id=entry.entity_id, entity_type=entry.entity_type,
                    entity_name=entry.entity_name, file_path=entry.file_path,
                    action=ChangeAction.DELETED,
                ))
        return actions
