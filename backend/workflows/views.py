# workflows/views.py
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.response import ResponseEnvelope


class WorkflowPauseView(APIView):
    """POST /workflows/{workflow_id}/pause — stub pause signal."""

    permission_classes = [AllowAny]

    def post(self, request, workflow_id):
        # Stub: Temporal integration deferred
        body, sc = ResponseEnvelope.success(
            data={
                "workflow_id": workflow_id,
                "status": "paused",
                "message": "Pause signal sent (stub)",
            },
        )
        return Response(body, status=sc)


class WorkflowResumeView(APIView):
    """POST /workflows/{workflow_id}/resume — stub resume signal."""

    permission_classes = [AllowAny]

    def post(self, request, workflow_id):
        body, sc = ResponseEnvelope.success(
            data={
                "workflow_id": workflow_id,
                "status": "running",
                "message": "Resume signal sent (stub)",
            },
        )
        return Response(body, status=sc)


class WorkflowCancelView(APIView):
    """POST /workflows/{workflow_id}/cancel — stub cancellation."""

    permission_classes = [AllowAny]

    def post(self, request, workflow_id):
        body, sc = ResponseEnvelope.success(
            data={
                "workflow_id": workflow_id,
                "status": "cancelled",
                "message": "Cancellation requested (stub)",
            },
        )
        return Response(body, status=sc)


class WorkflowTerminateView(APIView):
    """POST /workflows/{workflow_id}/terminate — stub termination."""

    permission_classes = [AllowAny]

    def post(self, request, workflow_id):
        body, sc = ResponseEnvelope.success(
            data={
                "workflow_id": workflow_id,
                "status": "terminated",
                "message": "Workflow terminated (stub)",
            },
        )
        return Response(body, status=sc)


class WorkflowRetryView(APIView):
    """POST /workflows/{workflow_id}/retry — stub retry."""

    permission_classes = [AllowAny]

    def post(self, request, workflow_id):
        body, sc = ResponseEnvelope.success(
            data={
                "workflow_id": workflow_id,
                "status": "running",
                "message": "Retry initiated (stub)",
            },
        )
        return Response(body, status=sc)


class WorkflowStatusView(APIView):
    """GET /workflows/{workflow_id}/status — stub status query."""

    permission_classes = [AllowAny]

    def get(self, request, workflow_id):
        # Stub: always return a placeholder response
        body, sc = ResponseEnvelope.success(
            data={
                "workflow_id": workflow_id,
                "status": "unknown",
                "start_time": None,
                "end_time": None,
                "error": None,
                "message": "Temporal integration pending (stub)",
            },
        )
        return Response(body, status=sc)
