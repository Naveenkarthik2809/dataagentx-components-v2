# system/views.py
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from connectors.registry import connector_registry
from core.api.response import ResponseEnvelope


PLATFORM_VERSION = "1.0.0"
API_VERSION = "v1"

FEATURE_FLAGS = {
    "pipeline_generation": True,
    "agent_execution": True,
    "cdc_subscriptions": True,
    "infrastructure_provisioning": False,  # deferred
}


class SystemMetadataView(APIView):
    """GET /system/metadata — platform metadata (no auth required)."""

    permission_classes = [AllowAny]

    def get(self, request):
        connectors = connector_registry.list_all()
        connector_types = [
            {
                "type": c.connector_type,
                "display_name": c.display_name,
                "category": c.category,
            }
            for c in connectors
        ]

        data = {
            "platform_version": PLATFORM_VERSION,
            "api_version": API_VERSION,
            "connector_types": connector_types,
            "feature_flags": FEATURE_FLAGS,
        }

        body, status_code = ResponseEnvelope.success(data=data)
        return Response(body, status=status_code)
