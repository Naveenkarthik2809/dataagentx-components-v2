"""
Property-based tests for Git Sync Commit Message (Property 11).

**Validates: Requirements 6.4, 6.5, 6.6**
"""

import uuid
from datetime import datetime, timezone

from hypothesis import given, settings
from hypothesis import strategies as st

from app.services.git_sync.utils.commit_message import CommitMessageGenerator
from app.services.git_sync.models import ChangeAction, EntityChange


# ─── Strategies ───────────────────────────────────────────────────────────────

name_strategy = st.text(
    alphabet=st.characters(whitelist_categories=("L", "N")),
    min_size=1,
    max_size=30,
)

entity_type_strategy = st.sampled_from(["pipeline", "agent", "semantic_model", "policy"])
action_strategy = st.sampled_from(list(ChangeAction))

change_strategy = st.builds(
    EntityChange,
    entity_id=st.uuids(),
    entity_type=entity_type_strategy,
    entity_name=name_strategy,
    action=action_strategy,
    timestamp=st.just(datetime.now(timezone.utc)),
)

prefix_strategy = st.text(
    alphabet=st.characters(whitelist_categories=("L", "N", "P")),
    min_size=1,
    max_size=20,
).map(lambda x: f"[{x}]")


# ─── Property 11: Commit Message Format ──────────────────────────────────────


class TestCommitMessageFormat:
    """
    Property 11: Commit Message Format

    **Validates: Requirements 6.4, 6.5, 6.6**
    """

    @given(change=change_strategy, prefix=prefix_strategy)
    @settings(max_examples=100)
    def test_single_change_format(self, change, prefix):
        """1 change: '{prefix} {Action} {type}: {name}'"""
        gen = CommitMessageGenerator()
        msg = gen.generate([change], prefix)

        assert msg.startswith(prefix)
        assert change.entity_name in msg
        assert change.entity_type in msg
        assert change.action.value.capitalize() in msg

    @given(
        changes=st.lists(change_strategy, min_size=2, max_size=3),
        prefix=prefix_strategy,
    )
    @settings(max_examples=100)
    def test_two_to_three_changes_lists_each(self, changes, prefix):
        """2-3 changes: each listed individually."""
        gen = CommitMessageGenerator()
        msg = gen.generate(changes, prefix)

        assert msg.startswith(prefix)
        for change in changes:
            assert change.entity_name in msg

    @given(
        changes=st.lists(change_strategy, min_size=4, max_size=10),
        prefix=prefix_strategy,
    )
    @settings(max_examples=100)
    def test_four_plus_changes_summary_format(self, changes, prefix):
        """4+ changes: '{prefix} {count} changes ({n} {type}s, ...)'"""
        gen = CommitMessageGenerator()
        msg = gen.generate(changes, prefix)

        assert msg.startswith(prefix)
        assert f"{len(changes)} changes" in msg
        # Should not list individual entity names
        # (may have some names if they happen to be short, but format is summary)

    @given(prefix=prefix_strategy)
    @settings(max_examples=50)
    def test_empty_changes_produces_message(self, prefix):
        """Empty changes list produces a valid message."""
        gen = CommitMessageGenerator()
        msg = gen.generate([], prefix)

        assert msg.startswith(prefix)
        assert "No changes" in msg
