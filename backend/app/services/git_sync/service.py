"""
GitSyncService — top-level orchestration layer for Git Sync operations.

Wires together ExportService, ImportService, PromotionService, BranchManager,
ConflictResolver, and handles configuration CRUD.
"""

import logging
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.workspace_service_configs import WorkspaceServiceConfig
from app.services.git_sync.sync.branch_manager import BranchManager
from app.services.git_sync.utils.commit_message import CommitMessageGenerator
from app.services.git_sync.config import GitSyncConfigData
from app.services.git_sync.conflict.detector import ConflictDetector
from app.services.git_sync.conflict.resolver import ConflictResolver
from app.services.git_sync.deserializers import build_default_deserializer_registry
from app.services.git_sync.sync.export_service import ExportError, ExportService
from app.services.git_sync.clients.factory import build_git_client
from app.services.git_sync.clients.github_client import GitHubAPIError
from app.services.git_sync.sync.import_service import ImportError as GitImportError
from app.services.git_sync.sync.import_service import ImportService
from app.services.git_sync.utils.lock_file import LockFileManager
from app.services.git_sync.models import ExportResult, ImportResult, PromotionResult
from app.services.git_sync.sync.promotion_service import PromotionError, PromotionService
from app.services.git_sync.serializers import build_default_registry

logger = logging.getLogger(__name__)


class GitSyncServiceError(Exception):
    """Raised when a git-sync service operation fails."""
    pass


