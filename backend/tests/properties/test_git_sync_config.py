"""
Property-based tests for GitSyncConfigData validation (Property 6).

**Validates: Requirements 1.2**
"""

from hypothesis import given, settings, assume
from hypothesis import strategies as st
from pydantic import ValidationError

from app.services.git_sync.config import GitSyncConfigData


# ─── Strategies ───────────────────────────────────────────────────────────────

valid_repo_owner = st.text(min_size=1, max_size=39, alphabet=st.characters(
    whitelist_categories=("L", "N"), whitelist_characters="-"
)).filter(lambda x: x.strip())

valid_repo_name = st.text(min_size=1, max_size=100, alphabet=st.characters(
    whitelist_categories=("L", "N"), whitelist_characters="-_."
)).filter(lambda x: x.strip())

valid_branch = st.text(min_size=1, max_size=255, alphabet=st.characters(
    whitelist_categories=("L", "N"), whitelist_characters="-_/."
)).filter(lambda x: x.strip())

valid_path_prefix = st.text(min_size=0, max_size=255, alphabet=st.characters(
    whitelist_categories=("L", "N"), whitelist_characters="-_/."
))

valid_sync_mode = st.sampled_from(["platform_to_git", "git_to_platform", "bidirectional"])

valid_commit_prefix = st.text(min_size=1, max_size=50, alphabet=st.characters(
    whitelist_categories=("L", "N", "P", "Zs"),
)).filter(lambda x: x.strip())


valid_config_strategy = st.fixed_dictionaries({
    "repo_owner": valid_repo_owner,
    "repo_name": valid_repo_name,
    "branch": valid_branch,
    "path_prefix": valid_path_prefix,
    "sync_mode": valid_sync_mode,
    "commit_prefix": valid_commit_prefix,
})


# ─── Property 6: Configuration Validation ────────────────────────────────────


class TestConfigValidation:
    """
    Property 6: Configuration Validation

    The system SHALL accept valid configs and reject those violating constraints.

    **Validates: Requirements 1.2**
    """

    @given(config=valid_config_strategy)
    @settings(max_examples=100)
    def test_valid_config_accepted(self, config):
        """Valid configs are accepted without raising."""
        result = GitSyncConfigData.model_validate(config)
        assert result.repo_owner == config["repo_owner"]
        assert result.repo_name == config["repo_name"]
        assert result.branch == config["branch"]
        assert result.sync_mode == config["sync_mode"]

    @given(
        owner=st.text(min_size=40, max_size=100, alphabet=st.characters(
            whitelist_categories=("L",)
        )),
    )
    @settings(max_examples=50)
    def test_repo_owner_too_long_rejected(self, owner):
        """repo_owner > 39 chars is rejected."""
        assume(len(owner) > 39)
        try:
            GitSyncConfigData(
                repo_owner=owner,
                repo_name="test",
                branch="main",
                sync_mode="bidirectional",
            )
            assert False, "Should have raised ValidationError"
        except ValidationError:
            pass

    @given(
        name=st.text(min_size=101, max_size=150, alphabet=st.characters(
            whitelist_categories=("L",)
        )),
    )
    @settings(max_examples=50)
    def test_repo_name_too_long_rejected(self, name):
        """repo_name > 100 chars is rejected."""
        assume(len(name) > 100)
        try:
            GitSyncConfigData(
                repo_owner="owner",
                repo_name=name,
                branch="main",
                sync_mode="bidirectional",
            )
            assert False, "Should have raised ValidationError"
        except ValidationError:
            pass

    def test_invalid_sync_mode_rejected(self):
        """Invalid sync_mode is rejected."""
        try:
            GitSyncConfigData(
                repo_owner="owner",
                repo_name="repo",
                branch="main",
                sync_mode="invalid_mode",
            )
            assert False, "Should have raised ValidationError"
        except ValidationError:
            pass

    @given(
        prefix=st.text(min_size=51, max_size=100, alphabet=st.characters(
            whitelist_categories=("L",)
        )),
    )
    @settings(max_examples=50)
    def test_commit_prefix_too_long_rejected(self, prefix):
        """commit_prefix > 50 chars is rejected."""
        assume(len(prefix) > 50)
        try:
            GitSyncConfigData(
                repo_owner="owner",
                repo_name="repo",
                branch="main",
                sync_mode="bidirectional",
                commit_prefix=prefix,
            )
            assert False, "Should have raised ValidationError"
        except ValidationError:
            pass
