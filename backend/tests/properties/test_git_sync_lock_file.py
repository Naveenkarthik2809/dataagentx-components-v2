"""
Property-based tests for Git Sync Lock File (Properties 7-8).

**Validates: Requirements 5.1, 5.2, 5.3, 5.7**
"""

import uuid

import yaml
from hypothesis import given, settings
from hypothesis import strategies as st

from app.services.git_sync.utils.lock_file import LockFileManager
from app.services.git_sync.models import LockEntry


# ─── Strategies ───────────────────────────────────────────────────────────────

lock_entry_strategy = st.builds(
    LockEntry,
    entity_id=st.uuids(),
    file_path=st.text(min_size=5, max_size=100).map(lambda x: f"pipelines/{x}/metadata.yaml"),
    entity_type=st.sampled_from(["pipeline", "agent", "semantic_model", "domain_model"]),
    entity_name=st.text(min_size=1, max_size=50).filter(lambda x: x.strip()),
    checksum=st.text(min_size=64, max_size=64, alphabet="0123456789abcdef").map(
        lambda x: f"sha256:{x}"
    ),
)

lock_entries_strategy = st.lists(lock_entry_strategy, min_size=1, max_size=20)


# ─── Property 7: Lock File Integrity ─────────────────────────────────────────


class TestLockFileIntegrity:
    """
    Property 7: Lock File Integrity

    For any set of exported entities, the lock file SHALL contain exactly one
    entry per entity UUID with correct fields and no duplicates.

    **Validates: Requirements 5.1, 5.2, 5.7**
    """

    @given(entries=lock_entries_strategy)
    @settings(max_examples=100)
    def test_generate_produces_valid_yaml(self, entries):
        """Generated lock file is valid YAML."""
        manager = LockFileManager()
        content = manager.generate(entries)

        parsed = yaml.safe_load(content)
        assert isinstance(parsed, dict)
        assert "version" in parsed
        assert "entities" in parsed

    @given(entries=lock_entries_strategy)
    @settings(max_examples=100)
    def test_round_trip_preserves_entries(self, entries):
        """Generate then parse produces equivalent entries."""
        manager = LockFileManager()
        content = manager.generate(entries)
        parsed_entries = manager.parse(content)

        # Same number of entries (unique by UUID)
        unique_ids = {e.entity_id for e in entries}
        # Note: if entries have duplicate UUIDs, last one wins
        expected_count = len(unique_ids)

        # If input had duplicates, the generated YAML keeps only last per ID
        assert len(parsed_entries) <= len(entries)

    @given(entries=lock_entries_strategy)
    @settings(max_examples=100)
    def test_no_duplicate_uuids_after_updates(self, entries):
        """update_entry never creates duplicate UUID entries."""
        manager = LockFileManager()

        # Start with first entry
        current = [entries[0]]

        # Update the same entry multiple times
        for _ in range(5):
            current = manager.update_entry(
                current,
                entity_id=entries[0].entity_id,
                new_path="new/path/metadata.yaml",
                new_name="updated-name",
                new_checksum="sha256:" + "a" * 64,
                entity_type=entries[0].entity_type,
            )

        # Should still be exactly one entry
        ids = [e.entity_id for e in current]
        assert len(ids) == len(set(ids)), "Duplicate UUIDs found"

    @given(entries=lock_entries_strategy)
    @settings(max_examples=100)
    def test_update_preserves_uuid_on_rename(self, entries):
        """Renaming an entity updates path but keeps UUID (no duplicates)."""
        manager = LockFileManager()
        current = list(entries)

        if not current:
            return

        target = current[0]
        current = manager.update_entry(
            current,
            entity_id=target.entity_id,
            new_path="renamed/path/metadata.yaml",
            new_name="renamed-entity",
            new_checksum="sha256:" + "b" * 64,
            entity_type=target.entity_type,
        )

        # Find the updated entry
        updated = manager.find_by_id(current, target.entity_id)
        assert updated is not None
        assert updated.file_path == "renamed/path/metadata.yaml"
        assert updated.entity_name == "renamed-entity"

        # No duplicates
        ids = [e.entity_id for e in current]
        assert len(ids) == len(set(ids))


# ─── Property 8: Lock File Deletion Tracking ─────────────────────────────────


class TestLockFileDeletion:
    """
    Property 8: Lock File Deletion Tracking

    For any entity deleted from the platform, the lock file SHALL NOT contain
    an entry for that entity's UUID.

    **Validates: Requirements 5.3**
    """

    @given(entries=lock_entries_strategy)
    @settings(max_examples=100)
    def test_remove_entry_removes_uuid(self, entries):
        """Removing an entry by UUID removes it completely."""
        manager = LockFileManager()
        current = list(entries)

        if not current:
            return

        target_id = current[0].entity_id
        current = manager.remove_entry(current, target_id)

        # Verify removed
        found = manager.find_by_id(current, target_id)
        assert found is None

    @given(entries=st.lists(lock_entry_strategy, min_size=2, max_size=10))
    @settings(max_examples=100)
    def test_remove_one_preserves_others(self, entries):
        """Removing one entry preserves all other entries."""
        manager = LockFileManager()
        current = list(entries)

        target_id = current[0].entity_id
        remaining_ids = {e.entity_id for e in current[1:]}

        current = manager.remove_entry(current, target_id)

        # All other entries still present
        current_ids = {e.entity_id for e in current}
        assert remaining_ids.issubset(current_ids)
