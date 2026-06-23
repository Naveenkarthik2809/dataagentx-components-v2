"""
ConflictService — Handles pull (with conflict detection) and conflict resolution.
"""

from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from app.services.git_sync.git_services._base import GitServiceBase, GitSyncServiceError
from app.services.git_sync.clients.github_client import FileChange, GitHubAPIError
from app.services.git_sync.models import (
    ChangeAction,
    ConflictResolution,
    ConflictSection,
    DeserializationError,
    DeserializationResult,
    ExportResult,
    ImportResult,
    LockEntry,
    PullResult,
)
from app.services.git_sync.utils.lock_file import LockFileManager


class ConflictService(GitServiceBase):
    """Handles pipeline pull (with conflict detection) and conflict resolution."""

    async def pipeline_pull(
        self,
        pipeline_id: UUID,
        branch: str,
    ) -> PullResult:
        """Pull remote changes for a pipeline and apply or return conflicts."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        if not pipeline.pipeline_project_id:
            raise GitSyncServiceError("Pipeline has no associated project")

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
            raise GitSyncServiceError("Pipeline project has no Git repository configured.")

        record = self._get_config_record_for_provider(
            pipeline_project.workspace_id, pipeline_project.git_provider
        )
        if not record:
            raise GitSyncServiceError(
                f"No active {pipeline_project.git_provider} configuration found"
            )
        token = self._get_token(record)
        repo_owner, repo_name = self._parse_repo_url(pipeline_project.repository_url)
        config_data = record.config or {}
        base_url = config_data.get("api_base_url")

        from app.services.git_sync.clients.factory import build_git_client
        client = build_git_client(
            provider=pipeline_project.git_provider,
            token=token,
            repo_owner=repo_owner,
            repo_name=repo_name,
            base_url=base_url,
        )

        # Get file tree from remote
        try:
            file_tree = await client.get_file_tree(branch, "")
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to read repository: {e}")

        # Read lock file
        lock_entries = await self._read_lock_file(client, branch)

        # Group files by entity directory and deserialize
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

        # Detect conflicts
        branches = await client.list_branches()
        base_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                base_branch = b.name
                break

        conflicts_data = await client.detect_conflicts(branch, base_branch, "")

        if conflicts_data:
            conflict_sections: list[ConflictSection] = []

            serializer = self.serializer_registry.get("pipeline")
            local_files: dict[str, str] = {}
            if serializer:
                serialization_result = serializer.serialize(pipeline, "")
                for f in serialization_result.files:
                    local_files[f.relative_path] = f.content

            for idx, conflict in enumerate(conflicts_data):
                conflict_path = conflict.get("path", "")
                ours_content = local_files.get(conflict_path, "")
                theirs_content = ""
                try:
                    theirs_content = await client.get_file_content(branch, conflict_path)
                except GitHubAPIError:
                    pass

                path_parts = conflict_path.split("/")
                section_name = path_parts[-1] if path_parts else conflict_path

                conflict_sections.append(ConflictSection(
                    id=f"conflict-{idx}-{conflict_path.replace('/', '-')}",
                    file_path=conflict_path,
                    section_name=section_name,
                    ours=ours_content,
                    theirs=theirs_content,
                ))

            return PullResult(has_conflicts=True, import_result=None, conflicts=conflict_sections)

        # No conflicts — apply changes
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

        # Update pipeline drafts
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

        # Get latest commit SHA
        latest_commit_sha = ""
        for b in branches:
            if b.name == branch:
                latest_commit_sha = b.last_commit_sha
                break

        # Build canvas_state for frontend to apply directly
        canvas_state = None
        if pipeline_data:
            nodes = pipeline_data.get("nodes", [])
            connections = pipeline_data.get("connections", [])
            if nodes:
                canvas_state = {"nodes": nodes, "connections": connections}

        return PullResult(
            has_conflicts=False,
            import_result=import_result,
            conflicts=[],
            last_commit_sha=latest_commit_sha,
            canvas_state=canvas_state,
        )

    async def pipeline_resolve_conflicts(
        self,
        pipeline_id: UUID,
        resolutions: list[ConflictResolution],
    ) -> ExportResult:
        """Resolve merge conflicts for a pipeline and create a merge commit."""
        from app.models.pipelines import Pipeline
        from app.services.git_sync.deserializers.pipeline_deserializer import PipelineDeserializer

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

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

        # Determine branch from pipeline project's current_branch
        from app.models.pipeline_projects import PipelineProject
        current_branch = "main"
        if pipeline.pipeline_project_id:
            project = (
                self.db.query(PipelineProject)
                .filter(
                    PipelineProject.id == pipeline.pipeline_project_id,
                    PipelineProject.deleted_at.is_(None),
                )
                .first()
            )
            if project and getattr(project, "current_branch", None):
                current_branch = project.current_branch
            else:
                # Fallback to discovering default branch
                branches = await client.list_branches()
                for b in branches:
                    if b.name in ("main", "master"):
                        current_branch = b.name
                        break

        # Build resolved file changes.
        # The resolution commit must contain the COMPLETE desired state of all
        # pipeline files. For "ours" we use local serialized content; for "theirs"
        # we use what the remote branch already has. For a proper commit that
        # GitHub shows as having changes, we push ALL files (not just conflicting ones).

        # Start with all local files as the base (this represents "ours" for everything)
        resolved_files: dict[str, str] = dict(local_files)

        # For conflicts resolved as "theirs", replace with remote content
        for resolution in resolutions:
            if resolution.resolution == "theirs":
                # Find the actual remote file path for this conflict
                conflict_path = self._find_remote_path_for_conflict(
                    resolution.conflict_id, client, current_branch
                )
                if conflict_path:
                    try:
                        content = await client.get_file_content(current_branch, conflict_path)
                        resolved_files[conflict_path] = content
                    except GitHubAPIError:
                        pass

            elif resolution.resolution == "manual":
                if not resolution.manual_content:
                    raise GitSyncServiceError(
                        f"Manual resolution for '{resolution.conflict_id}' requires manual_content"
                    )
                # Find the file path this conflict refers to
                conflict_path = self._find_local_path_for_conflict(
                    resolution.conflict_id, local_files
                )
                resolved_files[conflict_path] = resolution.manual_content

            # "ours" → already in resolved_files from local_files (no action needed)

        # Build file changes from the resolved state (upserts)
        file_changes: list[FileChange] = [
            FileChange(path=path, content=content)
            for path, content in resolved_files.items()
            if content  # skip empty content
        ]

        # Detect deleted files: any file on remote that's not in resolved_files should be removed
        try:
            remote_tree = await client.get_file_tree(current_branch, "")
            resolved_paths = set(resolved_files.keys())
            for remote_file in remote_tree:
                remote_path = remote_file["path"] if isinstance(remote_file, dict) else remote_file
                if remote_path not in resolved_paths and not remote_path.startswith("."):
                    file_changes.append(FileChange(path=remote_path, content="", action="delete"))
        except Exception:
            pass

        # Create merge commit
        num_conflicts = len(resolutions)
        commit_message = f"Merge: resolve {num_conflicts} conflict{'s' if num_conflicts != 1 else ''}"

        try:
            commit_sha = await client.create_commit(
                branch=current_branch, files=file_changes, message=commit_message,
            )
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to create merge commit: {e}")

        # Update pipeline drafts with resolved content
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
                deserializer_instance = PipelineDeserializer()
                deser_result = deserializer_instance.deserialize(all_files, "")
                if deser_result.entity_data:
                    nodes = deser_result.entity_data.get("nodes", [])
                    connections = deser_result.entity_data.get("connections", [])
                    if nodes:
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
            pass

        # Build canvas_state for frontend
        canvas_state = None
        try:
            if pipeline.drafts and len(pipeline.drafts) > 0:
                latest_draft = pipeline.drafts[-1] if isinstance(pipeline.drafts, list) else pipeline.drafts[0]
                draft_nodes = latest_draft.get("nodes", []) if isinstance(latest_draft, dict) else []
                draft_connections = latest_draft.get("connections", []) if isinstance(latest_draft, dict) else []
                if draft_nodes:
                    canvas_state = {"nodes": draft_nodes, "connections": draft_connections}
        except Exception:
            pass

        return ExportResult(
            commit_sha=commit_sha,
            files_changed=len(file_changes),
            branch=current_branch,
            canvas_state=canvas_state,
        )

    def _conflict_id_to_path(self, conflict_id: str) -> str:
        """Convert a conflict ID back to a file path."""
        parts = conflict_id.split("-", 2)
        if len(parts) >= 3:
            return parts[2].replace("-", "/")
        return conflict_id

    def _find_local_path_for_conflict(self, conflict_id: str, local_files: dict[str, str]) -> str:
        """Find the local file path matching a conflict ID."""
        # Try direct reconstruction
        reconstructed = self._conflict_id_to_path(conflict_id)
        if reconstructed in local_files:
            return reconstructed

        # Try matching by checking path-as-dashes containment
        for local_path in local_files:
            path_as_dashes = local_path.replace("/", "-")
            if path_as_dashes in conflict_id:
                return local_path

        # Partial filename match
        parts = conflict_id.split("-", 2)
        if len(parts) >= 3:
            suffix = parts[2]
            for local_path in local_files:
                filename = local_path.rsplit("/", 1)[-1]
                if filename and filename in suffix:
                    return local_path

        return reconstructed

    async def _find_remote_path_for_conflict(
        self, conflict_id: str, client, branch: str
    ) -> str:
        """Find the remote file path matching a conflict ID."""
        reconstructed = self._conflict_id_to_path(conflict_id)

        # Try fetching the reconstructed path — if it works, it's correct
        try:
            await client.get_file_content(branch, reconstructed)
            return reconstructed
        except Exception:
            pass

        # Fetch file tree and find match
        try:
            tree = await client.get_file_tree(branch, "")
            for fp in tree:
                fp_path = fp["path"] if isinstance(fp, dict) else fp
                fp_as_dashes = fp_path.replace("/", "-")
                if fp_as_dashes in conflict_id:
                    return fp_path
        except Exception:
            pass

        return reconstructed
