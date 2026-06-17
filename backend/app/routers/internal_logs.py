"""
Internal Logs Router — Receives log pushes from the Temporal worker process.

This endpoint is called by activities (via HTTP POST) when SSE_LOG_STREAMING_MODE=python.
It pushes log entries into per-workflow asyncio.Queues that the SSE endpoint drains.

Not exposed publicly — only accessible within the Docker network.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()


class LogPushRequest(BaseModel):
    workflow_id: str
    entry: dict[str, Any]


@router.post("/internal/logs/push")
async def push_log_entry(payload: LogPushRequest):
    """Receive a log entry from the worker and push it into the memory queue."""
    from app.temporal.log_stream_memory import push_log_to_queue

    push_log_to_queue(payload.workflow_id, payload.entry)
    return {"ok": True}
