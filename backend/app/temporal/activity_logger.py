"""
Activity Logger — Reusable heartbeat + log push helper for Temporal activities.

Provides a consistent way for activities to emit structured log entries that:
1. Keep the activity alive via Temporal heartbeat
2. Push to the real-time SSE log stream (Redis or Python/HTTP based on mode)

Usage in an activity:
    from app.temporal.activity_logger import ActivityLogger

    logger = ActivityLogger(workflow_id, node_id, node_name)
    logger.log("component_start", "Create Table — Running...")
    logger.log("component_complete", "Create Table — Completed (1234ms)")
    logger.log_sub("component_start", "Table Input — Running...", node_name="Table Input", node_id="sub-1")
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from temporalio import activity


def format_metrics_detail(metrics: dict[str, Any]) -> str:
    """Build a human-readable metrics string like '(1,000 rows, 4036ms, 80 KB)'."""
    details: list[str] = []

    row_count = metrics.get("row_count")
    duration_ms = metrics.get("duration_ms")
    byte_size = metrics.get("byte_size")

    if row_count is not None:
        details.append(f"{row_count:,} rows" if row_count >= 1000 else f"{row_count} rows")
    if duration_ms is not None:
        details.append(f"{duration_ms}ms")
    if byte_size is not None:
        if byte_size >= 1024 * 1024:
            details.append(f"{byte_size / (1024 * 1024):.1f} MB")
        elif byte_size >= 1024:
            details.append(f"{byte_size // 1024} KB")

    return f" ({', '.join(details)})" if details else ""


class ActivityLogger:
    """Structured log emitter for Temporal activities."""

    def __init__(self, workflow_id: str, node_id: str = "", node_name: str = ""):
        self._workflow_id = workflow_id
        self._node_id = node_id
        self._node_name = node_name

    def log(
        self,
        stage: str,
        message: str,
        level: str = "info",
        node_name: str | None = None,
        node_id: str | None = None,
        error: str | None = None,
    ) -> None:
        """Emit a structured log entry via heartbeat + push to stream."""
        entry: dict[str, Any] = {
            "stage": stage,
            "message": message,
            "level": level,
            "tag": level.upper(),
            "state": stage,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "node_name": node_name if node_name is not None else self._node_name,
            "node_id": node_id if node_id is not None else self._node_id,
        }
        if error:
            entry["error"] = error

        activity.heartbeat(entry)

        if self._workflow_id:
            try:
                from app.temporal.log_stream import push_log
                push_log(self._workflow_id, entry)
            except Exception:
                pass

    def log_sub(
        self,
        stage: str,
        message: str,
        level: str = "info",
        node_name: str | None = None,
        node_id: str | None = None,
        error: str | None = None,
    ) -> None:
        """Emit a sub-node log entry with ↳ prefix for visual hierarchy."""
        prefixed = message if message.startswith("  ") else f"  \u21b3 {message}"
        self.log(stage, prefixed, level=level, node_name=node_name, node_id=node_id, error=error)
