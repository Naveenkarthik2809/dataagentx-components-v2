"""
Log Stream — Real-time log buffer for pipeline executions.

Supports two modes controlled by SSE_LOG_STREAMING_MODE env var:
  - "redis": Redis streams (production, multi-pod)
  - "python": asyncio.Queue in FastAPI RAM (dev, single-pod, zero infra)

Activities always call push_log() which routes to the appropriate backend.
In "python" mode, push_log is a no-op from the worker (the FastAPI poller
reads logs via Temporal workflow queries instead).
"""

from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from typing import Any, AsyncGenerator

logger = logging.getLogger(__name__)

# ── Configuration ────────────────────────────────────────────────────────────

REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")
SSE_LOG_STREAMING_MODE = os.getenv("SSE_LOG_STREAMING_MODE", "redis").strip().lower()
LOG_STREAM_PREFIX = "pipeline_logs:"
LOG_STREAM_MAXLEN = 5000  # Max entries per stream (oldest trimmed)
LOG_STREAM_TTL_SECONDS = 3600  # 1 hour TTL after workflow completes

# ── Conditional Redis imports (skip if Python mode and redis not installed) ──

if SSE_LOG_STREAMING_MODE == "redis":
    import redis.asyncio as aioredis
    import redis as sync_redis
else:
    aioredis = None  # type: ignore
    sync_redis = None  # type: ignore

# ── Async Redis Client (for SSE endpoint / FastAPI) ──────────────────────────

_async_redis = None


async def get_async_redis():
    """Lazy-loaded async Redis client for the FastAPI process."""
    global _async_redis
    if _async_redis is None:
        if aioredis is None:
            raise RuntimeError("Redis not available in Python streaming mode")
        _async_redis = aioredis.from_url(
            REDIS_URL,
            decode_responses=True,
            max_connections=20,
        )
    return _async_redis


# ── Sync Redis Client (for Temporal activities / worker process) ─────────────

_sync_redis_client = None


def get_sync_redis():
    """Lazy-loaded sync Redis client for the Temporal worker process."""
    global _sync_redis_client
    if _sync_redis_client is None:
        if sync_redis is None:
            raise RuntimeError("Redis not available in Python streaming mode")
        _sync_redis_client = sync_redis.from_url(
            REDIS_URL,
            decode_responses=True,
            max_connections=10,
        )
    return _sync_redis_client


# ── Stream Key Helper ────────────────────────────────────────────────────────


def _stream_key(workflow_id: str) -> str:
    return f"{LOG_STREAM_PREFIX}{workflow_id}"


# ── Writer (used by activities and workflow) ─────────────────────────────────


def push_log(workflow_id: str, log_entry: dict[str, Any]) -> None:
    """
    Push a log entry for real-time SSE delivery.

    In Redis mode: pushes to Redis stream via XADD.
    In Python mode: pushes to FastAPI via HTTP POST (internal endpoint).

    Called from within Temporal activities (sync context).
    """
    if SSE_LOG_STREAMING_MODE == "python":
        from app.temporal.log_stream_memory import http_push_log
        http_push_log(workflow_id, log_entry)
        return

    try:
        r = get_sync_redis()
        key = _stream_key(workflow_id)

        payload = {
            "data": json.dumps(log_entry),
        }

        r.xadd(key, payload, maxlen=LOG_STREAM_MAXLEN, approximate=True)

    except Exception as e:
        logger.warning("push_log failed for %s: %s", workflow_id, e)


def push_completion(workflow_id: str, status: str, message: str = "") -> None:
    """
    Push a terminal event signaling workflow completion.

    In Redis mode: pushes to Redis stream and sets TTL for auto-cleanup.
    In Python mode: pushes to FastAPI via HTTP POST (internal endpoint).
    """
    if SSE_LOG_STREAMING_MODE == "python":
        from app.temporal.log_stream_memory import http_push_completion
        http_push_completion(workflow_id, status, message)
        return

    try:
        r = get_sync_redis()
        key = _stream_key(workflow_id)

        completion_entry = {
            "data": json.dumps({
                "_event": "complete",
                "status": status,
                "message": message or f"Pipeline execution {status}",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }),
        }

        r.xadd(key, completion_entry, maxlen=LOG_STREAM_MAXLEN, approximate=True)

        # Set TTL for auto-cleanup
        r.expire(key, LOG_STREAM_TTL_SECONDS)

    except Exception as e:
        logger.warning("push_completion failed for %s: %s", workflow_id, e)


# ── Reader (used by SSE endpoint) ───────────────────────────────────────────


async def stream_logs(
    workflow_id: str,
    last_id: str = "0",
    block_ms: int = 1000,
) -> AsyncGenerator[dict[str, Any], None]:
    """
    Async generator that yields log entries from the Redis stream.

    Uses XREAD with blocking to wait for new entries — near-instant delivery
    with no busy-polling. Yields parsed log dicts.

    Args:
        workflow_id: The Temporal workflow ID
        last_id: Redis stream ID to resume from (for reconnect support)
        block_ms: How long to block waiting for new entries (default 1s)

    Yields:
        dict with log entry fields + "_stream_id" for cursor tracking
    """
    r = await get_async_redis()
    key = _stream_key(workflow_id)
    cursor = last_id

    while True:
        try:
            # XREAD blocks until new data or timeout
            results = await r.xread(
                {key: cursor},
                count=50,  # Batch up to 50 entries per read
                block=block_ms,
            )

            if not results:
                # Timeout — no new data, yield nothing (caller checks disconnect)
                yield {"_event": "heartbeat"}
                continue

            for stream_name, entries in results:
                for entry_id, fields in entries:
                    cursor = entry_id
                    data_str = fields.get("data", "{}")

                    try:
                        log_entry = json.loads(data_str)
                    except json.JSONDecodeError:
                        continue

                    log_entry["_stream_id"] = entry_id
                    yield log_entry

        except Exception as e:
            logger.warning("stream_logs error for %s: %s", workflow_id, e)
            # Brief pause before retry to avoid tight error loops
            import asyncio
            await asyncio.sleep(0.5)
            yield {"_event": "heartbeat"}
