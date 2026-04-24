# subscriptions/views.py
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.response import ResponseEnvelope
from subscriptions.service import subscription_service


class SubscriptionActivateView(APIView):
    """POST /subscriptions/{connector_id}/activate — activate subscription."""

    permission_classes = [AllowAny]

    def post(self, request, connector_id):
        config = request.data.get("config", {})
        result = subscription_service.activate(connector_id, config)
        body, sc = ResponseEnvelope.success(data=result)
        return Response(body, status=sc)


class SubscriptionPauseView(APIView):
    """POST /subscriptions/{connector_id}/pause — pause subscription."""

    permission_classes = [AllowAny]

    def post(self, request, connector_id):
        result = subscription_service.pause(connector_id)
        if result is None:
            body, sc = ResponseEnvelope.error(
                message=f"Subscription for connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=sc)
        body, sc = ResponseEnvelope.success(data=result)
        return Response(body, status=sc)


class SubscriptionStatusView(APIView):
    """GET /subscriptions/{connector_id}/status — get subscription status."""

    permission_classes = [AllowAny]

    def get(self, request, connector_id):
        result = subscription_service.get_status(connector_id)
        if result is None:
            body, sc = ResponseEnvelope.error(
                message=f"Subscription for connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=sc)
        body, sc = ResponseEnvelope.success(data=result)
        return Response(body, status=sc)
