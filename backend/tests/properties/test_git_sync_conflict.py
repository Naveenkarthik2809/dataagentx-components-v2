"""
Property-based tests for Git Sync Conflict Detection (Properties 9-10, 16-17).

**Validates: Requirements 8.1-8.4, 8.6-8.7, 9.1-9.4**
"""

import uuid
from datetime import datetime, timezone

from hypothesis import given, settings, assume
from hypothesis import strategies as st

from app.services.git_sync.conflict.detector import ConflictDetector
from app.services.git_sync.conflict.resolver import ConflictResolver, ConflictResolutionError
from app.services.git_sync.models import ConflictInfo, EntityChecksum, LockEntry


# ─── Strategies ───────────────────────────────────────────────────────────────

checksum_strategy = st.text(
    min_size=64, max_size=64, alphabet="0123456789abcdef"
).map(lambda x: f"sha256:{x}")

timestamp_strategy = st.datetimes(
    min_value=datetime(2020, 1, 1),
    max_value=datetime(2026, 12, 31),
).map(lambda dt: dt.replace(tzinfo=timezone.utc))

entity_type_strategy = st.sampled_from(["pipeline", "agent", "semantic_model"])


def make_entity_checksum(entity_id, checksum, entity_type="pipeline"):
    return EntityChecksum(
        entity_id=entity_id,
        entity_type=entity_type,
        entity_name="test-entity",
        file_path="pipelines/test/metadata.yaml",
        checksum=checksum,
        modified_at=datetime.now(timezone.utc),
    )


def make_lock_entry(entity_id, checksum, entity_type="pipeline"):
    return LockEntry(
        entity_id=entity_id,
        file_path="pipelines/test/metadata.yaml",
        entity_type=entity_type,
        entity_name="test-entity",
        checksum=checksum,
    )


# ─── Property 9: Three-Way Comparison ────────────────────────────────────────


class TestConflictDetectionThreeWay:
    """
    Property 9: Conflict Detection Three-Way Comparison

    Conflict IFF both platform and git checksums differ from lock checksum.

    **Validates: Requirements 8.1, 8.2, 8.3, 8.4**
    """

    @given(
        lock_checksum=checksum_strategy,
        platform_checksum=checksum_strategy,
        git_checksum=checksum_strategy,
    )
    @settings(max_examples=200)
    def test_both_differ_is_conflict(self, lock_checksum, platform_checksum, git_checksum):
        """Both sides differ from lock = conflict."""
        assume(platform_checksum != lock_checksum)
        assume(git_checksum != lock_checksum)
        assume(platform_checksum != git_checksum)

        entity_id = uuid.uuid4()
        detector = ConflictDetector()

        conflicts, platform_only, git_only = detector.detect(
            platform_entities=[make_entity_checksum(entity_id, platform_checksum)],
            git_entities=[make_entity_checksum(entity_id, git_checksum)],
            lock_entries=[make_lock_entry(entity_id, lock_checksum)],
        )

        assert len(conflicts) == 1
        assert conflicts[0].entity_id == entity_id

    @given(
        lock_checksum=checksum_strategy,
        platform_checksum=checksum_strategy,
    )
    @settings(max_examples=200)
    def test_only_platform_differs_no_conflict(self, lock_checksum, platform_checksum):
        """Only platform differs from lock = no conflict (safe to push)."""
        assume(platform_checksum != lock_checksum)

        entity_id = uuid.uuid4()
        detector = ConflictDetector()

        conflicts, platform_only, git_only = detector.detect(
            platform_entities=[make_entity_checksum(entity_id, platform_checksum)],
            git_entities=[make_entity_checksum(entity_id, lock_checksum)],  # git matches lock
            lock_entries=[make_lock_entry(entity_id, lock_checksum)],
        )

        assert len(conflicts) == 0
        assert len(platform_only) == 1

    @given(
        lock_checksum=checksum_strategy,
        git_checksum=checksum_strategy,
    )
    @settings(max_examples=200)
    def test_only_git_differs_no_conflict(self, lock_checksum, git_checksum):
        """Only git differs from lock = no conflict (safe to pull)."""
        assume(git_checksum != lock_checksum)

        entity_id = uuid.uuid4()
        detector = ConflictDetector()

        conflicts, platform_only, git_only = detector.detect(
            platform_entities=[make_entity_checksum(entity_id, lock_checksum)],  # platform matches lock
            git_entities=[make_entity_checksum(entity_id, git_checksum)],
            lock_entries=[make_lock_entry(entity_id, lock_checksum)],
        )

        assert len(conflicts) == 0
        assert len(git_only) == 1

    @given(checksum=checksum_strategy)
    @settings(max_examples=100)
    def test_neither_differs_no_action(self, checksum):
        """Neither side differs = no action."""
        entity_id = uuid.uuid4()
        detector = ConflictDetector()

        conflicts, platform_only, git_only = detector.detect(
            platform_entities=[make_entity_checksum(entity_id, checksum)],
            git_entities=[make_entity_checksum(entity_id, checksum)],
            lock_entries=[make_lock_entry(entity_id, checksum)],
        )

        assert len(conflicts) == 0
        assert len(platform_only) == 0
        assert len(git_only) == 0


