"""
Unit tests for SessionPoolManager.

Tests cover:
- Getting an existing session (pool reuse)
- Creating a new session when none exists
- Invalidating removes session from pool
- Health check validates liveness
- Release is a no-op (session stays in pool)
"""

import uuid
from unittest.mock import MagicMock, patch

import pytest

from app.services.runtimes.session_pool import SessionPoolManager


@pytest.fixture
def pool():
    """Create a fresh SessionPoolManager instance."""
    return SessionPoolManager()


@pytest.fixture
def workspace_id():
    return uuid.uuid4()


@pytest.fixture
def runtime_id():
    return uuid.uuid4()


@pytest.fixture
def mock_provider():
    """Create a mock runtime provider with create_session method."""
    provider = MagicMock()
    provider.create_session.return_value = MagicMock(name="mock_session")
    return provider


class TestGetSession:
    """Tests for get_session method."""

    def test_creates_new_session_when_pool_empty(self, pool, workspace_id, runtime_id, mock_provider):
        """Should create a new session via provider when no session exists."""
        config = {"account": "test", "user": "user1"}

        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        mock_provider.create_session.assert_called_once_with(config)
        assert session == mock_provider.create_session.return_value

    def test_returns_existing_session_on_second_call(self, pool, workspace_id, runtime_id, mock_provider):
        """Should return the cached session without calling create_session again."""
        config = {"account": "test", "user": "user1"}

        session1 = pool.get_session(workspace_id, runtime_id, mock_provider, config)
        session2 = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        # create_session should only be called once
        mock_provider.create_session.assert_called_once()
        assert session1 is session2

    def test_different_runtimes_get_different_sessions(self, pool, workspace_id, mock_provider):
        """Different runtime_ids within the same workspace get separate sessions."""
        runtime_id_1 = uuid.uuid4()
        runtime_id_2 = uuid.uuid4()
        config = {"account": "test"}

        mock_session_1 = MagicMock(name="session_1")
        mock_session_2 = MagicMock(name="session_2")
        mock_provider.create_session.side_effect = [mock_session_1, mock_session_2]

        session1 = pool.get_session(workspace_id, runtime_id_1, mock_provider, config)
        session2 = pool.get_session(workspace_id, runtime_id_2, mock_provider, config)

        assert session1 is mock_session_1
        assert session2 is mock_session_2
        assert mock_provider.create_session.call_count == 2

    def test_different_workspaces_get_different_sessions(self, pool, runtime_id, mock_provider):
        """Different workspace_ids get separate sessions even for the same runtime."""
        ws_1 = uuid.uuid4()
        ws_2 = uuid.uuid4()
        config = {"account": "test"}

        mock_session_1 = MagicMock(name="session_ws1")
        mock_session_2 = MagicMock(name="session_ws2")
        mock_provider.create_session.side_effect = [mock_session_1, mock_session_2]

        session1 = pool.get_session(ws_1, runtime_id, mock_provider, config)
        session2 = pool.get_session(ws_2, runtime_id, mock_provider, config)

        assert session1 is mock_session_1
        assert session2 is mock_session_2


class TestReleaseSession:
    """Tests for release_session method (no-op behavior)."""

    def test_release_does_not_remove_session(self, pool, workspace_id, runtime_id, mock_provider):
        """Release should be a no-op — session remains available for reuse."""
        config = {"account": "test"}
        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        pool.release_session(workspace_id, runtime_id)

        # Session should still be retrievable
        session_after = pool.get_session(workspace_id, runtime_id, mock_provider, config)
        assert session_after is session
        # create_session should still only have been called once
        mock_provider.create_session.assert_called_once()

    def test_release_nonexistent_session_does_not_raise(self, pool, workspace_id, runtime_id):
        """Releasing a session that doesn't exist should not raise."""
        # Should not raise
        pool.release_session(workspace_id, runtime_id)