class GitSyncService:
    """Top-level orchestration for all Git Sync operations."""

    def __init__(self, db: Session):
        self.db = db
        self.lock_manager = LockFileManager()
        self.conflict_detector = ConflictDetector()
        self.conflict_resolver = ConflictResolver()
        self.commit_message_generator = CommitMessageGenerator()
        self.serializer_registry = build_default_registry()
        self.deserializer_registry = build_default_deserializer_registry()

    # ─── Configuration ────────────────────────────────────────────────────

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
        # Validate config
        validated = GitSyncConfigData.model_validate(config_data)

        # Get token from existing record or from input
        record = self._get_config_record(workspace_id)
        token = ""
        if record:
            credentials = record.credentials or {}
            token = credentials.get("access_token") or credentials.get("token", "")

        # Validate write access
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

        # Save config
        if record:
            record.config = {**record.config, **validated.model_dump(exclude_none=True)}
            record.updated_by = user_id
            record.updated_at = datetime.now(timezone.utc)
        else:
            record = WorkspaceServiceConfig(
                workspace_id=workspace_id,
                service_type="github",
                name="Git Sync",
                auth_method="oauth",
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

    # ─── Export ───────────────────────────────────────────────────────────

    async def trigger_export(
        self,
        workspace_id: UUID,
        user_id: UUID,
        commit_message: Optional[str] = None,
    ) -> ExportResult:
        """Trigger a manual export to GitHub."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        if config.sync_status == "syncing":
            raise GitSyncServiceError("An export is already in progress")

        # Set status to syncing
        self._update_status(record, "syncing")

        try:
            token = self._get_token(record)
            client = self._build_client(record, config)

            # Load all workspace entities
            entities = self._load_all_entities(workspace_id)

            export_service = ExportService(
                self.serializer_registry,
                self.lock_manager,
                self.commit_message_generator,
            )

            result = await export_service.export_all(
                entities=entities,
                github_client=client,
                branch=config.branch,
                path_prefix=config.path_prefix,
                commit_prefix=config.commit_prefix,
                commit_message=commit_message,
            )

            # Update config on success
            self._update_status(record, "idle")
            record.config = {
                **record.config,
                "last_sync_at": datetime.now(timezone.utc).isoformat(),
                "last_commit_sha": result.commit_sha,
            }
            self.db.commit()

            return result

        except (ExportError, GitHubAPIError) as e:
            self._update_status(record, "error", str(e))
            raise GitSyncServiceError(str(e))

    # ─── Import ───────────────────────────────────────────────────────────

    async def trigger_import(
        self,
        workspace_id: UUID,
        branch: Optional[str] = None,
        dry_run: bool = False,
    ) -> ImportResult:
        """Trigger an import from GitHub."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        target_branch = branch or config.branch
        token = self._get_token(record)
        client = self._build_client(record, config)

        import_service = ImportService(
            self.deserializer_registry,
            self.lock_manager,
            self.conflict_detector,
        )

        try:
            result = await import_service.import_all(
                github_client=client,
                branch=target_branch,
                path_prefix=config.path_prefix,
                dry_run=dry_run,
                last_sync_at=config.last_sync_at,
            )
            return result
        except GitImportError as e:
            raise GitSyncServiceError(str(e))

    # ─── Pull ─────────────────────────────────────────────────────────────

    async def trigger_pull(
        self,
        workspace_id: UUID,
        branch: Optional[str] = None,
    ) -> ImportResult:
        """Manual pull — delegates to import with conflict detection."""
        return await self.trigger_import(workspace_id, branch=branch, dry_run=False)

    # ─── Promotion ────────────────────────────────────────────────────────

    async def trigger_promote(
        self,
        workspace_id: UUID,
        target_branch: str,
    ) -> PromotionResult:
        """Create a promotion PR from workspace branch to target branch."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        token = self._get_token(record)
        client = self._build_client(record, config)

        promotion_service = PromotionService(client, config.commit_prefix)

        try:
            result = await promotion_service.promote(
                head_branch=config.branch,
                target_branch=target_branch,
            )
            return result
        except PromotionError as e:
            raise GitSyncServiceError(str(e))

    # ─── Branches ─────────────────────────────────────────────────────────

    async def list_branches(self, workspace_id: UUID) -> list[dict]:
        """List repository branches."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        token = self._get_token(record)
        client = self._build_client(record, config)

        branch_manager = BranchManager(client)
        branches = await branch_manager.list_branches()
        return [
            {
                "name": b.name,
                "last_commit_sha": b.last_commit_sha,
                "ahead": b.ahead,
                "behind": b.behind,
                "environment_binding": b.environment_binding,
            }
            for b in branches
        ]

    async def get_commit_history(
        self, workspace_id: UUID, branch: str, page: int = 1
    ) -> list[dict]:
        """Get commit history for a branch."""
        record = self._get_config_record(workspace_id)
        if not record:
            raise GitSyncServiceError("Git sync has not been configured")

        config = GitSyncConfigData.model_validate(record.config)
        token = self._get_token(record)
        client = self._build_client(record, config)

        branch_manager = BranchManager(client)
        commits = await branch_manager.get_commit_history(branch, page=page)
        return [
            {
                "sha": c.sha,
                "message": c.message,
                "author": c.author,
                "date": c.date.isoformat(),
            }
            for c in commits
        ]

    # ─── Conflicts ────────────────────────────────────────────────────────

    def list_conflicts(self, workspace_id: UUID) -> list[dict]:
        """List unresolved conflicts."""
        from app.models.git_sync import GitSyncConflict

        conflicts = (
            self.db.query(GitSyncConflict)
            .filter(
                GitSyncConflict.workspace_id == workspace_id,
                GitSyncConflict.resolved_at.is_(None),
            )
            .all()
        )
        return [
            {
                "id": str(c.id),
                "entity_id": str(c.entity_id),
                "entity_type": c.entity_type,
                "file_path": c.file_path,
                "platform_checksum": c.platform_checksum,
                "git_checksum": c.git_checksum,
                "platform_modified_at": c.platform_modified_at.isoformat(),
                "git_modified_at": c.git_modified_at.isoformat(),
                "created_at": c.created_at.isoformat(),
            }
            for c in conflicts
        ]

    def resolve_conflict(
        self, conflict_id: UUID, strategy: str, user_id: UUID, merged_content: Optional[dict] = None
    ) -> dict:
        """Resolve a conflict with the given strategy."""
        from app.models.git_sync import GitSyncConflict

        conflict_record = self.db.query(GitSyncConflict).filter(
            GitSyncConflict.id == conflict_id,
        ).first()

        if not conflict_record:
            raise GitSyncServiceError("Conflict not found")

        if strategy not in ("platform_wins", "git_wins", "manual", "skip"):
            raise GitSyncServiceError(f"Invalid resolution strategy: {strategy}")

        conflict_record.resolution_strategy = strategy
        conflict_record.resolved_at = datetime.now(timezone.utc)
        conflict_record.resolved_by = user_id
        self.db.commit()

        return {"status": "resolved", "strategy": strategy}

    # ─── Private Helpers ──────────────────────────────────────────────────

    def _get_config_record(self, workspace_id: UUID) -> Optional[WorkspaceServiceConfig]:
        """Get the workspace's GitHub or GitLab service config record.

        This is the single record that holds both the credentials (token)
        and the git-sync settings (repo, branch, status) in its config JSONB.
        """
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
        """Extract GitHub/GitLab token from config record credentials."""
        credentials = record.credentials or {}
        token = credentials.get("access_token") or credentials.get("token", "")
        if not token:
            raise GitSyncServiceError("No Git provider token configured")
        return token

    def _build_client(self, record: WorkspaceServiceConfig, config: GitSyncConfigData):
        """Build the appropriate Git client (GitHub or GitLab) from config."""
        token = self._get_token(record)
        return build_git_client(
            provider=config.provider,
            token=token,
            repo_owner=config.repo_owner,
            repo_name=config.repo_name,
            base_url=config.api_base_url,
        )

    def _update_status(
        self, record: WorkspaceServiceConfig, status: str, error_msg: Optional[str] = None
    ) -> None:
        """Update sync status in the config JSONB."""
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

    def _load_all_entities(self, workspace_id: UUID) -> list[tuple[str, Any]]:
        """Load all syncable entities from the workspace."""
        from app.models.agents import Agent
        from app.models.pipelines import Pipeline
        from app.models.reports import Contract
        from app.models.rules import Policy
        from app.models.semantic import DomainModel, SemanticModel

        entities = []

        # Load each entity type
        type_model_map = [
            ("pipeline", Pipeline),
            ("agent", Agent),
            ("semantic_model", SemanticModel),
            ("domain_model", DomainModel),
            ("policy", Policy),
            ("contract", Contract),
        ]

        for entity_type, model_class in type_model_map:
            records = (
                self.db.query(model_class)
                .filter(
                    model_class.workspace_id == workspace_id,
                    model_class.deleted_at.is_(None),
                )
                .all()
            )
            for record in records:
                entities.append((entity_type, record))

        return entities
