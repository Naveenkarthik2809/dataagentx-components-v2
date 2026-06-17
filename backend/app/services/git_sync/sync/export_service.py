"""
ExportService — orchestrates manual and auto-sync exports to GitHub.

Flow:
1. Validate config exists, status != syncing
2. Set status = syncing
3. Serialize all entities (or specific changed ones)
4. Generate lock file
5. Post-serialization security scan
6. Create single commit via GitHub client
7. Update config: status = idle, last_sync_at, last_commit_sha
"""

import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from app.services.git_sync.utils.commit_message import CommitMessageGenerator
from app.services.git_sync.clients.github_client import FileChange, GitHubClient
from app.services.git_sync.utils.lock_file import LockFileManager
from app.services.git_sync.models import (
    EntityChange,
    ExportResult,
    LockEntry,
    SerializationResult,
)
from app.services.git_sync.serializers import SerializerRegistry

logger = logging.getLogger(__name__)


class ExportError(Exception):
    """Raised when an export operation fails."""
    pass


class ExportService:
    """Orchestrates manual and auto-sync exports."""

    # Fields that should never appear in serialized output
    SENSITIVE_VALUE_PATTERNS = [
        "ghp_",  # GitHub PAT
        "gho_",  # GitHub OAuth
        "sk-",   # API keys
        "-----BEGIN",  # Private keys
    ]

    def __init__(
        self,
        serializer_registry: SerializerRegistry,
        lock_manager: LockFileManager,
        commit_message_generator: CommitMessageGenerator,
    ):
        self.serializer_registry = serializer_registry
        self.lock_manager = lock_manager
        self.commit_message_generator = commit_message_generator

    async def export_all(
        self,
        entities: list[tuple[str, object]],  # [(entity_type, entity_obj), ...]
        github_client: GitHubClient,
        branch: str,
        path_prefix: str = "",
        commit_prefix: str = "[dataagentx]",
        commit_message: Optional[str] = None,
        existing_lock_entries: Optional[list[LockEntry]] = None,
    ) -> ExportResult:
        """Full workspace export to configured branch.

        Args:
            entities: List of (entity_type, entity_object) tuples
            github_client: Authenticated GitHub client
            branch: Target branch
            path_prefix: Repository path prefix
            commit_prefix: Prefix for commit messages
            commit_message: Optional custom commit message (1-72 chars)
            existing_lock_entries: Current lock file entries (for updating)

        Returns:
            ExportResult with commit SHA and files changed.
        """
        # Validate custom commit message
        if commit_message is not None:
            if len(commit_message) < 1 or len(commit_message) > 72:
                raise ExportError(
                    "Commit message must be between 1 and 72 characters"
                )

        # Serialize all entities
        serialization_results: list[SerializationResult] = []
        for entity_type, entity in entities:
            serializer = self.serializer_registry.get(entity_type)
            if serializer is None:
                logger.warning(f"No serializer for entity type: {entity_type}")
                continue
            result = serializer.serialize(entity, path_prefix)
            serialization_results.append(result)

        # Build lock file entries
        lock_entries = existing_lock_entries or []
        for result in serialization_results:
            metadata_file = next(
                (f for f in result.files if f.extension == ".yaml"), None
            )
            file_path = metadata_file.relative_path if metadata_file else ""
            entity_name = ""
            # Get name from the entity (from the first file's path)
            if result.files:
                entity_name = result.entity_slug

            lock_entries = self.lock_manager.update_entry(
                lock_entries,
                entity_id=result.entity_id,
                new_path=file_path,
                new_name=entity_name,
                new_checksum=result.checksum,
                entity_type=result.entity_type,
            )

        # Generate lock file content
        lock_content = self.lock_manager.generate(lock_entries)

        # Collect all files for commit
        file_changes: list[FileChange] = []
        for result in serialization_results:
            for f in result.files:
                file_changes.append(
                    FileChange(path=f.relative_path, content=f.content)
                )

        # Add lock file
        file_changes.append(
            FileChange(
                path=LockFileManager.LOCK_FILE_PATH,
                content=lock_content,
            )
        )

        # Post-serialization security scan
        self._validate_no_secrets(file_changes)

        # Generate commit message
        if commit_message is None:
            # Build EntityChange list for message generation
            changes = [
                EntityChange(
                    entity_id=r.entity_id,
                    entity_type=r.entity_type,
                    entity_name=r.entity_slug,
                    action=EntityChange.__dataclass_fields__["action"].default
                    if hasattr(EntityChange.__dataclass_fields__["action"], "default")
                    else "updated",
                    timestamp=datetime.now(timezone.utc),
                )
                for r in serialization_results
            ]
            from app.services.git_sync.models import ChangeAction
            for c in changes:
                c.action = ChangeAction.UPDATED
            commit_message = self.commit_message_generator.generate(
                changes, commit_prefix
            )

        # Commit to GitHub
        commit_sha = await github_client.create_commit(
            branch=branch,
            files=file_changes,
            message=commit_message,
        )

        return ExportResult(
            commit_sha=commit_sha,
            files_changed=len(file_changes),
            branch=branch,
        )

    async def export_entities(
        self,
        entity_changes: list[tuple[str, object]],  # [(entity_type, entity_obj), ...]
        github_client: GitHubClient,
        branch: str,
        path_prefix: str = "",
        commit_prefix: str = "[dataagentx]",
        commit_message: str = "",
        existing_lock_entries: Optional[list[LockEntry]] = None,
    ) -> ExportResult:
        """Export specific changed entities (used by auto-sync).

        Same logic as export_all but for a subset of entities.
        """
        return await self.export_all(
            entities=entity_changes,
            github_client=github_client,
            branch=branch,
            path_prefix=path_prefix,
            commit_prefix=commit_prefix,
            commit_message=commit_message if commit_message else None,
            existing_lock_entries=existing_lock_entries,
        )

    def _validate_no_secrets(self, file_changes: list[FileChange]) -> None:
        """Scan serialized output for known secret patterns before committing."""
        for fc in file_changes:
            if fc.action == "delete":
                continue
            for pattern in self.SENSITIVE_VALUE_PATTERNS:
                if pattern in fc.content:
                    raise ExportError(
                        f"Security scan failed: potential secret detected in {fc.path}. "
                        f"Export aborted."
                    )
