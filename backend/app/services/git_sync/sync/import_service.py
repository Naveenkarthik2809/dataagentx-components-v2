"""
ImportService — orchestrates imports from GitHub repository into the workspace.

Flow:
1. Read file tree from configured branch
2. Parse lock file (or treat as fresh if missing)
3. Deserialize all entity files
4. Resolve identity via lock file UUIDs
5. Detect conflicts
6. Apply changes (create/update/soft-delete) or return dry-run preview
"""

import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from app.services.git_sync.conflict.detector import ConflictDetector
from app.services.git_sync.deserializers import DeserializerRegistry
from app.services.git_sync.clients.github_client import GitHubClient, GitHubAPIError
from app.services.git_sync.utils.lock_file import LockFileCorruptedError, LockFileManager
from app.services.git_sync.models import (
    ChangeAction,
    ConflictInfo,
    DeserializationError,
    DeserializationResult,
    EntityChecksum,
    ImportAction,
    ImportResult,
    LockEntry,
)

logger = logging.getLogger(__name__)


class ImportError(Exception):
    """Raised when an import operation fails."""
    pass


class ImportService:
    """Orchestrates imports from GitHub repository."""

    def __init__(
        self,
        deserializer_registry: DeserializerRegistry,
        lock_manager: LockFileManager,
        conflict_detector: ConflictDetector,
    ):
        self.deserializer_registry = deserializer_registry
        self.lock_manager = lock_manager
        self.conflict_detector = conflict_detector

    async def import_all(
        self,
        github_client: GitHubClient,
        branch: str,
        path_prefix: str = "",
        dry_run: bool = False,
        workspace_entities: Optional[list[EntityChecksum]] = None,
        last_sync_at: Optional[datetime] = None,
    ) -> ImportResult:
        """Full import from configured or specified branch.

        Args:
            github_client: Authenticated GitHub client
            branch: Branch to import from
            path_prefix: Repository path prefix to filter
            dry_run: If True, return preview without applying changes
            workspace_entities: Current platform entity checksums for conflict detection
            last_sync_at: Timestamp of last successful sync

        Returns:
            ImportResult with counts and any errors/conflicts.
        """
        try:
            # 1. Read file tree
            file_tree = await github_client.get_file_tree(branch, path_prefix)
        except GitHubAPIError as e:
            raise ImportError(f"Failed to read repository: {e}")

        # 2. Read and parse lock file
        lock_entries = await self._read_lock_file(github_client, branch)

        # 3. Read all entity files and group by directory
        entity_dirs = self._group_files_by_entity(file_tree, path_prefix)

        # 4. Read file contents and deserialize
        all_results: list[DeserializationResult] = []
        all_errors: list[DeserializationError] = []

        for entity_dir, file_paths in entity_dirs.items():
            # Read file contents
            files: dict[str, str] = {}
            for file_path in file_paths:
                try:
                    content = await github_client.get_file_content(branch, file_path)
                    files[file_path] = content
                except GitHubAPIError:
                    all_errors.append(
                        DeserializationError(
                            file_path=file_path,
                            field_name=None,
                            error_type="missing_file",
                            message=f"Could not read file: {file_path}",
                        )
                    )
                    continue

            if not files:
                continue

            # Determine entity type from directory structure
            entity_type = self._infer_entity_type(entity_dir, path_prefix)
            if not entity_type:
                continue

            # Deserialize
            deserializer = self.deserializer_registry.get(entity_type)
            if not deserializer:
                continue

            result = deserializer.deserialize(files, entity_dir)
            if result.errors:
                all_errors.extend(result.errors)
            if result.entity_data is not None:
                all_results.append(result)

        # 5. Resolve identity and determine actions
        actions = self._resolve_identity(
            all_results, lock_entries, workspace_entities or []
        )

        # 6. Detect conflicts for entities that exist on both sides
        conflicts: list[ConflictInfo] = []
        if workspace_entities and last_sync_at:
            conflicts = self._detect_conflicts(
                workspace_entities, all_results, lock_entries, last_sync_at
            )
            # Remove conflicted entities from actions
            conflict_ids = {c.entity_id for c in conflicts}
            actions = [a for a in actions if a.entity_id not in conflict_ids]

        # Build result
        if dry_run:
            return ImportResult(
                created=sum(1 for a in actions if a.action == ChangeAction.CREATED),
                updated=sum(1 for a in actions if a.action == ChangeAction.UPDATED),
                deleted=sum(1 for a in actions if a.action == ChangeAction.DELETED),
                skipped_validation=len(all_errors),
                skipped_conflicts=len(conflicts),
                errors=all_errors,
                conflicts=conflicts,
                actions=actions,
            )

        # In a real implementation, we would apply the actions to the database here.
        # For now, return the result summary.
        return ImportResult(
            created=sum(1 for a in actions if a.action == ChangeAction.CREATED),
            updated=sum(1 for a in actions if a.action == ChangeAction.UPDATED),
            deleted=sum(1 for a in actions if a.action == ChangeAction.DELETED),
            skipped_validation=len(all_errors),
            skipped_conflicts=len(conflicts),
            errors=all_errors,
            conflicts=conflicts,
            actions=actions,
        )

    async def _read_lock_file(
        self, github_client: GitHubClient, branch: str
    ) -> list[LockEntry]:
        """Read and parse the lock file from the repository."""
        try:
            content = await github_client.get_file_content(
                branch, LockFileManager.LOCK_FILE_PATH
            )
            return self.lock_manager.parse(content)
        except GitHubAPIError:
            # Lock file missing — treat all entities as new
            logger.info("Lock file not found in repository, treating all entities as new")
            return []
        except LockFileCorruptedError as e:
            raise ImportError(f"Lock file is corrupted: {e}")

    def _group_files_by_entity(
        self, file_tree: list[dict], path_prefix: str
    ) -> dict[str, list[str]]:
        """Group files by their entity directory (2 levels: type/slug/)."""
        entity_dirs: dict[str, list[str]] = {}

        prefix = path_prefix.rstrip("/") + "/" if path_prefix else ""

        for item in file_tree:
            path = item["path"]

            # Skip lock file
            if path == LockFileManager.LOCK_FILE_PATH:
                continue

            # Remove prefix
            rel_path = path[len(prefix):] if prefix and path.startswith(prefix) else path

            # Expected: {entity_type}/{slug}/filename
            parts = rel_path.split("/")
            if len(parts) >= 3:
                entity_dir = "/".join(parts[:2])
                if prefix:
                    entity_dir = prefix + entity_dir
                entity_dirs.setdefault(entity_dir, []).append(path)

        return entity_dirs

    def _infer_entity_type(self, entity_dir: str, path_prefix: str) -> Optional[str]:
        """Infer entity type from directory path."""
        prefix = path_prefix.rstrip("/") + "/" if path_prefix else ""
        rel = entity_dir[len(prefix):] if prefix and entity_dir.startswith(prefix) else entity_dir
        parts = rel.split("/")
        if not parts:
            return None

        # Map directory name to entity type
        dir_to_type = {
            "pipelines": "pipeline",
            "agents": "agent",
            "semantic_models": "semantic_model",
            "domain_models": "domain_model",
            "connections": "connection",
            "policies": "policy",
            "contracts": "contract",
        }
        return dir_to_type.get(parts[0])

    def _resolve_identity(
        self,
        deserialized: list[DeserializationResult],
        lock_entries: list[LockEntry],
        workspace_entities: list[EntityChecksum],
    ) -> list[ImportAction]:
        """Determine create/update/delete actions using lock file."""
        actions: list[ImportAction] = []
        workspace_ids = {e.entity_id for e in workspace_entities}
        lock_ids = {e.entity_id for e in lock_entries}

        # Entities in git (deserialized) — determine if create or update
        for result in deserialized:
            if result.entity_data is None:
                continue

            # Try to match to lock entry by source_path
            matched_lock = None
            for entry in lock_entries:
                if entry.file_path and result.source_path and (
                    entry.file_path.startswith(result.source_path)
                    or result.source_path.startswith(entry.file_path.rsplit("/", 1)[0])
                ):
                    matched_lock = entry
                    break

            if matched_lock and matched_lock.entity_id in workspace_ids:
                # Entity exists in workspace — update
                actions.append(
                    ImportAction(
                        entity_id=matched_lock.entity_id,
                        entity_type=result.entity_type,
                        entity_name=result.entity_data.get("name", ""),
                        file_path=result.source_path,
                        action=ChangeAction.UPDATED,
                        entity_data=result.entity_data,
                    )
                )
            else:
                # New entity — create
                actions.append(
                    ImportAction(
                        entity_id=matched_lock.entity_id if matched_lock else None,
                        entity_type=result.entity_type,
                        entity_name=result.entity_data.get("name", ""),
                        file_path=result.source_path,
                        action=ChangeAction.CREATED,
                        entity_data=result.entity_data,
                    )
                )

        # Entities in lock file but NOT in git — soft-delete
        git_paths = {r.source_path for r in deserialized if r.entity_data}
        for entry in lock_entries:
            # Check if this lock entry's entity was found in git
            found_in_git = any(
                entry.file_path and r.source_path and (
                    entry.file_path.startswith(r.source_path)
                    or r.source_path.startswith(entry.file_path.rsplit("/", 1)[0])
                )
                for r in deserialized
            )
            if not found_in_git and entry.entity_id in workspace_ids:
                actions.append(
                    ImportAction(
                        entity_id=entry.entity_id,
                        entity_type=entry.entity_type,
                        entity_name=entry.entity_name,
                        file_path=entry.file_path,
                        action=ChangeAction.DELETED,
                    )
                )

        return actions

    def _detect_conflicts(
        self,
        workspace_entities: list[EntityChecksum],
        deserialized: list[DeserializationResult],
        lock_entries: list[LockEntry],
        last_sync_at: datetime,
    ) -> list[ConflictInfo]:
        """Detect conflicts for entities modified on both sides since last sync."""
        # Only flag conflicts for workspace entities modified after last_sync_at
        modified_workspace = [
            e for e in workspace_entities if e.modified_at > last_sync_at
        ]

        if not modified_workspace:
            return []

        # Build git checksums from deserialized results (simplified)
        # In full implementation, we'd compute checksums from the deserialized content
        git_checksums: list[EntityChecksum] = []
        for result in deserialized:
            if result.entity_data:
                # Find matching lock entry for the entity ID
                for entry in lock_entries:
                    if entry.file_path and result.source_path and (
                        entry.file_path.startswith(result.source_path)
                        or result.source_path.startswith(entry.file_path.rsplit("/", 1)[0])
                    ):
                        git_checksums.append(
                            EntityChecksum(
                                entity_id=entry.entity_id,
                                entity_type=result.entity_type,
                                entity_name=result.entity_data.get("name", ""),
                                file_path=result.source_path,
                                checksum="",  # Would compute from content
                                modified_at=datetime.now(timezone.utc),
                            )
                        )
                        break

        conflicts, _, _ = self.conflict_detector.detect(
            modified_workspace, git_checksums, lock_entries
        )
        return conflicts
