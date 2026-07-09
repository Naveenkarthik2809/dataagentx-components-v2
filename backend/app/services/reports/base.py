"""
ReportServiceBase — abstract base class for report service implementations.

Defines the contract for running reports.
Plug in / plug out.
"""

from abc import ABC, abstractmethod
from typing import Any
import uuid

from sqlalchemy.orm import Session


class ReportServiceBase(ABC):
    """Abstract base for report service implementations. Plug in / plug out."""

    @abstractmethod
    def run_report(
        self,
        db: Session,
        report_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> Any:
        """Execute the report query and update data_cache and last_run_at."""
        raise NotImplementedError
