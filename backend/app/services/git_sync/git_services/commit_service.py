"""
CommitService — Handles push, status comparison, and discard operations.

All operations are PROJECT-SCOPED: they serialize ALL pipelines in the
pipeline project, not just the current one. The unit of Git is the project.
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
from app.services.git_sync.utils.project_manifest import (
    PROJECT_MANIFEST_PATH,
    generate_project_manifest,
)


class CommitService(GitServiceBase):
    """Handles pipeline commit/push, status diffing, and discard operations.

    All operations are project-scoped: they consider ALL pipelines in
    the project, not just the one the user is currently viewing.
    """

    async def pipeline_push(
        self,
        pipeline_id: UUID,
        branch: str,
        commit_message: Optional[str] = None,
    ) -> ExportResult:
        """Serialize ALL pipelines in the project and push to remote."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer

        if commit_message is not None and (len(commit_message) < 1 or len(commit_message) > 72):
            raise GitSyncServiceError("Commit message must be between 1 and 72 characters")

        # Load the triggering pipeline to resolve project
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

        # Build git client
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

        # ─── Load ALL pipelines in the project ────────────────────────────
        all_pipelines = (
            self.db.query(Pipeline)
            .filter(
                Pipeline.pipeline_project_id == pipeline_project.id,
                Pipeline.deleted_at.is_(None),
            )
            .all()
        )

        # ─── Serialize all pipelines ──────────────────────────────────────
        serializer = PipelineSerializer()
        file_changes: list[FileChange] = []
        local_paths: set[str] = set()
        lock_entries: list[LockEntry] = []

        # Read existing lock entries to preserve state
        try:
            lock_entries = await self._read_lock_file(client, branch)
        except Exception:
            pass

        pipeline_manifest_entries: list[dict] = []

        for p in all_pipelines:
            result = serializer.serialize(p, "")

            for f in result.files:
                file_changes.append(FileChange(path=f.relative_path, content=f.content))
                local_paths.add(f.relative_path)

            # Update lock entry for this pipeline
            pipeline_file = next(
                (f for f in result.files if f.relative_path.endswith("pipeline.yaml")), None
            )
            lock_entries = self.lock_manager.update_entry(
                lock_entries,
                entity_id=result.entity_id,
                new_path=pipeline_file.relative_path if pipeline_file else "",
                new_name=result.entity_slug,
                new_checksum=result.checksum,
                entity_type=result.entity_type,
            )

            # Track for project manifest
            pipeline_manifest_entries.append({
                "id": p.id,
                "slug": result.entity_slug,
                "name": p.name,
                "path": f"pipelines/{result.entity_slug}",
            })

        # ─── Generate lock file ───────────────────────────────────────────
        lock_content = self.lock_manager.generate(lock_entries)
        file_changes.append(FileChange(path=LockFileManager.LOCK_FILE_PATH, content=lock_content))
        local_paths.add(LockFileManager.LOCK_FILE_PATH)

        # ─── Generate project manifest (preserve created_at from remote) ──
        existing_created_at = None
        try:
            from app.services.git_sync.utils.project_manifest import parse_project_manifest
            existing_manifest_content = await client.get_file_content(branch, PROJECT_MANIFEST_PATH)
            existing_manifest = parse_project_manifest(existing_manifest_content)
            if existing_manifest:
                existing_created_at = existing_manifest.get("created_at")
        except Exception:
            pass

        manifest_content = generate_project_manifest(
            project_id=pipeline_project.id,
            project_name=pipeline_project.name,
            workspace_id=pipeline_project.workspace_id,
            pipelines=pipeline_manifest_entries,
            created_at=existing_created_at,
        )
        file_changes.append(FileChange(path=PROJECT_MANIFEST_PATH, content=manifest_content))
        local_paths.add(PROJECT_MANIFEST_PATH)

        # ─── Detect deleted files (scoped to pipelines/ directory) ────────
        try:
            remote_tree = await client.get_file_tree(branch, "")
            for remote_file in remote_tree:
                remote_path = remote_file["path"] if isinstance(remote_file, dict) else remote_file
                # Only delete files under pipelines/ or .dataagentx/ that are no longer needed
                if remote_path not in local_paths and (
                    remote_path.startswith("pipelines/") or
                    remote_path.startswith(".dataagentx/")
                ):
                    file_changes.append(FileChange(path=remote_path, content="", action="delete"))
        except Exception:
            pass

        # ─── Security scan ────────────────────────────────────────────────
        self._validate_no_secrets(file_changes)

        # ─── Generate commit message ──────────────────────────────────────
        if commit_message is None:
            commit_message = f"Update {len(all_pipelines)} pipeline(s)"

        # ─── Commit ──────────────────────────────────────────────────────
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

        # ─── Clean up branch_drafts for all pipelines after successful push ──
        # The pushed state is now in Git — user drafts for this branch are stale
        for p in all_pipelines:
            branch_drafts = dict(p.branch_drafts or {})
            if branch in branch_drafts:
                del branch_drafts[branch]
                p.branch_drafts = branch_drafts
            # Mark pipeline as active after successful push (no longer "draft")
            if p.status == "draft":
                p.status = "active"
        self.db.flush()

        # Mark the pipeline project as active too
        if pipeline_project.status == "draft":
            pipeline_project.status = "active"
            self.db.flush()

        self.db.commit()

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
        """Compare ALL project pipelines against remote using SHA comparison."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline
        from app.services.git_sync.serializers.pipeline_serializer import PipelineSerializer
        from app.services.git_sync.utils.git_sha import compute_git_blob_sha

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        # Resolve project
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

        if not pipeline_project:
            raise GitSyncServiceError("Pipeline project not found")

        # ─── Serialize ALL pipelines in project ───────────────────────────
        all_pipelines = (
            self.db.query(Pipeline)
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

        # Include lock file
        lock_entries: list[LockEntry] = []
        for p in all_pipelines:
            result = serializer.serialize(p, "")
            pipeline_file = next(
                (f for f in result.files if f.relative_path.endswith("pipeline.yaml")), None
            )
            lock_entries = self.lock_manager.update_entry(
                lock_entries,
                entity_id=result.entity_id,
                new_path=pipeline_file.relative_path if pipeline_file else "",
                new_name=result.entity_slug,
                new_checksum=result.checksum,
                entity_type=result.entity_type,
            )
        lock_content = self.lock_manager.generate(lock_entries)
        local_files[LockFileManager.LOCK_FILE_PATH] = lock_content

        # Include project manifest (preserve created_at to avoid false "modified")
        pipeline_manifest_entries = []
        for p in all_pipelines:
            slug = serializer._slugify(p.name)
            pipeline_manifest_entries.append({
                "id": p.id, "slug": slug, "name": p.name, "path": f"pipelines/{slug}",
            })

        # ─── Determine target branch ─────────────────────────────────────
        current_branch = branch
        if not current_branch:
            branches = await client.list_branches()
            current_branch = "main"
            for b in branches:
                if b.name in ("main", "master"):
                    current_branch = b.name
                    break

        # Read existing manifest's created_at from remote to prevent timestamp churn
        existing_created_at = None
        try:
            from app.services.git_sync.utils.project_manifest import parse_project_manifest
            existing_manifest_content = await client.get_file_content(current_branch, PROJECT_MANIFEST_PATH)
            existing_manifest = parse_project_manifest(existing_manifest_content)
            if existing_manifest:
                existing_created_at = existing_manifest.get("created_at")
        except Exception:
            pass

        manifest_content = generate_project_manifest(
            project_id=pipeline_project.id,
            project_name=pipeline_project.name,
            workspace_id=pipeline_project.workspace_id,
            pipelines=pipeline_manifest_entries,
            created_at=existing_created_at,
        )
        local_files[PROJECT_MANIFEST_PATH] = manifest_content

        # ─── Compute local Git blob SHAs ─────────────────────────────────
        local_shas: dict[str, str] = {}
        for path, content in local_files.items():
            local_shas[path] = compute_git_blob_sha(content)

        # ─── Fetch remote file tree (1 API call) ─────────────────────────
        remote_tree_shas: dict[str, str] = {}
        try:
            file_tree = await client.get_file_tree(current_branch, "")
            for fp in file_tree:
                file_path = fp["path"] if isinstance(fp, dict) else fp
                file_sha = fp.get("sha", "") if isinstance(fp, dict) else ""
                remote_tree_shas[file_path] = file_sha
        except Exception:
            pass

        # ─── Compare SHAs (scoped to pipelines/ and .dataagentx/) ────────
        changes: list[dict] = []

        # Only consider remote files under project scope
        scoped_remote_shas: dict[str, str] = {
            path: sha for path, sha in remote_tree_shas.items()
            if path.startswith("pipelines/") or path.startswith(".dataagentx/")
        }

        all_paths = set(list(local_shas.keys()) + list(scoped_remote_shas.keys()))

        for path in sorted(all_paths):
            local_sha = local_shas.get(path)
            remote_sha = scoped_remote_shas.get(path)

            # Skip internal tracking files from user-facing status
            if path == LockFileManager.LOCK_FILE_PATH:
                continue

            if local_sha and not remote_sha:
                additions = local_files[path].count("\n") + 1
                changes.append({"path": path, "status": "added", "additions": additions, "deletions": 0})
            elif local_sha and remote_sha:
                if local_sha != remote_sha:
                    # Compute actual line-level diff statistics
                    local_lines = local_files[path].splitlines()
                    # Fetch remote content to compute real diff
                    try:
                        remote_content = await client.get_file_content(current_branch, path)
                        remote_lines = remote_content.splitlines()
                        # Count lines only in local (additions) and only in remote (deletions)
                        local_set = set(local_lines)
                        remote_set = set(remote_lines)
                        additions = len([l for l in local_lines if l not in remote_set])
                        deletions = len([l for l in remote_lines if l not in local_set])
                        # If sets-based diff gives 0/0 but files differ, use line count diff
                        if additions == 0 and deletions == 0:
                            additions = max(len(local_lines) - len(remote_lines), 0)
                            deletions = max(len(remote_lines) - len(local_lines), 0)
                            if additions == 0 and deletions == 0:
                                additions = 1
                                deletions = 1
                    except Exception:
                        # Fallback if remote fetch fails
                        additions = len(local_lines)
                        deletions = len(local_lines)
                    changes.append({
                        "path": path, "status": "modified",
                        "additions": additions, "deletions": deletions,
                    })
            elif not local_sha and remote_sha:
                changes.append({"path": path, "status": "deleted", "additions": 0, "deletions": 1})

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
