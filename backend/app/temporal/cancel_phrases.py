"""
Shared cancel phrase detection for pipeline pause/cancel.

This module has ZERO external dependencies so it can be safely imported
from both Temporal activities (unrestricted) and workflows (sandboxed).
"""

CANCEL_PHRASES = (
    "query execution cancelled",
    "query execution canceled",
    "sql execution cancelled",
    "sql execution canceled",
    "query was cancelled",
    "query was canceled",
    "canceling statement due to",
    "cancelling statement due to",
    "statement cancelled",
    "statement canceled",
    "query has been cancelled",
    "query has been canceled",
)


def is_query_cancelled_error(exc: Exception) -> bool:
    """Detect database-level query cancellation raised as an exception."""
    msg = str(exc).lower()
    if any(phrase in msg for phrase in CANCEL_PHRASES):
        return True
    if getattr(exc, "errno", None) == 604:
        return True
    return False


def is_query_cancelled_error_msg(error_msg: str) -> bool:
    """Same check but on a plain error string."""
    return any(phrase in error_msg.lower() for phrase in CANCEL_PHRASES)
