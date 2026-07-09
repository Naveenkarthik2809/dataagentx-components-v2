"""
Default notification service implementation.

Moved from the original flat services/notifications.py.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.operations import Notification
from ..base import NotificationServiceBase
from ..factory import register_notification_service


@register_notification_service("default")
class DefaultNotificationService(NotificationServiceBase):
    """Implementation of notification-specific operations."""

    def mark_read(
        self,
        db: Session,
        notification_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> Notification:
        """
        Mark a single notification as read.

        Sets read_at to the current timestamp.
        """
        notification = (
            db.query(Notification)
            .filter(
                Notification.id == notification_id,
                Notification.workspace_id == workspace_id,
                Notification.deleted_at.is_(None),
            )
            .first()
        )
        if notification is None:
            raise HTTPException(status_code=404, detail="Resource not found")

        notification.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notification)

        return notification

    def mark_all_read(
        self,
        db: Session,
        user_id: uuid.UUID,
        workspace_id: uuid.UUID,
    ) -> int:
        """
        Mark all unread notifications for a user in a workspace as read.

        Returns the number of notifications updated.
        """
        now = datetime.now(timezone.utc)
        count = (
            db.query(Notification)
            .filter(
                Notification.user_id == user_id,
                Notification.workspace_id == workspace_id,
                Notification.read_at.is_(None),
                Notification.deleted_at.is_(None),
            )
            .update({"read_at": now}, synchronize_session="fetch")
        )
        db.commit()

        return count
