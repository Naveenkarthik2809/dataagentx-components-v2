"""
BatchTracker — DB-backed batch state machine for extraction jobs.

Reads and writes batch progress from TransferRun.tasks JSONB column.
Supports resume-from-failure by tracking per-batch status and cursor state.

State transitions:
    pending → extracted → staged → loaded
        ↓         ↓          ↓
      failed    failed     failed
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.data import TransferRun

logger = logging.getLogger(__name__)


class BatchTracker:
    """Reads/writes batch progress from TransferRun.tasks JSONB."""

    def __init__(self, db: Session, transfer_run: TransferRun):
        self.db = db
        self.transfer_run = transfer_run

    @property
    def tasks(self) -> list[dict[str, Any]]:
        """Current batch task list."""
        return self.transfer_run.tasks or []

    def get_resume_point(self) -> tuple[int, Optional[dict[str, Any]]]:
        """
        Find the first batch that hasn't completed loading.

        Returns:
            (batch_num, cursor_state) — the batch to resume from.
            If all batches are loaded, returns (len(tasks), None) meaning
            start a new batch after the last one.
        """
        tasks = self.tasks
        if not tasks:
            return 0, None

        for task in tasks:
            if task.get("status") not in ("loaded", "staged"):
                # Resume from this batch
                return task["batch_num"], task.get("cursor_state")

        # All existing batches are done — start from next
        last_task = tasks[-1]
        return last_task["batch_num"] + 1, last_task.get("cursor_state")

    def add_batch(
        self,
        batch_num: int,
        status: str = "pending",
        **metadata: Any,
    ) -> None:
        """
        Add a new batch entry to the tasks list.

        Args:
            batch_num: Sequential batch number.
            status: Initial status (pending, extracted, staged, loaded, failed).
            **metadata: Additional fields (cursor_state, row_count, file_name, etc.)
        """
        task_entry = {
            "batch_num": batch_num,
            "status": status,
            "retry_count": 0,
            "started_at": datetime.now(timezone.utc).isoformat(),
            "completed_at": None,
            "error": None,
            **metadata,
        }

        tasks = list(self.tasks)
        # Replace if batch_num already exists (retry scenario)
        existing_idx = next(
            (i for i, t in enumerate(tasks) if t["batch_num"] == batch_num),
            None,
        )
        if existing_idx is not None:
            # Preserve retry_count
            task_entry["retry_count"] = tasks[existing_idx].get("retry_count", 0)
            tasks[existing_idx] = task_entry
        else:
            tasks.append(task_entry)

        self._persist(tasks)

    def mark_batch(
        self,
        batch_num: int,
        status: str,
        **metadata: Any,
    ) -> None:
        """
        Update an existing batch entry's status and metadata.

        Args:
            batch_num: The batch to update.
            status: New status.
            **metadata: Fields to merge (cursor_state, row_count, error, etc.)
        """
        tasks = list(self.tasks)
        for task in tasks:
            if task["batch_num"] == batch_num:
                task["status"] = status
                if status == "failed":
                    task["retry_count"] = task.get("retry_count", 0) + 1
                if status in ("loaded", "failed"):
                    task["completed_at"] = datetime.now(timezone.utc).isoformat()
                task.update(metadata)
                break
        else:
            # Batch not found — add it
            self.add_batch(batch_num, status, **metadata)
            return

        self._persist(tasks)

    def mark_all_staged_as_loaded(self) -> None:
        """Mark all batches with status 'staged' as 'loaded' (after COPY INTO)."""
        tasks = list(self.tasks)
        now = datetime.now(timezone.utc).isoformat()
        for task in tasks:
            if task.get("status") == "staged":
                task["status"] = "loaded"
                task["completed_at"] = now
        self._persist(tasks)

    def get_progress(self) -> dict[str, Any]:
        """
        Get aggregated progress metrics.

        Returns:
            dict with total_batches, completed, failed, in_flight,
            total_rows_extracted, total_rows_staged.
        """
        tasks = self.tasks
        total = len(tasks)
        completed = sum(1 for t in tasks if t.get("status") == "loaded")
        staged = sum(1 for t in tasks if t.get("status") == "staged")
        failed = sum(1 for t in tasks if t.get("status") == "failed")
        in_flight = total - completed - failed - staged

        total_rows = sum(t.get("row_count", 0) for t in tasks if t.get("status") in ("staged", "loaded"))

        return {
            "total_batches": total,
            "completed": completed,
            "staged": staged,
            "failed": failed,
            "in_flight": in_flight,
            "total_rows_extracted": total_rows,
        }

    def _persist(self, tasks: list[dict[str, Any]]) -> None:
        """Write tasks back to the TransferRun and flush to DB."""
        self.transfer_run.tasks = tasks
        # Force SQLAlchemy to detect JSONB mutation
        from sqlalchemy.orm.attributes import flag_modified
        flag_modified(self.transfer_run, "tasks")
        self.db.flush()
