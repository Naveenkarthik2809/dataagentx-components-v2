from rest_framework import serializers

from subscriptions.models import Subscription


class SubscriptionSerializer(serializers.ModelSerializer):
    """Full serializer for the Subscription model."""

    class Meta:
        model = Subscription
        fields = [
            "id",
            "workspace_connector_id",
            "status",
            "last_event_at",
            "config",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {
            "workspace_connector_id": {"help_text": "UUID of the associated workspace connector."},
            "status": {"help_text": "Subscription state: active, paused, or inactive."},
            "last_event_at": {"help_text": "Timestamp of the last CDC event received."},
            "config": {"help_text": "JSON object with subscription configuration."},
        }


class SubscriptionStatusSerializer(serializers.Serializer):
    """Read-only status view including consumer metrics."""

    status = serializers.ChoiceField(
        choices=Subscription.STATUS_CHOICES,
        help_text="Current subscription state.",
    )
    last_event_at = serializers.DateTimeField(
        allow_null=True,
        help_text="Timestamp of the last CDC event received.",
    )
    event_count = serializers.IntegerField(
        help_text="Total number of CDC events processed.",
    )
    consumer_lag = serializers.IntegerField(
        help_text="Number of unconsumed messages in the topic partition.",
    )