# ─── Property 10: Missing Lock Entry Conflict ────────────────────────────────


class TestMissingLockEntryConflict:
    """
    Property 10: Missing Lock Entry Conflict

    Entity exists on both sides with no lock entry = conflict.

    **Validates: Requirements 8.6, 8.7**
    """

    @given(
        platform_checksum=checksum_strategy,
        git_checksum=checksum_strategy,
    )
    @settings(max_examples=100)
    def test_no_lock_entry_is_conflict(self, platform_checksum, git_checksum):
        """Entity on both sides without lock entry = conflict."""
        entity_id = uuid.uuid4()
        detector = ConflictDetector()

        conflicts, _, _ = detector.detect(
            platform_entities=[make_entity_checksum(entity_id, platform_checksum)],
            git_entities=[make_entity_checksum(entity_id, git_checksum)],
            lock_entries=[],  # No lock entries
        )

        assert len(conflicts) == 1
        assert conflicts[0].entity_id == entity_id


# ─── Property 16: Conflict Resolution Correctness ────────────────────────────


class TestConflictResolutionCorrectness:
    """
    Property 16: Conflict Resolution Correctness

    **Validates: Requirements 9.1, 9.2, 9.3**
    """

    @given(
        platform_checksum=checksum_strategy,
        git_checksum=checksum_strategy,
    )
    @settings(max_examples=100)
    def test_platform_wins_retains_platform(self, platform_checksum, git_checksum):
        """platform_wins keeps the platform version."""
        conflict = ConflictInfo(
            entity_id=uuid.uuid4(),
            entity_type="pipeline",
            file_path="pipelines/test/metadata.yaml",
            platform_checksum=platform_checksum,
            git_checksum=git_checksum,
            lock_checksum="sha256:" + "0" * 64,
            platform_modified_at=datetime.now(timezone.utc),
            git_modified_at=datetime.now(timezone.utc),
        )

        resolver = ConflictResolver()
        result = resolver.resolve_platform_wins(conflict)

        assert result["strategy"] == "platform_wins"
        assert result["action"] == "platform_version_retained"

    @given(
        platform_checksum=checksum_strategy,
        git_checksum=checksum_strategy,
    )
    @settings(max_examples=100)
    def test_git_wins_returns_git_data(self, platform_checksum, git_checksum):
        """git_wins returns the git version data."""
        conflict = ConflictInfo(
            entity_id=uuid.uuid4(),
            entity_type="pipeline",
            file_path="pipelines/test/metadata.yaml",
            platform_checksum=platform_checksum,
            git_checksum=git_checksum,
            lock_checksum="sha256:" + "0" * 64,
            platform_modified_at=datetime.now(timezone.utc),
            git_modified_at=datetime.now(timezone.utc),
        )

        git_data = {"name": "from-git", "status": "active"}
        resolver = ConflictResolver()
        result = resolver.resolve_git_wins(conflict, git_data)

        assert result["strategy"] == "git_wins"
        assert result["entity_data"] == git_data


# ─── Property 17: Invalid Manual Merge Rejection ─────────────────────────────


class TestInvalidManualMergeRejection:
    """
    Property 17: Invalid Manual Merge Rejection

    Invalid merged content SHALL be rejected and conflict remains unresolved.

    **Validates: Requirements 9.4**
    """

    def test_invalid_manual_merge_raises(self):
        """Invalid merged content is rejected."""
        from pydantic import BaseModel, Field

        class StrictSchema(BaseModel):
            name: str
            status: str = Field(pattern="^(active|inactive)$")

        conflict = ConflictInfo(
            entity_id=uuid.uuid4(),
            entity_type="pipeline",
            file_path="pipelines/test/metadata.yaml",
            platform_checksum="sha256:" + "a" * 64,
            git_checksum="sha256:" + "b" * 64,
            lock_checksum="sha256:" + "0" * 64,
            platform_modified_at=datetime.now(timezone.utc),
            git_modified_at=datetime.now(timezone.utc),
        )

        resolver = ConflictResolver()
        try:
            resolver.resolve_manual(
                conflict,
                merged_content={"name": "test", "status": "INVALID"},
                validator=StrictSchema,
            )
            assert False, "Should have raised"
        except ConflictResolutionError:
            pass  # Expected
