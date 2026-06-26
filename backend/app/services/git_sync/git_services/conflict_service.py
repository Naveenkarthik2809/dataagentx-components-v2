"""
ConflictService — Handles pull (with conflict detection) and conflict resolution.
"""

import re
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

        # Fetch all remote file contents (concurrent for performance)
        import asyncio

        remote_files: dict[str, str] = {}
        file_paths_to_fetch = [
            fp["path"] if isinstance(fp, dict) else fp
            for fp in file_tree
            if not (fp["path"] if isinstance(fp, dict) else fp).startswith(".")
        ]

        async def _fetch_one(path: str) -> tuple[str, str | None]:
            try:
                content = await client.get_file_content(branch, path)
                return (path, content)
            except GitHubAPIError:
                return (path, None)

        # Fetch in batches of 10 to avoid overwhelming the API
        batch_size = 10
        for i in range(0, len(file_paths_to_fetch), batch_size):
            batch = file_paths_to_fetch[i:i + batch_size]
            results = await asyncio.gather(*[_fetch_one(p) for p in batch])
            for path, content in results:
                if content is not None:
                    remote_files[path] = content

        # Serialize ALL pipelines in the project for local state comparison
        serializer = self.serializer_registry.get("pipeline")
        local_files: dict[str, str] = {}
        if serializer and pipeline.pipeline_project_id:
            all_project_pipelines = (
                self.db.query(Pipeline)
                .filter(
                    Pipeline.pipeline_project_id == pipeline.pipeline_project_id,
                    Pipeline.deleted_at.is_(None),
                )
                .all()
            )
            for p in all_project_pipelines:
                result = serializer.serialize(p, "")
                for f in result.files:
                    local_files[f.relative_path] = f.content
        elif serializer:
            serialization_result = serializer.serialize(pipeline, "")
            for f in serialization_result.files:
                local_files[f.relative_path] = f.content

        # ─── Smart conflict detection (3-way merge logic) ─────────────────
        # Use the lock file checksums as the "common ancestor" state.
        # - File in lock with same checksum as local → local UNCHANGED → accept remote (auto-merge)
        # - File in lock with same checksum as remote → remote UNCHANGED → keep local
        # - File differs from lock on BOTH sides → true conflict → show modal
        # - File only on remote (not in local) → new file → auto-merge
        # - File only in local (not on remote) → locally added → keep
        from app.services.git_sync.utils.git_sha import compute_git_blob_sha

        # Build a lookup of lock checksums by file path
        lock_checksum_by_path: dict[str, str] = {}
        for entry in lock_entries:
            if entry.file_path:
                lock_checksum_by_path[entry.file_path] = entry.checksum

        conflict_sections: list[ConflictSection] = []
        common_paths = set(local_files.keys()) & set(remote_files.keys())

        for idx, path in enumerate(sorted(common_paths)):
            local_content = local_files[path]
            remote_content = remote_files[path]

            # If contents are the same, no conflict
            if local_content.strip() == remote_content.strip():
                continue

            # Strip metadata-only fields that shouldn't trigger conflicts
            # (status changes are not meaningful conflicts — they're side effects of push/pull)
            import re as _re
            def _strip_metadata(content: str) -> str:
                """Remove lines that represent non-structural metadata."""
                lines = content.splitlines()
                return "\n".join(
                    line for line in lines
                    if not _re.match(r"^\s*status:\s*(draft|active|paused|failed)\s*$", line)
                )

            if _strip_metadata(local_content) == _strip_metadata(remote_content):
                # Only metadata differs (e.g., status) — not a real conflict, accept remote
                continue

            # Check if this file's parent pipeline is in the lock file
            # The lock stores checksum at the pipeline level, not per-file.
            # So we use a simpler heuristic: if the local serialized content
            # matches what was last committed (i.e., user didn't modify it),
            # then there's no conflict — just accept remote.
            #
            # We approximate "was local modified?" by checking if the lock
            # has an entry whose path matches this file's pipeline directory.
            # If the lock's checksum matches current local serialization checksum,
            # local hasn't changed → auto-accept remote.

            # Determine the pipeline directory for this file (e.g., "pipelines/my-pipe")
            parts = path.split("/")
            pipeline_dir = "/".join(parts[:2]) if len(parts) >= 2 else ""
            pipeline_yaml_path = f"{pipeline_dir}/pipeline.yaml" if pipeline_dir else ""

            # Find the lock entry for this pipeline
            lock_entry = next(
                (e for e in lock_entries if e.file_path == pipeline_yaml_path),
                None,
            )

            if lock_entry:
                # Compute the current local checksum for this pipeline's files
                local_pipeline_files = {
                    p: c for p, c in local_files.items()
                    if p.startswith(pipeline_dir + "/")
                }
                # Check if the current local serialization matches the lock checksum
                # If it does → local hasn't changed since last push → accept remote silently
                from app.services.git_sync.serializers.base import BaseSerializer
                local_checksum = BaseSerializer._compute_checksum_static(
                    [(p, c) for p, c in sorted(local_pipeline_files.items())]
                )
                if local_checksum == lock_entry.checksum:
                    # Local unchanged — this is NOT a conflict, just accept remote
                    continue

            # If we reach here, both sides changed → genuine conflict
            path_parts = path.split("/")
            section_name = path_parts[-1] if path_parts else path

            conflict_sections.append(ConflictSection(
                id=f"conflict|{idx}|{path}",
                file_path=path,
                section_name=section_name,
                ours=local_content,
                theirs=remote_content,
            ))

        if conflict_sections:
            return PullResult(has_conflicts=True, import_result=None, conflicts=conflict_sections)

        # ─── No conflicts — deserialize remote state and apply ─────────────
        # Group files by entity directory and deserialize
        entity_dirs = self._group_files_by_entity(file_tree, "")
        all_results: list[DeserializationResult] = []
        all_errors: list[DeserializationError] = []

        for entity_dir, file_paths in entity_dirs.items():
            files: dict[str, str] = {}
            for fp in file_paths:
                # Use already-fetched content where possible
                if fp in remote_files:
                    files[fp] = remote_files[fp]
                else:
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

        # Resolve import actions
        actions = self._resolve_import_actions(all_results, lock_entries)

        # Get branch list for commit SHA
        branches = await client.list_branches()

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

        # Update pipeline drafts for ALL pipelines in the project
        pipeline_data: Optional[dict] = None
        all_pipeline_data: list[dict] = []
        for result in all_results:
            if result.entity_type == "pipeline" and result.entity_data:
                all_pipeline_data.append(result.entity_data)

        # Update drafts for each pipeline found in the remote
        # Match by slug or name to the correct pipeline DB record
        all_project_pipelines_for_update = (
            self.db.query(Pipeline)
            .filter(
                Pipeline.pipeline_project_id == pipeline.pipeline_project_id,
                Pipeline.deleted_at.is_(None),
            )
            .all()
        ) if pipeline.pipeline_project_id else [pipeline]

        pipeline_slug_map: dict[str, Pipeline] = {}
        pipeline_id_map: dict[str, Pipeline] = {}
        for p in all_project_pipelines_for_update:
            # Build slug from name for matching
            p_slug = re.sub(r"[^a-z0-9-]", "-", (p.name or "").lower()).strip("-")
            pipeline_slug_map[p_slug] = p
            pipeline_slug_map[p.name.lower()] = p
            pipeline_id_map[str(p.id)] = p

        matched_pipeline_ids: set = set()

        for p_data in all_pipeline_data:
            nodes = p_data.get("nodes", [])
            connections = p_data.get("connections", [])
            p_slug = p_data.get("slug", "")
            p_name = (p_data.get("name", "") or "").lower()

            # Find the matching pipeline record
            target_pipeline = (
                pipeline_slug_map.get(p_slug)
                or pipeline_slug_map.get(p_name)
            )

            if target_pipeline:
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
                target_pipeline.drafts = [new_draft]
                matched_pipeline_ids.add(str(target_pipeline.id))

                # If this is the pipeline the user requested, save its data for canvas_state
                if target_pipeline.id == pipeline_id:
                    pipeline_data = p_data
            else:
                # Pipeline exists in remote but not locally — create it
                p_name_resolved = p_data.get("name", "") or p_slug or "Unnamed Pipeline"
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
                new_pipeline = Pipeline(
                    workspace_id=pipeline.workspace_id,
                    pipeline_project_id=pipeline.pipeline_project_id,
                    name=p_name_resolved,
                    status="draft",
                    environment="DEV",
                    owner_id=pipeline.owner_id,
                    created_by=pipeline.owner_id,
                    updated_by=pipeline.owner_id,
                    drafts=[new_draft],
                )
                self.db.add(new_pipeline)
                self.db.flush()
                matched_pipeline_ids.add(str(new_pipeline.id))

        # If the requested pipeline was not matched by slug, update it directly
        # with the best available data (first unmatched result or first result overall)
        if pipeline_data is None and all_pipeline_data:
            # Use the first pipeline data that wasn't matched to another local pipeline
            fallback_data = all_pipeline_data[0]
            for pd in all_pipeline_data:
                slug = pd.get("slug", "")
                if slug not in [re.sub(r"[^a-z0-9-]", "-", (p.name or "").lower()).strip("-")
                                for p in all_project_pipelines_for_update if str(p.id) != str(pipeline_id)]:
                    fallback_data = pd
                    break

            pipeline_data = fallback_data
            nodes = pipeline_data.get("nodes", [])
            connections = pipeline_data.get("connections", [])
            if nodes or connections:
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

        # Grant permissions on any newly created pipelines
        from app.services.resource_permission_service import ResourcePermissionService
        perm_service = ResourcePermissionService(self.db)
        # Get existing pipeline permissions for this user
        existing_perm_ids = set()
        from app.models.resource_permissions import ResourcePermission
        existing_perms = (
            self.db.query(ResourcePermission.resource_id)
            .filter(
                ResourcePermission.user_id == pipeline.owner_id,
                ResourcePermission.resource_type == "pipeline",
                ResourcePermission.deleted_at.is_(None),
            )
            .all()
        )
        existing_perm_ids = {str(r[0]) for r in existing_perms}
        # Grant editor on any new pipelines that were created during this pull
        for pid_str in matched_pipeline_ids:
            if pid_str not in existing_perm_ids and pid_str != str(pipeline_id):
                from uuid import UUID as _UUID
                perm_service.grant_editor(
                    workspace_id=pipeline.workspace_id,
                    user_id=pipeline.owner_id,
                    resource_type="pipeline",
                    resource_id=_UUID(pid_str),
                    granted_by=pipeline.owner_id,
                )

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
        """Resolve merge conflicts with GitHub Desktop-like semantics.

        Resolution behavior:
        - "theirs" (Accept Incoming): Updates local pipeline drafts to match remote.
          No commit to remote needed — just apply remote content locally.
        - "ours" (Keep Current): Keeps local content, pushes to remote so both sides match.
          Creates a commit on remote with local content.
        - "manual": User provides custom merged content, pushes to remote.

        If ALL resolutions are "theirs", no remote commit is needed (just local update).
        If ANY resolution is "ours" or "manual", a commit is pushed to remote.
        """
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

        # Determine branch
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
            if not project:
                branches = await client.list_branches()
                for b in branches:
                    if b.name in ("main", "master"):
                        current_branch = b.name
                        break

        # Determine if we need to push to remote
        needs_remote_push = any(
            r.resolution in ("ours", "manual") for r in resolutions
        )

        commit_sha = ""

        if needs_remote_push:
            # Build the resolved state: start with remote, apply "ours"/"manual" overrides
            # Get ALL remote file contents as the base
            file_tree = await client.get_file_tree(current_branch, "")
            remote_files: dict[str, str] = {}
            for fp in file_tree:
                file_path = fp["path"] if isinstance(fp, dict) else fp
                if file_path.startswith("."):
                    continue
                try:
                    remote_files[file_path] = await client.get_file_content(current_branch, file_path)
                except GitHubAPIError:
                    pass

            # Start with remote state as base
            resolved_files: dict[str, str] = dict(remote_files)

            # For "ours" resolutions, get local serialized content and override
            serializer = self.serializer_registry.get("pipeline")
            local_files: dict[str, str] = {}
            if serializer and pipeline.pipeline_project_id:
                all_project_pipelines = (
                    self.db.query(Pipeline)
                    .filter(
                        Pipeline.pipeline_project_id == pipeline.pipeline_project_id,
                        Pipeline.deleted_at.is_(None),
                    )
                    .all()
                )
                for p in all_project_pipelines:
                    result = serializer.serialize(p, "")
                    for f in result.files:
                        local_files[f.relative_path] = f.content

            for resolution in resolutions:
                conflict_path = self._conflict_id_to_path(resolution.conflict_id)
                if resolution.resolution == "ours":
                    # Override remote with local content
                    if conflict_path in local_files:
                        resolved_files[conflict_path] = local_files[conflict_path]
                elif resolution.resolution == "manual":
                    if not resolution.manual_content:
                        raise GitSyncServiceError(
                            f"Manual resolution for '{resolution.conflict_id}' requires manual_content"
                        )
                    resolved_files[conflict_path] = resolution.manual_content
                # "theirs" → remote content already in resolved_files (no override needed)

            # Build file changes
            file_changes: list[FileChange] = [
                FileChange(path=path, content=content)
                for path, content in resolved_files.items()
                if content
            ]

            # Commit to remote
            num_ours = sum(1 for r in resolutions if r.resolution in ("ours", "manual"))
            commit_message = f"Resolve conflicts: keep {num_ours} local change(s)"

            try:
                commit_sha = await client.create_commit(
                    branch=current_branch, files=file_changes, message=commit_message,
                )
            except GitHubAPIError as e:
                raise GitSyncServiceError(f"Failed to create merge commit: {e}")

        # Now update local pipeline drafts from the final resolved state
        # For "theirs" resolutions: apply remote content to local drafts
        # For "ours"/"manual": local already has the right content (or remote now matches)
        # In all cases, re-fetch from remote (which now has the resolved state) and deserialize
        try:
            file_tree = await client.get_file_tree(current_branch, "")
            all_files: dict[str, str] = {}
            for fp in file_tree:
                file_path = fp["path"] if isinstance(fp, dict) else fp
                if file_path.startswith("."):
                    continue
                try:
                    all_files[file_path] = await client.get_file_content(current_branch, file_path)
                except GitHubAPIError:
                    pass

            if all_files:
                # Deserialize ALL pipelines from the resolved remote state
                entity_dirs = self._group_files_by_entity(file_tree, "")
                for entity_dir, file_paths in entity_dirs.items():
                    entity_type = self._infer_entity_type(entity_dir, "")
                    if entity_type != "pipeline":
                        continue
                    files_for_entity: dict[str, str] = {}
                    for fp in file_paths:
                        if fp in all_files:
                            files_for_entity[fp] = all_files[fp]
                    if not files_for_entity:
                        continue

                    deserializer = self.deserializer_registry.get("pipeline")
                    if not deserializer:
                        continue
                    deser_result = deserializer.deserialize(files_for_entity, entity_dir)
                    if deser_result.entity_data:
                        nodes = deser_result.entity_data.get("nodes", [])
                        connections = deser_result.entity_data.get("connections", [])
                        p_slug = deser_result.entity_data.get("slug", "")
                        p_name = (deser_result.entity_data.get("name", "") or "").lower()

                        # Find matching local pipeline by slug/name
                        target = None
                        if pipeline.pipeline_project_id:
                            all_project = (
                                self.db.query(Pipeline)
                                .filter(
                                    Pipeline.pipeline_project_id == pipeline.pipeline_project_id,
                                    Pipeline.deleted_at.is_(None),
                                )
                                .all()
                            )
                            for p in all_project:
                                p_local_slug = re.sub(r"[^a-z0-9-]", "-", (p.name or "").lower()).strip("-")
                                if p_local_slug == p_slug or (p.name or "").lower() == p_name:
                                    target = p
                                    break

                        if target:
                            new_draft = {
                                "id": f"draft-resolved-{current_branch}",
                                "name": f"Resolved on {current_branch}",
                                "nodes": nodes,
                                "connections": connections,
                                "savedAt": datetime.now(timezone.utc).isoformat(),
                                "nodeCount": len(nodes),
                                "connectionCount": len(connections),
                                "status": "draft",
                            }
                            target.drafts = [new_draft]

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

        # Get latest commit SHA
        if not commit_sha:
            try:
                branches = await client.list_branches()
                for b in branches:
                    if b.name == current_branch:
                        commit_sha = b.last_commit_sha
                        break
            except Exception:
                pass

        return ExportResult(
            commit_sha=commit_sha,
            files_changed=len(resolutions),
            branch=current_branch,
            canvas_state=canvas_state,
        )

    def _conflict_id_to_path(self, conflict_id: str) -> str:
        """Convert a conflict ID back to a file path.

        Format: "conflict|{idx}|{file_path}" — pipe separator is unambiguous.
        Legacy format: "conflict-{idx}-{path-with-dashes}" — handled as fallback.
        """
        # New format: conflict|idx|path
        if "|" in conflict_id:
            parts = conflict_id.split("|", 2)
            if len(parts) >= 3:
                return parts[2]
        # Legacy format fallback
        parts = conflict_id.split("-", 2)
        if len(parts) >= 3:
            return parts[2].replace("-", "/")
        return conflict_id

    def _find_local_path_for_conflict(self, conflict_id: str, local_files: dict[str, str]) -> str:
        """Find the local file path matching a conflict ID."""
        # Direct extraction from new format
        path = self._conflict_id_to_path(conflict_id)
        if path in local_files:
            return path

        # Fallback: match by filename
        for local_path in local_files:
            if local_path == path:
                return local_path
            # Check if filename matches
            filename = local_path.rsplit("/", 1)[-1]
            path_filename = path.rsplit("/", 1)[-1]
            if filename and filename == path_filename:
                return local_path

        return path

    async def _find_remote_path_for_conflict(
        self, conflict_id: str, client, branch: str
    ) -> str:
        """Find the remote file path matching a conflict ID."""
        path = self._conflict_id_to_path(conflict_id)

        # Verify the path exists on remote
        try:
            await client.get_file_content(branch, path)
            return path
        except Exception:
            pass

        # Fallback: search by filename in tree
        try:
            filename = path.rsplit("/", 1)[-1]
            tree = await client.get_file_tree(branch, "")
            for fp in tree:
                fp_path = fp["path"] if isinstance(fp, dict) else fp
                if fp_path.endswith(f"/{filename}") or fp_path == filename:
                    return fp_path
        except Exception:
            pass

        return path
