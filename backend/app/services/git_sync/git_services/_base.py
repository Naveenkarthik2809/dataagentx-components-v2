"""
GitServiceBase — Shared base class for all git-sync sub-services.

Contains common utilities: client resolution, token extraction, secrets
validation, lock file operations, serializer/deserializer registries.
"""

import re
import logging
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

import yaml
from sqlalchemy.orm import Session

from app.models.workspace_service_configs import WorkspaceServiceConfig
from app.services.git_sync.clients.factory import build_git_client
from app.services.git_sync.clients.github_client import FileChange, GitHubAPIError
from app.services.git_sync.deserializers import build_default_deserializer_registry
from app.services.git_sync.models import (
    ChangeAction,
    DeserializationError,
    DeserializationResult,
    ImportAction,
    LockEntry,
)
from app.services.git_sync.serializers import build_default_registry
from app.services.git_sync.utils.commit_message import CommitMessageGenerator
from app.services.git_sync.utils.lock_file import LockFileCorruptedError, LockFileManager

logger = logging.getLogger(__name__)


class GitSyncServiceError(Exception):
    """Raised when a git-sync service operation fails."""
    pass


class GitServiceBase:
    """Shared base class for all git-sync sub-services.

    Provides client resolution, token extraction, secrets validation,
    lock file operations, and serializer/deserializer registry access.
    """

    SENSITIVE_VALUE_PATTERNS = ["ghp_", "gho_", "glpat-", "sk-", "-----BEGIN"]

    def __init__(self, db: Session):
        self.db = db
        self.lock_manager = LockFileManager()
        self.commit_message_generator = CommitMessageGenerator()
        self.serializer_registry = build_default_registry()
        self.deserializer_registry = build_default_deserializer_registry()

    # ─── Client Resolution ────────────────────────────────────────────────

    async def _get_pipeline_git_client(self, pipeline_id: UUID) -> tuple:
        """Resolve pipeline_id → Pipeline → PipelineProject → git client.

        Returns:
            Tuple of (client, config_data dict).

        Raises:
            GitSyncServiceError: If the pipeline is not found, has no project,
                no git config, or no valid credentials.
        """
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

        record = self._get_config_record_for_provider(
            pipeline_project.workspace_id, pipeline_project.git_provider
        )
        if not record:
            raise GitSyncServiceError(
                f"No active {pipeline_project.git_provider} configuration found for this workspace"
            )
        token = self._get_token(record)
        repo_owner, repo_name = self._parse_repo_url(pipeline_project.repository_url)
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

    # ─── Token & Config Resolution ────────────────────────────────────────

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
        """Extract token from workspace service config credentials."""
        credentials = record.credentials or {}
        token = credentials.get("access_token") or credentials.get("token", "")
        if not token:
            raise GitSyncServiceError("No Git provider token configured")
        return token

    # ─── URL Parsing ──────────────────────────────────────────────────────

    def _parse_repo_url(self, repository_url: str) -> tuple[str, str]:
        """Parse a repository URL into (owner, name) parts."""
        url = repository_url.rstrip("/")
        if url.endswith(".git"):
            url = url[:-4]
        parts = url.split("/")
        if len(parts) < 2:
            raise GitSyncServiceError(f"Cannot parse repository URL: '{repository_url}'")
        repo_name = parts[-1]
        repo_owner = parts[-2]
        if not repo_owner or not repo_name:
            raise GitSyncServiceError(f"Cannot parse repository URL: '{repository_url}'")
        return repo_owner, repo_name

    # ─── Security ─────────────────────────────────────────────────────────

    def _validate_no_secrets(self, file_changes: list[FileChange]) -> None:
        """Scan file changes for potential secrets."""
        for fc in file_changes:
            if fc.action == "delete":
                continue
            for pattern in self.SENSITIVE_VALUE_PATTERNS:
                if pattern in fc.content:
                    raise GitSyncServiceError(
                        f"Security scan failed: potential secret detected in {fc.path}. Export aborted."
                    )

    # ─── Pipeline Name Validation ─────────────────────────────────────────

    def _validate_pipeline_name(self, name: str) -> None:
        """Validate pipeline name meets naming rules."""
        if not name or len(name) > 100:
            raise GitSyncServiceError("Pipeline name must be between 1 and 100 characters")
        if not re.match(r"^[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]$", name) and len(name) > 1:
            raise GitSyncServiceError(
                "Pipeline name must contain only alphanumeric characters and hyphens, "
                "and must not start or end with a hyphen"
            )
        if len(name) == 1 and not re.match(r"^[a-zA-Z0-9]$", name):
            raise GitSyncServiceError(
                "Pipeline name must contain only alphanumeric characters and hyphens"
            )

    # ─── Lock File ────────────────────────────────────────────────────────

    async def _read_lock_file(self, client, branch: str) -> list[LockEntry]:
        """Read and parse the lock file from the remote repo."""
        try:
            content = await client.get_file_content(branch, LockFileManager.LOCK_FILE_PATH)
            return self.lock_manager.parse(content)
        except GitHubAPIError:
            return []
        except LockFileCorruptedError as e:
            raise GitSyncServiceError(f"Lock file is corrupted: {e}")

    # ─── File Grouping & Entity Detection ─────────────────────────────────

    def _group_files_by_entity(self, file_tree: list[dict], path_prefix: str) -> dict[str, list[str]]:
        """Group file tree entries by entity directory (type/slug)."""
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
        """Infer entity type from a directory path."""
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

    # ─── Import Action Resolution ─────────────────────────────────────────

    def _resolve_import_actions(
        self, deserialized: list[DeserializationResult], lock_entries: list[LockEntry],
    ) -> list[ImportAction]:
        """Determine create/update/delete actions by comparing deserialized data with lock file."""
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
