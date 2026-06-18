"""
GitSyncService — top-level orchestration for all Git Sync operations.

All sync logic (export, import, promotion, branch management) is here.
Git-provider-specific operations are delegated to the client (BaseGitClient).
"""

import logging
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
    ChangeAction,
    DeserializationError,
    DeserializationResult,
    EntityChange,
    EntityChecksum,
    ExportResult,
    ImportAction,
    ImportResult,
    LockEntry,
    PromotionResult,
    SerializationResult,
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
    # PRIVATE HELPERS
    # ═══════════════════════════════════════════════════════════════════════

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
