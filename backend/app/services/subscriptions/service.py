import logging
from datetime import datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.subscription import Subscription

logger = logging.getLogger(__name__)


class SubscriptionService:
    def activate(self, db: Session, connector_id: UUID, config: dict | None = None) -> dict:
        subscription = (
            db.query(Subscription)
            .filter(Subscription.workspace_connector_id == connector_id)
            .first()
        )
        if subscription:
            subscription.status = "active"
            subscription.config = config or {}
            subscription.updated_at = datetime.utcnow()
            created = False
        else:
            subscription = Subscription(
                workspace_connector_id=connector_id,
                status="active",
                config=config or {},
            )
            db.add(subscription)
            created = True

        db.commit()
        db.refresh(subscription)
        logger.info("Subscription %s for connector %s (created=%s)", subscription.id, connector_id, created)

        return {
            "id": str(subscription.id),
            "workspace_connector_id": str(subscription.workspace_connector_id),
            "status": subscription.status,
            "last_event_at": subscription.last_event_at,
            "config": subscription.config,
        }

    def pause(self, db: Session, connector_id: UUID) -> dict | None:
        subscription = (
            db.query(Subscription)
            .filter(Subscription.workspace_connector_id == connector_id)
            .first()
        )
        if not subscription:
            return None

        subscription.status = "paused"
        subscription.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(subscription)
        logger.info("Subscription %s paused", subscription.id)

        return {
            "id": str(subscription.id),
            "workspace_connector_id": str(subscription.workspace_connector_id),
            "status": subscription.status,
            "last_event_at": subscription.last_event_at,
            "config": subscription.config,
        }

    def get_status(self, db: Session, connector_id: UUID) -> dict | None:
        subscription = (
            db.query(Subscription)
            .filter(Subscription.workspace_connector_id == connector_id)
            .first()
        )
        if not subscription:
            return None

        return {
            "status": subscription.status,
            "last_event_at": subscription.last_event_at,
            "event_count": 0,
            "consumer_lag": 0,
        }


subscription_service = SubscriptionService()
