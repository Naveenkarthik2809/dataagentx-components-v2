"""
Shared runtime session utilities for Temporal activities.

Provides a context manager for runtime provider session lifecycle
and error classification helpers used across all activity files.
"""

from __future__ import annotations

import logging
from contextlib import contextmanager
from typing import Any, Generator

from temporalio.exceptions import ApplicationError

from app.services.runtimes.factory import get_runtime_provider
from app.services.runtimes.base import RuntimeProviderBase

logger = logging.getLogger(__name__)

# ─── Permanent Connection Error Detection ─────────────────────────────────────
# These errors will never resolve on retry — fail fast so the workflow
# surfaces the real error to the user.

# Snowflake error codes for permanent connection failures
PERMANENT_CONNECT_CODES = {
    250001,  # Failed to connect / Network policy is required
    390100,  # Incorrect username or password
    390144,  # IP is not allowed by network policy
    390189,  # MFA token required
}

# Phrases that indicate permanent connection failures (case-insensitive match)
PERMANENT_CONNECT_PHRASES = (
    "network policy is required",
    "failed to connect to db",
    "incorrect username or password",
    "ip is not allowed",
    "authentication failed",
    "access denied",
)


def is_permanent_connection_error(exc: Exception) -> bool:
    """
    Determine if a connection error is permanent (non-retryable).

    Checks both numeric error codes (Snowflake-specific) and
    error message phrases (runtime-agnostic).

    Args:
        exc: The exception raised during connection.

    Returns:
        True if the error is permanent and should not be retried.
    """
    msg = str(exc).lower()
    errno = getattr(exc, "errno", None)

    if errno is not None and errno in PERMANENT_CONNECT_CODES:
        return True

    return any(phrase in msg for phrase in PERMANENT_CONNECT_PHRASES)


def create_provider_session(provider: RuntimeProviderBase, config: dict) -> None:
    """
    Call provider.create_session(), converting permanent errors to non-retryable.

    This is the low-level helper for cases where you need the provider
    instance before entering the context manager (e.g., for conditional session creation).

    Args:
        provider: The runtime provider instance.
        config: Runtime connection configuration.

    Raises:
        ApplicationError(non_retryable=True): For permanent connection failures.
        Exception: For transient errors (Temporal will retry).
    """
    try:
        provider.create_session(config)
    except Exception as exc:
        if is_permanent_connection_error(exc):
            raise ApplicationError(
                str(exc),
                non_retryable=True,
            ) from exc
        raise


@contextmanager
def runtime_session(
    runtime_type: str,
    runtime_config: dict[str, Any],
) -> Generator[RuntimeProviderBase, None, None]:
    """
    Context manager for runtime provider session lifecycle.

    Creates a provider, opens a session, yields the provider,
    and ensures the session is closed on exit.

    Usage:
        with runtime_session("snowflake", config) as provider:
            provider.execute_query(sql)

    Args:
        runtime_type: Runtime provider type (e.g., "snowflake", "databricks").
        runtime_config: Connection configuration dict.

    Yields:
        The runtime provider instance with an active session.

    Raises:
        ApplicationError(non_retryable=True): For permanent connection failures.
        Exception: For transient errors (Temporal will retry).
    """
    provider = get_runtime_provider(runtime_type, runtime_config)
    create_provider_session(provider, runtime_config)
    try:
        yield provider
    finally:
        try:
            provider.close_session()
        except Exception as e:
            logger.warning("Error closing runtime session: %s", e)
