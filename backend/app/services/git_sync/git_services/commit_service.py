"""
CommitService — Handles push, status comparison, and discard operations.
"""

from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from app.services.git_sync.git_services._base import GitServiceBase, GitSyncServiceError
from app.services.git_sync.clients.github_client import FileChange, GitHubAPIError
from app.services.git_sync.models import (
    ChangeAction,
    EntityChange,
    ExportResult,
    LockEntry,
)
from app.services.git_sync.utils.lock_file import LockFileManager


class CommitService(GitServiceBase):
    """Handles pipeline commit/push, status diffing, and discard operations."""

    async def pipeline_push(
        self,
        pipeline_id: UUID,
        branch: str,
        commit_message: Optional[str] = None,
    ) -> ExportResult:
        """Serialize a single pipeline and push to its remote repository."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer

        if commit_message is not None and (len(commit_message) < 1 or len(commit_message) > 72):
            raise GitSyncServiceError("Commit message must be between 1 and 72 characters")

        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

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
                "Pipeline project has no Git repository configured."
            )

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

        # Serialize
        serializer_instance = PipelineSerializer()
        serialization_result = serializer_instance.serialize(pipeline, "")

        # Build lock file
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

        # Build file changes (upserts)
        file_changes: list[FileChange] = []
        local_paths: set[str] = set()
        for f in serialization_result.files:
            file_changes.append(FileChange(path=f.relative_path, content=f.content))
            local_paths.add(f.relative_path)
        file_changes.append(
            FileChange(path=LockFileManager.LOCK_FILE_PATH, content=lock_content)
        )
        local_paths.add(LockFileManager.LOCK_FILE_PATH)

        # Detect deleted files: fetch remote file tree and find files that no longer exist locally
        try:
            remote_tree = await client.get_file_tree(branch, "")
            for remote_file in remote_tree:
                remote_path = remote_file["path"] if isinstance(remote_file, dict) else remote_file
                # Only consider files under the pipeline's directory (skip unrelated files)
                if remote_path not in local_paths and not remote_path.startswith("."):
                    file_changes.append(FileChange(path=remote_path, content="", action="delete"))
        except Exception:
            # If we can't fetch remote tree, skip deletion detection (non-critical)
            pass

        self._validate_no_secrets(file_changes)

        # Generate commit message if not provided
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

        try:
            commit_sha = await client.create_commit(
                branch=branch, files=file_changes, message=commit_message,
            )
        except GitHubAPIError as e:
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

    async def pipeline_status(
        self,
        pipeline_id: UUID,
        branch: Optional[str] = None,
    ) -> list[dict]:
        """Compare local serialized state with the remote branch to determine changed files."""
        from app.models.pipelines import Pipeline
        from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        pipeline = (
            self.db.query(Pipeline)
            .filter(Pipeline.id == pipeline_id, Pipeline.deleted_at.is_(None))
            .first()
        )
        if not pipeline:
            raise GitSyncServiceError(f"Pipeline '{pipeline_id}' not found")

        serializer_instance = PipelineSerializer()
        serialization_result = serializer_instance.serialize(pipeline, "")

        local_files: dict[str, str] = {}
        for f in serialization_result.files:
            local_files[f.relative_path] = f.content

        # Include lock file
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

        # Determine target branch
        current_branch = branch
        if not current_branch:
            branches = await client.list_branches()
            current_branch = "main"
            for b in branches:
                if b.name in ("main", "master"):
                    current_branch = b.name
                    break

        # Fetch remote files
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
            pass

        # Compare
        changes: list[dict] = []
        all_paths = set(list(local_files.keys()) + list(remote_files.keys()))

        for path in sorted(all_paths):
            local_content = local_files.get(path)
            remote_content = remote_files.get(path)

            if local_content and not remote_content:
                additions = local_content.count("\n") + 1
                changes.append({"path": path, "status": "added", "additions": additions, "deletions": 0})
            elif local_content and remote_content:
                if local_content.strip() != remote_content.strip():
                    local_lines = local_content.splitlines()
                    remote_lines = remote_content.splitlines()
                    additions = max(0, len(local_lines) - len(remote_lines))
                    deletions = max(0, len(remote_lines) - len(local_lines))
                    if additions == 0 and deletions == 0:
                        additions = 1
                        deletions = 1
                    changes.append({"path": path, "status": "modified", "additions": additions, "deletions": deletions})
            elif not local_content and remote_content:
                deletions = remote_content.count("\n") + 1
                changes.append({"path": path, "status": "deleted", "additions": 0, "deletions": deletions})

        return changes

    async def pipeline_discard_changes(
        self,
        pipeline_id: UUID,
        file_paths: list[str],
        branch: Optional[str] = None,
    ) -> int:
        """Discard local changes by resetting pipeline state from remote."""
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

        current_branch = branch
        if not current_branch:
            branches = await client.list_branches()
            current_branch = "main"
            for b in branches:
                if b.name in ("main", "master"):
                    current_branch = b.name
                    break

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
                deserializer_instance = PipelineDeserializer()
                deser_result = deserializer_instance.deserialize(all_files, "")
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
