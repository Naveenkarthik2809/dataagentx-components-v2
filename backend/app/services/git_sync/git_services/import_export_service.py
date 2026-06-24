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
            # Check if a project already exists for this repo URL
            existing_project = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.workspace_id == workspace_id,
                    PipelineProject.repository_url == repo_url,
                    PipelineProject.deleted_at.is_(None),
                )
                .first()
            ) if repo_url else None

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

        # Create Pipeline entity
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
        """Import a pipeline from an existing Git repository."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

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

        # Find pipeline data
        pipeline_data: Optional[dict] = None
        for result in all_results:
            if result.entity_type == "pipeline" and result.entity_data:
                pipeline_data = result.entity_data
                break

        pipeline_name = pipeline_data.get("name", repo_name) if pipeline_data else repo_name

        # Build repo URL
        if provider == "github":
            repo_url = f"https://github.com/{repo_owner}/{repo_name}"
        elif provider == "gitlab":
            gitlab_base = (base_url or "https://gitlab.com").rstrip("/api/v4").rstrip("/")
            repo_url = f"{gitlab_base}/{repo_owner}/{repo_name}"
        else:
            repo_url = f"https://{provider}.com/{repo_owner}/{repo_name}"

        # Reuse existing PipelineProject if one already exists for this repo URL
        existing_project = (
            self.db.query(PipelineProject)
            .filter(
                PipelineProject.workspace_id == workspace_id,
                PipelineProject.repository_url == repo_url,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        )

        if existing_project:
            pipeline_project = existing_project
        else:
            slug = re.sub(r"[^a-z0-9-]", "-", pipeline_name.lower()).strip("-") or repo_name.lower()
            pipeline_project = PipelineProject(
                workspace_id=workspace_id,
                name=pipeline_name,
                slug=slug,
                description=f"Imported from {provider}: {repo_owner}/{repo_name}",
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

    async def import_pipeline_from_zip(
        self,
        workspace_id: UUID,
        user_id: UUID,
        provider: str,
        zip_contents: bytes,
        pipeline_name: str,
    ) -> ImportFromZipResult:
        """Import pipeline from uploaded zip, create repo, and push initial commit."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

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

        # Create DB entities
        slug = re.sub(r"[^a-z0-9-]", "-", pipeline_name.lower()).strip("-")

        pipeline_project = PipelineProject(
            workspace_id=workspace_id,
            name=pipeline_name,
            slug=slug,
            description="Imported from zip file",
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
