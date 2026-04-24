from django.urls import path

from subscriptions.views import (
    SubscriptionActivateView,
    SubscriptionPauseView,
    SubscriptionStatusView,
)

urlpatterns = [
    path("subscriptions/<uuid:connector_id>/activate", SubscriptionActivateView.as_view(), name="subscription-activate"),
    path("subscriptions/<uuid:connector_id>/pause", SubscriptionPauseView.as_view(), name="subscription-pause"),
    path("subscriptions/<uuid:connector_id>/status", SubscriptionStatusView.as_view(), name="subscription-status"),
]
