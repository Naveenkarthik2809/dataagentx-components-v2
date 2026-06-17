"""
Log Stream (Memory) — asyncio.Queue-based real-time log buffer for pipeline executions.

Zero-infrastructure alternative to Redis streams. The worker process pushes logs
to FastAPI via a lightweight internal HTTP endpoint, which feeds per-workflow
asyncio.Queues that SSE coroutines drain.

Architecture:
    Activity → activity.heartbeat(log_entry) + HTTP POST to FastAPI
    FastAPI /internal/logs/push → asyncio.Queue[workflow_id]
    SSE coroutine → queue.get() → Frontend

Benefits:
    - Zero infra — no Redis, no extra services
    - SSE coroutine doesn't poll — it awaits the queue
    - Excellent latency on a single pod (~5–20ms)
    - Simple to reason about and debug locally

Limitations:
    - Single-pod only (no fan-out across multiple FastAPI instances)
    - Logs lost on FastAPI restart (acceptable for dev/single-pod)
    - Memory-bounded by QUEUE_MAXSIZE per workflow
"""

from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime, timezone
from typing import Any, AsyncGenerator

logger = logging.getLogger(__name__)

# ── Configuration ────────────────────────────────────────────────────────────

QUEUE_MAXSIZE = 2000  # Max entries per workflow queue
CLEANUP_DELAY_SECONDS = 60  # How long to keep a queue after completion
FASTAPI_INTERNAL_URL = os.getenv("FASTAPI_INTERNAL_URL", "http://fastapi:8000")

# ── In-Memory Queue Registry (FastAPI process only) ──────────────────────────

_queues: dict[str, asyncio.Queue] = {}


def get_queue(workflow_id: str) -> asyncio.Queue:
    """Get or create the asyncio.Queue for a workflow."""
    if workflow_id not in _queues:
        _queues[workflow_id] = asyncio.Queue(maxsize=QUEUE_MAXSIZE)
    return _queues[workflow_id]


def cleanup_queue(workflow_id: str) -> None:
    """Remove a workflow's queue from memory."""
    _queues.pop(workflow_id, None)


# ── Writer (called by the internal HTTP endpoint in FastAPI) ─────────────────


def push_log_to_queue(workflow_id: str, log_entry: dict[str, Any]) -> None:
    """
    Push a log entry into the in-memory asyncio.Queue for a workflow.

    Called by the internal /internal/logs/push endpoint when the worker
    sends a log via HTTP POST.
    """
    try:
        queue = get_queue(workflow_id)
        log_entry.setdefault("timestamp", datetime.now(timezone.utc).isoformat())
        log_entry.setdefault("tag", log_entry.get("level", "info").upper())
        log_entry.setdefault("state", log_entry.get("stage", "unknown"))

        queue.put_nowait(log_entry)
    except asyncio.QueueFull:
        try:
            queue.get_nowait()  # Drop oldest
            queue.put_nowait(log_entry)
        except Exception:
            pass
    except Exception as e:
        logger.warning("push_log_to_queue failed for %s: %s", workflow_id, e)


def push_completion_to_queue(workflow_id: str, status: str, message: str = "") -> None:
    """Push a terminal completion event into the queue."""
    push_log_to_queue(workflow_id, {
        "_event": "complete",
        "status": status,
        "message": message or f"Pipeline execution {status}",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })

    # Schedule cleanup
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            loop.call_later(CLEANUP_DELAY_SECONDS, cleanup_queue, workflow_id)
    except Exception:
        pass


# ── HTTP Push (called from worker activities to push to FastAPI) ─────────────


def http_push_log(workflow_id: str, log_entry: dict[str, Any]) -> None:
    """
    Push a log entry to FastAPI's internal endpoint via HTTP POST.

    Called from Temporal activity code (sync context) in the worker process.
    Non-blocking fire-and-forget — uses a thread to avoid blocking the activity.
    """
    import threading

    def _post():
        try:
            import urllib.request
            import json

            url = f"{FASTAPI_INTERNAL_URL}/internal/logs/push"
            payload = json.dumps({
                "workflow_id": workflow_id,
                "entry": log_entry,
            }).encode("utf-8")

            req = urllib.request.Request(
                url,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=2) as resp:
                pass  # Fire and forget
        except Exception:
            pass  # Non-fatal — don't crash the activity

    # Fire in background thread to avoid blocking
    t = threading.Thread(target=_post, daemon=True)
    t.start()


def http_push_completion(workflow_id: str, status: str, message: str = "") -> None:
    """Push a completion event via HTTP to FastAPI."""
    http_push_log(workflow_id, {
        "_event": "complete",
        "status": status,
        "message": message or f"Pipeline execution {status}",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })


# ── Reader (used by SSE endpoint in FastAPI) ─────────────────────────────────


async def stream_logs_memory(
    workflow_id: str,
) -> AsyncGenerator[dict[str, Any], None]:
    """
    Async generator that yields log entries from the in-memory queue.

    Awaits queue.get() — no busy polling. Near-instant delivery when a log
    is pushed into the queue via the internal HTTP endpoint.

    Args:
        workflow_id: The Temporal workflow ID

    Yields:
        dict with log entry fields
    """
    queue = get_queue(workflow_id)

    while True:
        try:
            log_entry = await asyncio.wait_for(queue.get(), timeout=1.0)
            yield log_entry
        except asyncio.TimeoutError:
            yield {"_event": "heartbeat"}
        except Exception as e:
            logger.warning("stream_logs_memory error for %s: %s", workflow_id, e)
            await asyncio.sleep(0.5)
            yield {"_event": "heartbeat"}
