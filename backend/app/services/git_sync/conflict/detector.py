"""
ConflictDetector — three-way checksum comparison for detecting sync conflicts.

Conflict logic:
- Both platform and git checksums differ from lock checksum → CONFLICT
- Only platform differs → safe to push (platform_only)
- Only git differs → safe to pull (git_only)
- Neither differs → no change
- Missing lock entry but entity exists on both sides → CONFLICT
"""

from datetime import datetime, timezone

from app.services.git_sync.models import ConflictInfo, EntityChecksum, LockEntry


class ConflictDetector:
    """Detects conflicts using three-way checksum comparison."""

    def detect(
        self,
        platform_entities: list[EntityChecksum],
        git_entities: list[EntityChecksum],
        lock_entries: list[LockEntry],
    ) -> tuple[list[ConflictInfo], list[EntityChecksum], list[EntityChecksum]]:
        """Detect conflicts between platform and git using the lock file as base.

        Returns:
            - conflicts: entities modified on both sides
            - platform_only: entities only modified on platform (safe to push)
            - git_only: entities only modified on git (safe to pull)
        """
        conflicts: list[ConflictInfo] = []
        platform_only: list[EntityChecksum] = []
        git_only: list[EntityChecksum] = []

        # Build lookups
        lock_by_id = {entry.entity_id: entry for entry in lock_entries}
        platform_by_id = {e.entity_id: e for e in platform_entities}
        git_by_id = {e.entity_id: e for e in git_entities}

        # Also build lookup by type+name for entities without lock entries
        git_by_type_name = {
            (e.entity_type, e.entity_name): e for e in git_entities
        }
        platform_by_type_name = {
            (e.entity_type, e.entity_name): e for e in platform_entities
        }

        # Check all entity IDs present in either platform or git
        all_ids = set(platform_by_id.keys()) | set(git_by_id.keys())

        for entity_id in all_ids:
            platform_entity = platform_by_id.get(entity_id)
            git_entity = git_by_id.get(entity_id)
            lock_entry = lock_by_id.get(entity_id)

            if platform_entity and git_entity:
                # Entity exists on both sides
                if lock_entry:
                    # Three-way comparison
                    platform_changed = platform_entity.checksum != lock_entry.checksum
                    git_changed = git_entity.checksum != lock_entry.checksum

                    if platform_changed and git_changed:
                        conflicts.append(
                            ConflictInfo(
                                entity_id=entity_id,
                                entity_type=platform_entity.entity_type,
                                file_path=platform_entity.file_path,
                                platform_checksum=platform_entity.checksum,
                                git_checksum=git_entity.checksum,
                                lock_checksum=lock_entry.checksum,
                                platform_modified_at=platform_entity.modified_at,
                                git_modified_at=git_entity.modified_at,
                            )
                        )
                    elif platform_changed:
                        platform_only.append(platform_entity)
                    elif git_changed:
                        git_only.append(git_entity)
                    # else: neither changed — no action
                else:
                    # No lock entry — both sides have it = conflict
                    conflicts.append(
                        ConflictInfo(
                            entity_id=entity_id,
                            entity_type=platform_entity.entity_type,
                            file_path=platform_entity.file_path or git_entity.file_path,
                            platform_checksum=platform_entity.checksum,
                            git_checksum=git_entity.checksum,
                            lock_checksum="",
                            platform_modified_at=platform_entity.modified_at,
                            git_modified_at=git_entity.modified_at,
                        )
                    )
            elif platform_entity and not git_entity:
                # Only on platform — safe to push
                platform_only.append(platform_entity)
            elif git_entity and not platform_entity:
                # Only on git — safe to pull
                git_only.append(git_entity)

        # Check for entities matched by type+name without UUID match (no lock entry)
        # These are entities that exist on both sides but have different UUIDs
        platform_unmatched = set(platform_by_id.keys()) - all_ids
        for entity_id in platform_unmatched:
            pe = platform_by_id[entity_id]
            key = (pe.entity_type, pe.entity_name)
            if key in git_by_type_name:
                ge = git_by_type_name[key]
                if ge.entity_id not in platform_by_id:
                    conflicts.append(
                        ConflictInfo(
                            entity_id=entity_id,
                            entity_type=pe.entity_type,
                            file_path=pe.file_path,
                            platform_checksum=pe.checksum,
                            git_checksum=ge.checksum,
                            lock_checksum="",
                            platform_modified_at=pe.modified_at,
                            git_modified_at=ge.modified_at,
                        )
                    )

        return conflicts, platform_only, git_only
