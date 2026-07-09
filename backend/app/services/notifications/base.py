"""
NotificationServiceBase — abstract base class for notification service implementations.

Defines the contract for marking notifications as read.
Plug in / plug out.
"""

from abc import ABC, abstractmethod
from typing import Any
import uuid

from sqlalchemy.orm import Session


class NotificationServiceBase(ABC):
    """Abstract base for notification service implementations. Plug in / plug out."""

    @abstractmethod
    def mark_read(
        self,
        db: Session,
        notification_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> Any:
        """Mark a single notification as read by setting read_at."""
        raise NotImplementedError

    @abstractmethod
    def mark_all_read(
        self,
        db: Session,
        user_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> int:
        """Mark all unread notifications for a user as read. Returns count updated."""
        raise NotImplementedError