class TestInvalidateSession:
    """Tests for invalidate_session method."""

    def test_invalidate_removes_session_from_pool(self, pool, workspace_id, runtime_id, mock_provider):
        """Invalidate should close and remove the session."""
        config = {"account": "test"}
        pool.get_session(workspace_id, runtime_id, mock_provider, config)

        pool.invalidate_session(workspace_id, runtime_id)

        # Next get_session should create a new session
        new_session = MagicMock(name="new_session")
        mock_provider.create_session.return_value = new_session
        result = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        assert result is new_session
        assert mock_provider.create_session.call_count == 2

    def test_invalidate_calls_close_on_session(self, pool, workspace_id, runtime_id, mock_provider):
        """Invalidate should attempt to close the session gracefully."""
        config = {"account": "test"}
        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        pool.invalidate_session(workspace_id, runtime_id)

        session.close.assert_called_once()

    def test_invalidate_handles_close_exception(self, pool, workspace_id, runtime_id, mock_provider):
        """Invalidate should still remove session even if close() raises."""
        config = {"account": "test"}
        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)
        session.close.side_effect = RuntimeError("Connection already closed")

        # Should not raise
        pool.invalidate_session(workspace_id, runtime_id)

        # Session should still be removed — next call creates new
        new_session = MagicMock(name="new_session")
        mock_provider.create_session.return_value = new_session
        result = pool.get_session(workspace_id, runtime_id, mock_provider, config)
        assert result is new_session

    def test_invalidate_nonexistent_session_does_not_raise(self, pool, workspace_id, runtime_id):
        """Invalidating a session that doesn't exist should not raise."""
        pool.invalidate_session(workspace_id, runtime_id)

    def test_invalidate_cleans_up_empty_workspace_pool(self, pool, workspace_id, runtime_id, mock_provider):
        """After invalidating the last session in a workspace, the workspace entry is removed."""
        config = {"account": "test"}
        pool.get_session(workspace_id, runtime_id, mock_provider, config)

        pool.invalidate_session(workspace_id, runtime_id)

        # Internal pool should not have the workspace key
        assert workspace_id not in pool._pools


class TestHealthCheck:
    """Tests for health_check method."""

    def test_health_check_returns_true_for_healthy_session(self, pool, workspace_id, runtime_id, mock_provider):
        """Health check should return True when session responds to SQL."""
        config = {"account": "test"}
        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        # Mock Snowpark-style sql().collect() chain
        mock_df = MagicMock()
        mock_df.collect.return_value = [(1,)]
        session.sql.return_value = mock_df

        result = pool.health_check(workspace_id, runtime_id)

        assert result is True
        session.sql.assert_called_once_with("SELECT 1")

    def test_health_check_returns_false_for_dead_session(self, pool, workspace_id, runtime_id, mock_provider):
        """Health check should return False and remove session when it fails."""
        config = {"account": "test"}
        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        # Simulate connection failure
        session.sql.side_effect = RuntimeError("Connection lost")

        result = pool.health_check(workspace_id, runtime_id)

        assert result is False
        # Session should be removed from pool
        assert workspace_id not in pool._pools

    def test_health_check_returns_false_when_no_session_exists(self, pool, workspace_id, runtime_id):
        """Health check should return False when no session is in the pool."""
        result = pool.health_check(workspace_id, runtime_id)
        assert result is False

    def test_health_check_returns_false_when_workspace_not_in_pool(self, pool):
        """Health check should return False for unknown workspace."""
        result = pool.health_check(uuid.uuid4(), uuid.uuid4())
        assert result is False

    def test_health_check_uses_execute_fallback(self, pool, workspace_id, runtime_id, mock_provider):
        """Health check should fall back to execute() if sql() is not available."""
        config = {"account": "test"}
        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        # Remove sql attribute, provide execute instead
        del session.sql
        session.execute.return_value = None

        result = pool.health_check(workspace_id, runtime_id)

        assert result is True
        session.execute.assert_called_once_with("SELECT 1")

    def test_health_check_assumes_alive_if_no_check_method(self, pool, workspace_id, runtime_id, mock_provider):
        """If session has neither sql() nor execute(), assume it's alive."""
        config = {"account": "test"}
        session = pool.get_session(workspace_id, runtime_id, mock_provider, config)

        # Remove both sql and execute
        del session.sql
        del session.execute

        result = pool.health_check(workspace_id, runtime_id)

        assert result is True
