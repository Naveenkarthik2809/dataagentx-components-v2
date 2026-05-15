"""
SessionPoolManager — workspace-scoped in-memory session pool with health checks.

Maintains reusable runtime sessions per workspace, avoiding the overhead of
creating new connections for each pipeline execution. Sessions are keyed by
(workspace_id, runtime_id) and validated for liveness before reuse.
"""

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


class SessionPoolManager:
    """Workspace-scoped session pool with health checks."""

    def __init__(self) -> None:
        # workspace_id -> {runtime_id: session}
        self._pools: dict[UUID, dict[UUID, Any]] = {}

    def get_session(
        self,
        workspace_id: UUID,
        runtime_id: UUID,
        provider: Any,
        config: dict,
    ) -> Any:
        """Get or create a session for the workspace+runtime combination.

        If an existing session is found in the pool, it is returned directly.
        Otherwise, a new session is created via the provider and stored in the pool.

        Args:
            workspace_id: The workspace scope for the session.
            runtime_id: The system runtime identifier.
            provider: A runtime provider instance with a `create_session(config)` method.
            config: Configuration dictionary passed to `create_session`.

        Returns:
            The active session object.
        """
        workspace_pool = self._pools.get(workspace_id)
        if workspace_pool is not None:
            session = workspace_pool.get(runtime_id)
            if session is not None:
                logger.debug(
                    "Reusing existing session for workspace=%s runtime=%s",
                    workspace_id,
                    runtime_id,
                )
                return session

        # No existing session — create a new one
        logger.info(
            "Creating new session for workspace=%s runtime=%s",
            workspace_id,
            runtime_id,
        )
        session = provider.create_session(config)

        if workspace_id not in self._pools:
            self._pools[workspace_id] = {}
        self._pools[workspace_id][runtime_id] = session

        return session

    def release_session(self, workspace_id: UUID, runtime_id: UUID) -> None:
        """Mark session for reuse (no-op for pool, session stays open).

        In a pooled model, releasing a session simply means it remains available
        for the next execution within the same workspace.

        Args:
            workspace_id: The workspace scope for the session.
            runtime_id: The system runtime identifier.
        """
        # No-op: session stays in the pool for reuse
        logger.debug(
            "Session released (no-op) for workspace=%s runtime=%s",
            workspace_id,
            runtime_id,
        )

    def invalidate_session(self, workspace_id: UUID, runtime_id: UUID) -> None:
        """Close and remove a session from the pool (on unrecoverable error).

        Attempts to gracefully close the session via `close_session()` before
        removing it from the pool. If closing fails, the session is still removed.

        Args:
            workspace_id: The workspace scope for the session.
            runtime_id: The system runtime identifier.
        """
        workspace_pool = self._pools.get(workspace_id)
        if workspace_pool is None:
            return

        session = workspace_pool.pop(runtime_id, None)
        if session is None:
            return

        # Attempt graceful close
        close_fn = getattr(session, "close", None)
        if callable(close_fn):
            try:
                close_fn()
                logger.info(
                    "Session closed and removed for workspace=%s runtime=%s",
                    workspace_id,
                    runtime_id,
                )
            except Exception:
                logger.warning(
                    "Error closing session for workspace=%s runtime=%s, removed anyway",
                    workspace_id,
                    runtime_id,
                    exc_info=True,
                )
        else:
            logger.info(
                "Session removed (no close method) for workspace=%s runtime=%s",
                workspace_id,
                runtime_id,
            )

        # Clean up empty workspace pool
        if not workspace_pool:
            del self._pools[workspace_id]

    def health_check(self, workspace_id: UUID, runtime_id: UUID) -> bool:
        """Validate session liveness. Returns False if no session exists.

        Checks whether the session is still responsive by calling its
        `sql("SELECT 1").collect()` method (Snowpark convention) or a generic
        health check. If the session is dead, it is removed from the pool.

        Args:
            workspace_id: The workspace scope for the session.
            runtime_id: The system runtime identifier.

        Returns:
            True if the session is alive and responsive, False otherwise.
        """
        workspace_pool = self._pools.get(workspace_id)
        if workspace_pool is None:
            return False

        session = workspace_pool.get(runtime_id)
        if session is None:
            return False

        try:
            # Try Snowpark-style health check
            sql_fn = getattr(session, "sql", None)
            if callable(sql_fn):
                sql_fn("SELECT 1").collect()
                return True

            # Fallback: try a generic execute method
            execute_fn = getattr(session, "execute", None)
            if callable(execute_fn):
                execute_fn("SELECT 1")
                return True

            # If no known health check method, assume alive
            return True

        except Exception:
            logger.warning(
                "Health check failed for workspace=%s runtime=%s, removing session",
                workspace_id,
                runtime_id,
                exc_info=True,
            )
            # Remove dead session
            workspace_pool.pop(runtime_id, None)
            if not workspace_pool:
                del self._pools[workspace_id]
            return False
