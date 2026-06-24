"""
BranchService — Handles branch operations: switch, create, list, history, diff.
"""

from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from app.services.git_sync.git_services._base import GitServiceBase, GitSyncServiceError
from app.services.git_sync.clients.github_client import GitHubAPIError
from app.services.git_sync.models import (
    BranchInfo,
    DiffFile,
    DiffResult,
    ImportResult,
)


class BranchService(GitServiceBase):
    """Handles branch switching, creation, listing, commit history, and diff."""

    async def pipeline_switch_branch(
        self,
        pipeline_id: UUID,
        target_branch: str,
    ) -> ImportResult:
        """Switch a pipeline to a different branch using the pipeline deserializer."""
        from app.models.pipeline_projects import PipelineProject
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

        pipeline_project = (
            self.db.query(PipelineProject)
            .filter(
                PipelineProject.id == pipeline.pipeline_project_id,
                PipelineProject.deleted_at.is_(None),
            )
            .first()
        ) if pipeline.pipeline_project_id else None

        try:
            file_tree = await client.get_file_tree(target_branch, "")
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to read branch '{target_branch}': {e}")

        all_files: dict[str, str] = {}
        for fp in file_tree:
            file_path = fp["path"] if isinstance(fp, dict) else fp
            try:
                all_files[file_path] = await client.get_file_content(target_branch, file_path)
            except GitHubAPIError:
                pass

        deserializer_instance = PipelineDeserializer()
        result = deserializer_instance.deserialize(all_files, "")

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

        if pipeline_project:
            pipeline_project.current_branch = target_branch
            self.db.flush()

        self.db.commit()

        return ImportResult(
            created=0,
            updated=1,
            deleted=0,
            skipped_validation=len(result.errors),
            skipped_conflicts=0,
            errors=result.errors,
            conflicts=[],
            actions=[],
            canvas_state={"nodes": nodes, "connections": connections},
        )

    async def pipeline_create_branch(
        self,
        pipeline_id: UUID,
        source_branch: str,
        new_branch_name: str,
    ) -> BranchInfo:
        """Create a new branch on the pipeline's remote repository."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        existing_branches = await client.list_branches()
        for branch in existing_branches:
            if branch.name == new_branch_name:
                raise GitSyncServiceError(
                    f"Branch '{new_branch_name}' already exists on the repository"
                )

        result = await client.create_branch(source_branch, new_branch_name)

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

    async def pipeline_list_branches(self, pipeline_id: UUID) -> list[dict]:
        """List all branches for a pipeline's repository with ahead/behind counts."""
        import asyncio

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)
        branches = await client.list_branches()

        main_branch = "main"
        for b in branches:
            if b.name in ("main", "master"):
                main_branch = b.name
                break

        # Fetch ahead/behind counts in parallel instead of sequentially
        non_main_branches = [b for b in branches[:100] if b.name != main_branch]

        async def compare_one(b: BranchInfo) -> dict:
            try:
                comp = await client.compare_branches(main_branch, b.name)
                return {"name": b.name, "ahead": comp.get("ahead_by", 0), "behind": comp.get("behind_by", 0)}
            except Exception:
                return {"name": b.name, "ahead": 0, "behind": 0}

        comparisons = await asyncio.gather(
            *[compare_one(b) for b in non_main_branches],
            return_exceptions=True,
        )

        # Build lookup from comparison results
        comparison_map: dict[str, dict] = {}
        for comp in comparisons:
            if isinstance(comp, dict):
                comparison_map[comp["name"]] = comp

        result = []
        for b in branches[:100]:
            if b.name == main_branch:
                result.append({
                    "name": b.name,
                    "last_commit_sha": b.last_commit_sha,
                    "ahead": b.ahead,
                    "behind": b.behind,
                })
            else:
                comp_data = comparison_map.get(b.name, {})
                result.append({
                    "name": b.name,
                    "last_commit_sha": b.last_commit_sha,
                    "ahead": comp_data.get("ahead", 0),
                    "behind": comp_data.get("behind", 0),
                })
        return result

    async def pipeline_commit_history(
        self,
        pipeline_id: UUID,
        branch: Optional[str] = None,
        page: int = 1,
        per_page: int = 30,
    ) -> list[dict]:
        """Get commit history for a pipeline's repository branch."""
        from app.models.pipeline_projects import PipelineProject
        from app.models.pipelines import Pipeline

        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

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

    async def pipeline_get_diff(
        self,
        pipeline_id: UUID,
        base_ref: str,
        head_ref: str,
    ) -> DiffResult:
        """Get the diff between two refs for a pipeline's repository."""
        client, _config_data = await self._get_pipeline_git_client(pipeline_id)

        try:
            raw_diff = await client.get_diff(base_ref, head_ref)
        except GitHubAPIError as e:
            raise GitSyncServiceError(f"Failed to retrieve diff: {e}")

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

        return DiffResult(files=diff_files, base_ref=base_ref, head_ref=head_ref)
