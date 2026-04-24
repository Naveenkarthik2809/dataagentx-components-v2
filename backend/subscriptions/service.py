# subscriptions/service.py
import logging

from django.utils import timezone

from subscriptions.models import Subscription

logger = logging.getLogger(__name__)


class SubscriptionService:
    """Service layer for CDC subscription management."""

    def activate(self, connector_id, config=None):
        """
        Create or reactivate a Subscription for the given connector.
        Stub: Kafka topic registration is deferred.
        """
        subscription, created = Subscription.objects.update_or_create(
            workspace_connector_id=connector_id,
            defaults={
                "status": "active",
                "config": config or {},
            },
        )

        # TODO: Register CDC topic with KafkaConsumerService
        logger.info(
            "Subscription %s for connector %s (created=%s)",
            subscription.id,
            connector_id,
            created,
        )

        return {
            "id": str(subscription.id),
            "workspace_connector_id": str(subscription.workspace_connector_id),
            "status": subscription.status,
            "last_event_at": subscription.last_event_at,
            "config": subscription.config,
        }

    def pause(self, connector_id):
        """Set subscription status to paused."""
        try:
            subscription = Subscription.objects.get(
                workspace_connector_id=connector_id,
            )
        except Subscription.DoesNotExist:
            return None

        subscription.status = "paused"
        subscription.save(update_fields=["status", "updated_at"])

        # TODO: Pause Kafka consumer for the associated topic
        logger.info("Subscription %s paused", subscription.id)

        return {
            "id": str(subscription.id),
            "workspace_connector_id": str(subscription.workspace_connector_id),
            "status": subscription.status,
            "last_event_at": subscription.last_event_at,
            "config": subscription.config,
        }

    def get_status(self, connector_id):
        """Return subscription status with consumer metrics (stubbed)."""
        try:
            subscription = Subscription.objects.get(
                workspace_connector_id=connector_id,
            )
        except Subscription.DoesNotExist:
            return None

        return {
            "status": subscription.status,
            "last_event_at": subscription.last_event_at,
            "event_count": 0,       # stub — Kafka metrics not yet wired
            "consumer_lag": 0,       # stub — Kafka metrics not yet wired
        }


subscription_service = SubscriptionService()
