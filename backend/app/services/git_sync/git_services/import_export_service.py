"""
ImportExportService — Handles repo creation, import from repo, and import from zip.
"""

import io
import re
import zipfile
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from app.services.git_sync.git_services._base import GitServiceBase, GitSyncServiceError
from app.services.git_sync.clients.factory import build_git_client
from app.services.git_sync.clients.github_client import FileChange, GitHubAPIError
from app.services.git_sync.models import (
    ChangeAction,
    CreateRepoResult,
    DeserializationError,
    DeserializationResult,
    ImportAction,
    ImportFromRepoResult,
    ImportFromZipResult,
    ImportResult,
    LockEntry,
)
from app.services.git_sync.utils.lock_file import LockFileManager
from app.services.resource_permission_service import ResourcePermissionService


class ImportExportService(GitServiceBase):
    """Handles pipeline repository creation, import from repo, and import from zip."""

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
        """Create a new Git repository + pipeline entity + initial export."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer

        self._validate_pipeline_name(name)

        record = self._get_config_record_for_provider(workspace_id, provider)
        if not record:
            raise GitSyncServiceError(
                f"No active {provider} configuration found for this workspace."
            )

        token = self._get_token(record)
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
            provider=provider, token=token,
            repo_owner=repo_owner, repo_name=name, base_url=base_url,
        )

        # Check if repo already exists
        repo_exists = await client.check_repo_exists(name)
        if repo_exists:
            raise GitSyncServiceError(f"Repository '{name}' already exists on {provider}")

        # Create repo
        try:
            repo_info = await client.create_repository(name, description=f"Pipeline: {name}", private=True)
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to create repository: {e}")
        repo_url = repo_info["url"]
        default_branch = repo_info.get("default_branch", "main")
        full_name = repo_info.get("full_name", "")

        # Rebuild client with actual owner
        if full_name and "/" in full_name:
            actual_owner, actual_name = full_name.split("/", 1)
            client = build_git_client(
                provider=provider, token=token,
                repo_owner=actual_owner, repo_name=actual_name, base_url=base_url,
            )
            if not repo_url:
                repo_url = f"https://github.com/{full_name}"

        # Create or resolve PipelineProject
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
            # Check if a project already exists for this repo URL (normalized)
            existing_project = None
            if repo_url:
                normalized_url = repo_url.rstrip("/").removesuffix(".git")
                candidates = (
                    self.db.query(PipelineProject)
                    .filter(
                        PipelineProject.workspace_id == workspace_id,
                        PipelineProject.deleted_at.is_(None),
                    )
                    .all()
                )
                for p in candidates:
                    if p.repository_url:
                        if p.repository_url.rstrip("/").removesuffix(".git") == normalized_url:
                            existing_project = p
                            break

            # Also check by slug/name
            if not existing_project:
                slug_check = name.lower().replace(" ", "-")
                existing_project = (
                    self.db.query(PipelineProject)
                    .filter(
                        PipelineProject.workspace_id == workspace_id,
                        PipelineProject.slug == slug_check,
                        PipelineProject.deleted_at.is_(None),
                    )
                    .first()
                )

            if existing_project:
                pipeline_project = existing_project
            else:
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

        # Create Pipeline entity — but only if one with the same name doesn't exist
        existing_pipeline = (
            self.db.query(Pipeline)
            .filter(
                Pipeline.pipeline_project_id == pipeline_project.id,
                Pipeline.workspace_id == workspace_id,
                Pipeline.name == name,
                Pipeline.deleted_at.is_(None),
            )
            .first()
        )

        initial_draft = {
            "id": "draft-initial",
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

        if existing_pipeline:
            pipeline = existing_pipeline
            # Ensure it has an initial draft with Start node if drafts are empty
            if not pipeline.drafts or len(pipeline.drafts) == 0:
                pipeline.drafts = [initial_draft]
                self.db.flush()
        else:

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

        # Update PipelineProject with repo info
        pipeline_project.repository_url = repo_url
        pipeline_project.git_provider = provider
        self.db.flush()

        # Initial export
        serializer_instance = PipelineSerializer()
        serialization_result = serializer_instance.serialize(pipeline, "")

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

        file_changes: list[FileChange] = []
        for f in serialization_result.files:
            file_changes.append(FileChange(path=f.relative_path, content=f.content))
        file_changes.append(FileChange(path=LockFileManager.LOCK_FILE_PATH, content=lock_content))

        # Generate project manifest
        from app.services.git_sync.utils.project_manifest import (
            PROJECT_MANIFEST_PATH,
            generate_project_manifest,
        )
        manifest_content = generate_project_manifest(
            project_id=pipeline_project.id,
            project_name=pipeline_project.name,
            workspace_id=pipeline_project.workspace_id,
            pipelines=[{
                "id": pipeline.id,
                "slug": serialization_result.entity_slug,
                "name": name,
                "path": f"pipelines/{serialization_result.entity_slug}",
            }],
        )
        file_changes.append(FileChange(path=PROJECT_MANIFEST_PATH, content=manifest_content))

        self._validate_no_secrets(file_changes)

        commit_message = f"Initial pipeline scaffold: {name}"
        try:
            commit_sha = await client.create_initial_commit(
                branch=default_branch, files=file_changes, message=commit_message,
            )
        except (GitHubAPIError, AttributeError):
            try:
                commit_sha = await client.create_commit(
                    branch=default_branch, files=file_changes, message=commit_message,
                )
            except GitHubAPIError as e:
                self.db.commit()
                raise GitSyncServiceError(
                    f"Repository created but initial commit failed: {e}."
                )

        # Grant resource permissions: owner on project, editor on pipeline
        perm_service = ResourcePermissionService(self.db)
        perm_service.grant_owner(
            workspace_id=workspace_id,
            user_id=user_id,
            resource_type="pipeline_project",
            resource_id=pipeline_project.id,
            granted_by=user_id,
        )
        perm_service.grant_editor(
            workspace_id=workspace_id,
            user_id=user_id,
            resource_type="pipeline",
            resource_id=pipeline.id,
            granted_by=user_id,
        )

        self.db.commit()

        return CreateRepoResult(
            pipeline_id=pipeline.id,
            repo_url=repo_url,
            default_branch=default_branch,
            initial_commit_sha=commit_sha,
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

        Reads the .dataagentx/project.yaml manifest to preserve original
        project_id and pipeline IDs, ensuring consistent identity across
        systems. Falls back to generating new UUIDs if the manifest is
        missing or malformed.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.utils.project_manifest import (
            PROJECT_MANIFEST_PATH,
            parse_project_manifest,
        )

        record = self._get_config_record_for_provider(workspace_id, provider)
        if not record:
            raise GitSyncServiceError(
                f"No active {provider} configuration found for this workspace."
            )
        token = self._get_token(record)
        config_data = record.config or {}
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=provider, token=token,
            repo_owner=repo_owner, repo_name=repo_name, base_url=base_url,
        )

        # Determine default branch
        branches = await client.list_branches()
        default_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                default_branch = b.name
                break
        if branches and default_branch not in [b.name for b in branches]:
            default_branch = branches[0].name

        # Get file tree
        try:
            file_tree = await client.get_file_tree(default_branch, "")
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to read repository '{repo_owner}/{repo_name}': {e}")

        # ── Read project manifest to preserve IDs ─────────────────────────
        manifest: dict | None = None
        try:
            manifest_content = await client.get_file_content(default_branch, PROJECT_MANIFEST_PATH)
            manifest = parse_project_manifest(manifest_content)
        except (GitHubAPIError, Exception):
            # Manifest may not exist in older repos — continue without it
            pass

        # Build a lookup: pipeline slug → manifest pipeline entry (with original ID)
        manifest_pipeline_lookup: dict[str, dict] = {}
        manifest_project_id: UUID | None = None
        manifest_project_name: str | None = None

        if manifest:
            # Parse project_id from manifest
            raw_project_id = manifest.get("project_id")
            if raw_project_id:
                try:
                    manifest_project_id = UUID(str(raw_project_id))
                except (ValueError, TypeError):
                    pass
            manifest_project_name = manifest.get("project_name")

            # Build slug → pipeline entry lookup
            for p_entry in manifest.get("pipelines", []):
                if not isinstance(p_entry, dict):
                    continue
                slug = p_entry.get("slug", "")
                if slug:
                    manifest_pipeline_lookup[slug] = p_entry
                # Also index by path for fallback matching
                path = p_entry.get("path", "")
                if path:
                    manifest_pipeline_lookup[path] = p_entry

        # Read lock file
        lock_entries = await self._read_lock_file(client, default_branch)

        # Deserialize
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

        # Resolve actions
        actions = self._resolve_import_actions(all_results, lock_entries)

        # Collect ALL pipeline results from deserialization
        pipeline_results: list[dict] = []
        for result in all_results:
            if result.entity_type == "pipeline" and result.entity_data:
                pipeline_results.append(result.entity_data)

        # Derive project name: manifest > first pipeline > repo name
        pipeline_name = (
            manifest_project_name
            or (pipeline_results[0].get("name", repo_name) if pipeline_results else repo_name)
        )

        # Build repo URL
        if provider == "github":
            repo_url = f"https://github.com/{repo_owner}/{repo_name}"
        elif provider == "gitlab":
            gitlab_base = (base_url or "https://gitlab.com").rstrip("/api/v4").rstrip("/")
            repo_url = f"{gitlab_base}/{repo_owner}/{repo_name}"
        else:
            repo_url = f"https://{provider}.com/{repo_owner}/{repo_name}"

        # ── Resolve or create PipelineProject ─────────────────────────────
        # Priority: 1) Existing by manifest project_id (globally unique — cross-workspace),
        #           2) Existing project by repo URL in same workspace,
        #           3) Create new with manifest project_id,
        #           4) Create new with generated ID
        #
        # IMPORTANT: We strongly prefer reusing existing projects/pipelines.
        # The manifest project_id is the authoritative identity — it can match
        # across workspaces because the project.yaml is the source of truth.
        existing_project = None

        # First: try manifest project_id (strongest match — scoped to current workspace)
        if manifest_project_id:
            existing_project = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.id == manifest_project_id,
                    PipelineProject.workspace_id == workspace_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .first()
            )
            # Also check soft-deleted with same ID in same workspace
            if not existing_project:
                soft_deleted_project = (
                    self.db.query(PipelineProject)
                    .filter(
                        PipelineProject.id == manifest_project_id,
                        PipelineProject.workspace_id == workspace_id,
                    )
                    .first()
                )
                if soft_deleted_project and soft_deleted_project.deleted_at is not None:
                    soft_deleted_project.deleted_at = None
                    soft_deleted_project.name = pipeline_name
                    soft_deleted_project.repository_url = repo_url
                    soft_deleted_project.git_provider = provider
                    soft_deleted_project.status = "active"
                    soft_deleted_project.updated_by = user_id
                    self.db.flush()
                    existing_project = soft_deleted_project

        # Second: try matching by repo URL (normalized — strip trailing slashes/.git)
        if not existing_project:
            normalized_url = repo_url.rstrip("/").removesuffix(".git")
            all_projects = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.workspace_id == workspace_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .all()
            )
            # Find by normalized URL comparison
            for p in all_projects:
                if p.repository_url:
                    p_normalized = p.repository_url.rstrip("/").removesuffix(".git")
                    if p_normalized == normalized_url:
                        existing_project = p
                        break

        if existing_project:
            pipeline_project = existing_project
            # Update repo URL if it changed (e.g., fork scenario)
            if pipeline_project.repository_url != repo_url:
                pipeline_project.repository_url = repo_url
                pipeline_project.git_provider = provider
        else:
            slug = re.sub(r"[^a-z0-9-]", "-", pipeline_name.lower()).strip("-") or repo_name.lower()
            project_kwargs: dict = {
                "workspace_id": workspace_id,
                "name": pipeline_name,
                "slug": slug,
                "description": f"Imported from {provider}: {repo_owner}/{repo_name}",
                "status": "active",
                "owner_id": user_id,
                "created_by": user_id,
                "updated_by": user_id,
                "repository_url": repo_url,
                "git_provider": provider,
            }
            # Use the original project_id from manifest if available
            if manifest_project_id:
                # Verify no record exists with this PK at all (any workspace)
                pk_conflict = (
                    self.db.query(PipelineProject)
                    .filter(PipelineProject.id == manifest_project_id)
                    .first()
                )
                if pk_conflict:
                    # Reuse existing project regardless of workspace
                    pipeline_project = pk_conflict
                    pipeline_project.deleted_at = None
                    pipeline_project.repository_url = repo_url
                    pipeline_project.git_provider = provider
                    pipeline_project.status = "active"
                    self.db.flush()
                else:
                    project_kwargs["id"] = manifest_project_id
                    pipeline_project = PipelineProject(**project_kwargs)
                    self.db.add(pipeline_project)
                    self.db.flush()
            else:
                pipeline_project = PipelineProject(**project_kwargs)
                self.db.add(pipeline_project)
                self.db.flush()

        # ── Reuse existing Pipeline entities — NEVER create duplicates ─────
        first_pipeline_id = None
        all_pipeline_ids: list[UUID] = []

        for p_data in pipeline_results:
            nodes = p_data.get("nodes", [])
            connections = p_data.get("connections", [])
            p_name = p_data.get("name", repo_name)
            p_slug = p_data.get("slug", "")

            # Resolve the original pipeline ID from manifest
            original_pipeline_id: UUID | None = None
            manifest_entry = (
                manifest_pipeline_lookup.get(p_slug)
                or manifest_pipeline_lookup.get(f"pipelines/{p_slug}")
            )
            if manifest_entry:
                raw_id = manifest_entry.get("id")
                if raw_id:
                    try:
                        original_pipeline_id = UUID(str(raw_id))
                    except (ValueError, TypeError):
                        pass

            # ── Find existing pipeline (multiple strategies) ──────────────
            existing_pipeline: Pipeline | None = None

            # Strategy 1: Match by manifest pipeline ID (strongest — cross-workspace)
            if original_pipeline_id:
                existing_pipeline = (
                    self.db.query(Pipeline)
                    .filter(
                        Pipeline.id == original_pipeline_id,
                        Pipeline.deleted_at.is_(None),
                    )
                    .first()
                )
                # Check soft-deleted with same ID
                if not existing_pipeline:
                    soft_deleted_pipeline = (
                        self.db.query(Pipeline)
                        .filter(
                            Pipeline.id == original_pipeline_id,
                        )
                        .first()
                    )
                    if soft_deleted_pipeline and soft_deleted_pipeline.deleted_at is not None:
                        soft_deleted_pipeline.deleted_at = None
                        soft_deleted_pipeline.updated_by = user_id
                        self.db.flush()
                        existing_pipeline = soft_deleted_pipeline

            # Strategy 2: Match by name within the same pipeline project
            if not existing_pipeline and pipeline_project:
                existing_pipeline = (
                    self.db.query(Pipeline)
                    .filter(
                        Pipeline.pipeline_project_id == pipeline_project.id,
                        Pipeline.name == p_name,
                        Pipeline.deleted_at.is_(None),
                    )
                    .first()
                )

            # Strategy 3: Match by slug-ified name within the same pipeline project
            if not existing_pipeline and pipeline_project and p_slug:
                all_project_pipelines = (
                    self.db.query(Pipeline)
                    .filter(
                        Pipeline.pipeline_project_id == pipeline_project.id,
                        Pipeline.deleted_at.is_(None),
                    )
                    .all()
                )
                for candidate in all_project_pipelines:
                    candidate_slug = re.sub(r"[^a-z0-9-]", "-", (candidate.name or "").lower()).strip("-")
                    if candidate_slug == p_slug:
                        existing_pipeline = candidate
                        break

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

            if existing_pipeline:
                # Update existing pipeline's drafts with imported state
                existing_pipeline.name = p_name
                existing_pipeline.pipeline_project_id = pipeline_project.id
                existing_pipeline.drafts = [initial_draft] if (nodes or connections) else []
                existing_pipeline.updated_by = user_id
                self.db.flush()
                pipeline_id = existing_pipeline.id
            else:
                # Only create if no existing pipeline was found by any strategy
                pipeline_kwargs: dict = {
                    "workspace_id": workspace_id,
                    "pipeline_project_id": pipeline_project.id,
                    "name": p_name,
                    "description": p_data.get("description"),
                    "status": "draft",
                    "environment": "DEV",
                    "owner_id": user_id,
                    "created_by": user_id,
                    "updated_by": user_id,
                    "drafts": [initial_draft] if (nodes or connections) else [],
                }
                if original_pipeline_id:
                    # Check if a record with this PK exists
                    pk_conflict = (
                        self.db.query(Pipeline)
                        .filter(Pipeline.id == original_pipeline_id)
                        .first()
                    )
                    if pk_conflict:
                        # Reuse existing pipeline regardless of workspace
                        pk_conflict.deleted_at = None
                        pk_conflict.pipeline_project_id = pipeline_project.id
                        pk_conflict.name = p_name
                        pk_conflict.drafts = [initial_draft] if (nodes or connections) else []
                        pk_conflict.status = "draft"
                        pk_conflict.environment = "DEV"
                        pk_conflict.updated_by = user_id
                        self.db.flush()
                        pipeline = pk_conflict
                    else:
                        pipeline_kwargs["id"] = original_pipeline_id
                        pipeline = Pipeline(**pipeline_kwargs)
                        self.db.add(pipeline)
                else:
                    pipeline = Pipeline(**pipeline_kwargs)
                    self.db.add(pipeline)
                self.db.flush()
                pipeline_id = pipeline.id

            if first_pipeline_id is None:
                first_pipeline_id = pipeline_id
            all_pipeline_ids.append(pipeline_id)

        # If no pipeline data was found, use an existing pipeline from the project
        # rather than creating a new empty one
        if first_pipeline_id is None:
            existing_fallback = (
                self.db.query(Pipeline)
                .filter(
                    Pipeline.pipeline_project_id == pipeline_project.id,
                    Pipeline.deleted_at.is_(None),
                )
                .first()
            )
            if existing_fallback:
                first_pipeline_id = existing_fallback.id
                all_pipeline_ids.append(existing_fallback.id)
            else:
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
                first_pipeline_id = pipeline.id
                all_pipeline_ids.append(pipeline.id)

        # Grant resource permissions: owner on project, editor on all pipelines
        perm_service = ResourcePermissionService(self.db)
        perm_service.grant_pipeline_permissions_from_project(
            workspace_id=workspace_id,
            user_id=user_id,
            pipeline_project_id=pipeline_project.id,
            pipeline_ids=all_pipeline_ids,
            granted_by=user_id,
        )

        self.db.commit()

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
            pipeline_id=first_pipeline_id,
            project_id=pipeline_project.id,
            repo_url=repo_url,
            branch=default_branch,
            import_result=import_result,
        )

    async def import_pipeline_from_zip(
        self,
        workspace_id: UUID,
        user_id: UUID,
        provider: str,
        zip_contents: bytes,
        pipeline_name: str,
    ) -> ImportFromZipResult:
        """Import pipeline from uploaded zip, create repo, and push initial commit.

        Reads .dataagentx/project.yaml from the zip (if present) to preserve
        original pipeline IDs for consistent identity across systems.
        """
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.utils.project_manifest import (
            PROJECT_MANIFEST_PATH,
            parse_project_manifest,
        )

        self._validate_pipeline_name(pipeline_name)

        record = self._get_config_record_for_provider(workspace_id, provider)
        if not record:
            raise GitSyncServiceError(
                f"No active {provider} configuration found for this workspace."
            )
        token = self._get_token(record)

        # Extract zip
        try:
            zip_buffer = io.BytesIO(zip_contents)
            if not zipfile.is_zipfile(zip_buffer):
                raise GitSyncServiceError("Invalid zip file")
            zip_buffer.seek(0)
            extracted_files: dict[str, str] = {}
            with zipfile.ZipFile(zip_buffer, "r") as zf:
                for info in zf.infolist():
                    if info.is_dir() or info.filename.startswith("__MACOSX"):
                        continue
                    try:
                        content = zf.read(info.filename).decode("utf-8")
                        extracted_files[info.filename] = content
                    except UnicodeDecodeError:
                        continue
        except zipfile.BadZipFile:
            raise GitSyncServiceError("Invalid zip file: corrupted archive")

        if not extracted_files:
            raise GitSyncServiceError("Invalid zip file: no readable files")

        # Strip common prefix
        extracted_files = self._strip_common_prefix(extracted_files)

        # Deserialize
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

        # Create repo
        config_data = record.config or {}
        repo_owner = config_data.get("repo_owner", "")
        base_url = config_data.get("api_base_url")

        client = build_git_client(
            provider=provider, token=token,
            repo_owner=repo_owner, repo_name=pipeline_name, base_url=base_url,
        )

        try:
            repo_info = await client.create_repository(
                name=pipeline_name, description=f"Pipeline: {pipeline_name}", private=True,
            )
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to create repository: {e}")

        repo_url = repo_info["url"]
        default_branch = repo_info.get("default_branch", "main")

        # Push extracted contents
        file_changes: list[FileChange] = []
        for path, content in extracted_files.items():
            file_changes.append(FileChange(path=path, content=content))

        self._validate_no_secrets(file_changes)

        try:
            commit_sha = await client.create_commit(
                branch=default_branch, files=file_changes,
                message=f"feat: import pipeline '{pipeline_name}' from zip",
            )
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to push initial commit: {e}")

        # ── Parse project manifest from zip for ID preservation ────────────
        manifest: dict | None = None
        manifest_pipeline_lookup: dict[str, dict] = {}

        manifest_content = extracted_files.get(PROJECT_MANIFEST_PATH)
        if manifest_content:
            manifest = parse_project_manifest(manifest_content)

        if manifest:
            for p_entry in manifest.get("pipelines", []):
                if not isinstance(p_entry, dict):
                    continue
                slug = p_entry.get("slug", "")
                if slug:
                    manifest_pipeline_lookup[slug] = p_entry
                path = p_entry.get("path", "")
                if path:
                    manifest_pipeline_lookup[path] = p_entry

        # Create DB entities
        slug = re.sub(r"[^a-z0-9-]", "-", pipeline_name.lower()).strip("-")

        # ── Resolve or create PipelineProject (prefer reusing existing) ────
        manifest_project_id_zip: UUID | None = None
        if manifest:
            raw_project_id = manifest.get("project_id")
            if raw_project_id:
                try:
                    manifest_project_id_zip = UUID(str(raw_project_id))
                except (ValueError, TypeError):
                    pass

        existing_project_zip = None

        # Strategy 1: Match by manifest project_id (scoped to workspace)
        if manifest_project_id_zip:
            existing_project_zip = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.id == manifest_project_id_zip,
                    PipelineProject.workspace_id == workspace_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .first()
            )

        # Strategy 2: Match by repo URL (normalized, scoped to workspace)
        if not existing_project_zip and repo_url:
            normalized_url = repo_url.rstrip("/").removesuffix(".git")
            candidates = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.workspace_id == workspace_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .all()
            )
            for p in candidates:
                if p.repository_url:
                    p_normalized = p.repository_url.rstrip("/").removesuffix(".git")
                    if p_normalized == normalized_url:
                        existing_project_zip = p
                        break

        # Strategy 3: Match by slug (scoped to workspace)
        if not existing_project_zip:
            existing_project_zip = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.slug == slug,
                    PipelineProject.workspace_id == workspace_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .first()
            )

        if existing_project_zip:
            pipeline_project = existing_project_zip
            # Update repo URL if needed
            if pipeline_project.repository_url != repo_url:
                pipeline_project.repository_url = repo_url
                pipeline_project.git_provider = provider
            self.db.flush()
        else:
            project_kwargs: dict = {
                "workspace_id": workspace_id,
                "name": pipeline_name,
                "slug": slug,
                "description": "Imported from zip file",
                "status": "active",
                "owner_id": user_id,
                "created_by": user_id,
                "updated_by": user_id,
                "repository_url": repo_url,
                "git_provider": provider,
            }
            if manifest_project_id_zip:
                project_kwargs["id"] = manifest_project_id_zip
            pipeline_project = PipelineProject(**project_kwargs)
            self.db.add(pipeline_project)
            self.db.flush()

        # Create Pipeline entities for ALL pipelines found in the zip
        pipeline_results: list[dict] = []
        for result in all_results:
            if result.entity_type == "pipeline" and result.entity_data:
                pipeline_results.append(result.entity_data)

        first_pipeline_id = None
        all_pipeline_ids_zip: list[UUID] = []
        for p_data in pipeline_results:
            nodes = p_data.get("nodes", [])
            connections = p_data.get("connections", [])
            p_name = p_data.get("name", pipeline_name)
            p_slug = p_data.get("slug", "")

            # Resolve original pipeline ID from manifest
            original_pipeline_id: UUID | None = None
            manifest_entry = (
                manifest_pipeline_lookup.get(p_slug)
                or manifest_pipeline_lookup.get(f"pipelines/{p_slug}")
            )
            if manifest_entry:
                raw_id = manifest_entry.get("id")
                if raw_id:
                    try:
                        original_pipeline_id = UUID(str(raw_id))
                    except (ValueError, TypeError):
                        pass

            # ── Find existing pipeline (multiple strategies) ──────────────
            existing_pipeline: Pipeline | None = None

            # Strategy 1: Match by manifest pipeline ID (cross-workspace)
            if original_pipeline_id:
                existing_pipeline = (
                    self.db.query(Pipeline)
                    .filter(
                        Pipeline.id == original_pipeline_id,
                        Pipeline.deleted_at.is_(None),
                    )
                    .first()
                )

            # Strategy 2: Match by name within the same pipeline project
            if not existing_pipeline:
                existing_pipeline = (
                    self.db.query(Pipeline)
                    .filter(
                        Pipeline.pipeline_project_id == pipeline_project.id,
                        Pipeline.name == p_name,
                        Pipeline.deleted_at.is_(None),
                    )
                    .first()
                )

            # Strategy 3: Match by slug within the same pipeline project
            if not existing_pipeline and p_slug:
                all_project_pipelines = (
                    self.db.query(Pipeline)
                    .filter(
                        Pipeline.pipeline_project_id == pipeline_project.id,
                        Pipeline.deleted_at.is_(None),
                    )
                    .all()
                )
                for candidate in all_project_pipelines:
                    candidate_slug = re.sub(r"[^a-z0-9-]", "-", (candidate.name or "").lower()).strip("-")
                    if candidate_slug == p_slug:
                        existing_pipeline = candidate
                        break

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

            if existing_pipeline:
                # Update existing pipeline — never create a duplicate
                existing_pipeline.name = p_name
                existing_pipeline.pipeline_project_id = pipeline_project.id
                existing_pipeline.drafts = [initial_draft] if (nodes or connections) else []
                existing_pipeline.updated_by = user_id
                self.db.flush()
                pipeline_id = existing_pipeline.id
            else:
                # Only create if no match found by any strategy
                pipeline_kwargs_p: dict = {
                    "workspace_id": workspace_id,
                    "pipeline_project_id": pipeline_project.id,
                    "name": p_name,
                    "description": p_data.get("description"),
                    "status": "draft",
                    "environment": "DEV",
                    "owner_id": user_id,
                    "created_by": user_id,
                    "updated_by": user_id,
                    "drafts": [initial_draft] if (nodes or connections) else [],
                }
                if original_pipeline_id:
                    pipeline_kwargs_p["id"] = original_pipeline_id

                pipeline = Pipeline(**pipeline_kwargs_p)
                self.db.add(pipeline)
                self.db.flush()
                pipeline_id = pipeline.id

            if first_pipeline_id is None:
                first_pipeline_id = pipeline_id
            all_pipeline_ids_zip.append(pipeline_id)

        # If no pipeline data was found, use existing pipeline from project
        if first_pipeline_id is None:
            existing_fallback = (
                self.db.query(Pipeline)
                .filter(
                    Pipeline.pipeline_project_id == pipeline_project.id,
                    Pipeline.deleted_at.is_(None),
                )
                .first()
            )
            if existing_fallback:
                first_pipeline_id = existing_fallback.id
                all_pipeline_ids_zip.append(existing_fallback.id)
            else:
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
                first_pipeline_id = pipeline.id
                all_pipeline_ids_zip.append(pipeline.id)

        # Grant resource permissions: owner on project, editor on all pipelines
        perm_service = ResourcePermissionService(self.db)
        perm_service.grant_pipeline_permissions_from_project(
            workspace_id=workspace_id,
            user_id=user_id,
            pipeline_project_id=pipeline_project.id,
            pipeline_ids=all_pipeline_ids_zip,
            granted_by=user_id,
        )

        self.db.commit()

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
            pipeline_id=first_pipeline_id,
            project_id=pipeline_project.id,
            repo_url=repo_url,
            branch=default_branch,
            initial_commit_sha=commit_sha,
            import_result=import_result,
        )

    # ─── Zip Helpers ──────────────────────────────────────────────────────

    def _strip_common_prefix(self, files: dict[str, str]) -> dict[str, str]:
        """Strip a common root directory prefix from all file paths."""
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

        common_parts: list[str] = []
        for parts_at_level in zip(*parts_list):
            if len(set(parts_at_level)) == 1:
                common_parts.append(parts_at_level[0])
            else:
                break

        if not common_parts:
            return files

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
                if new_path:
                    stripped[new_path] = content
            else:
                stripped[path] = content

        return stripped if stripped else files

    def _group_zip_files_by_entity(self, files: dict[str, str]) -> dict[str, list[str]]:
        """Group extracted zip files by entity directory."""
        entity_dirs: dict[str, list[str]] = {}
        for path in files.keys():
            parts = path.split("/")
            if len(parts) >= 2:
                entity_dir = "/".join(parts[:2])
                entity_dirs.setdefault(entity_dir, []).append(path)
        return entity_dirs

    def _infer_entity_type_from_path(self, entity_dir: str) -> Optional[str]:
        """Infer entity type from a directory path."""
        parts = entity_dir.split("/")
        if not parts:
            return None
        return {
            "pipelines": "pipeline", "agents": "agent",
            "semantic_models": "semantic_model", "domain_models": "domain_model",
            "connections": "connection", "policies": "policy", "contracts": "contract",
        }.get(parts[0])
