"""
Default report service implementation.

Moved from the original flat services/reports.py.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.reports import Report
from ..base import ReportServiceBase
from ..factory import register_report_service


@register_report_service("default")
class DefaultReportService(ReportServiceBase):
    """
    Implementation of report-specific operations.

    Note: Actual query execution logic will be implemented later.
    This updates the report record with placeholder cached data.
    """

    def run_report(
        self,
        db: Session,
        report_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> Report:
        """
        Execute a report query and update data_cache and last_run_at.

        Stub: stores placeholder data in data_cache and updates last_run_at.
        """
        report = (
            db.query(Report)
            .filter(
                Report.id == report_id,
                Report.workspace_id == workspace_id,
                Report.deleted_at.is_(None),
            )
            .first()
        )
        if report is None:
            raise HTTPException(status_code=404, detail="Resource not found")

        # Stub: actual query execution will be implemented later
        now = datetime.now(timezone.utc)
        report.data_cache = {
            "rows": [],
            "row_count": 0,
            "executed_at": now.isoformat(),
        }
        report.last_run_at = now
        report.updated_at = now

        db.commit()
        db.refresh(report)

        return report
