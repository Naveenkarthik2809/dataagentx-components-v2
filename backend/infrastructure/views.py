# infrastructure/views.py
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.response import ResponseEnvelope

_STUB_MESSAGE = "Feature planned for future release"


class InfrastructureProvisionView(APIView):
    """POST /api/v1/infrastructure/provision — stub provisioning."""

    permission_classes = [AllowAny]

    def post(self, request):
        body, _ = ResponseEnvelope.error(
            message=_STUB_MESSAGE,
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
        )
        return Response(body, status=status.HTTP_501_NOT_IMPLEMENTED)


class InfrastructureDestroyView(APIView):
    """POST /api/v1/infrastructure/destroy — stub destroy."""

    permission_classes = [AllowAny]

    def post(self, request):
        body, _ = ResponseEnvelope.error(
            message=_STUB_MESSAGE,
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
        )
        return Response(body, status=status.HTTP_501_NOT_IMPLEMENTED)


class InfrastructureStatusView(APIView):
    """GET /api/v1/infrastructure/status/<provision_id> — stub status."""

    permission_classes = [AllowAny]

    def get(self, request, provision_id):
        body, _ = ResponseEnvelope.error(
            message=_STUB_MESSAGE,
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
        )
        return Response(body, status=status.HTTP_501_NOT_IMPLEMENTED)


class InfrastructureListView(APIView):
    """GET /api/v1/infrastructure/ — stub list."""

    permission_classes = [AllowAny]

    def get(self, request):
        body, _ = ResponseEnvelope.error(
            message=_STUB_MESSAGE,
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
        )
        return Response(body, status=status.HTTP_501_NOT_IMPLEMENTED)
