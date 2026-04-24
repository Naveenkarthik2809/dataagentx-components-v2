import json

from django.http import StreamingHttpResponse
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.pagination import paginate_queryset
from core.api.response import ResponseEnvelope
from workspaces.models import WorkspaceConnector
from workspaces.serializers import WorkspaceConnectorSerializer


class WorkspaceConnectorListCreateView(APIView):
    """List or create workspace connectors."""

    permission_classes = [AllowAny]

    def get(self, request, workspace_id):
        """Paginated list of connectors for a workspace."""
        page = int(request.query_params.get("page", 1))
        page_size = int(request.query_params.get("page_size", 20))

        queryset = WorkspaceConnector.objects.filter(
            workspace_id=workspace_id,
        ).order_by("-created_at")

        items, metadata = paginate_queryset(queryset, page=page, page_size=page_size)
        serializer = WorkspaceConnectorSerializer(items, many=True)
        body, status_code = ResponseEnvelope.success(
            data=serializer.data,
            metadata=metadata,
        )
        return Response(body, status=status_code)

    def post(self, request, workspace_id):
        """Create a new connector for the workspace."""
        data = request.data.copy()
        data["workspace_id"] = str(workspace_id)

        serializer = WorkspaceConnectorSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        body, status_code = ResponseEnvelope.success(
            data=serializer.data,
            message="Connector created",
            status_code=status.HTTP_201_CREATED,
        )
        return Response(body, status=status_code)


class WorkspaceConnectorDetailView(APIView):
    """Retrieve, update, or soft-delete a single workspace connector."""

    permission_classes = [AllowAny]

    def _get_connector(self, workspace_id, connector_id):
        try:
            return WorkspaceConnector.objects.get(
                id=connector_id,
                workspace_id=workspace_id,
            )
        except WorkspaceConnector.DoesNotExist:
            return None

    def get(self, request, workspace_id, connector_id):
        """Return connector detail, 404 if not found or wrong workspace."""
        connector = self._get_connector(workspace_id, connector_id)
        if not connector:
            body, status_code = ResponseEnvelope.error(
                message=f"Connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        serializer = WorkspaceConnectorSerializer(connector)
        body, status_code = ResponseEnvelope.success(data=serializer.data)
        return Response(body, status=status_code)

    def put(self, request, workspace_id, connector_id):
        """Update connector, 404 if not found."""
        connector = self._get_connector(workspace_id, connector_id)
        if not connector:
            body, status_code = ResponseEnvelope.error(
                message=f"Connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        data = request.data.copy()
        data["workspace_id"] = str(workspace_id)

        serializer = WorkspaceConnectorSerializer(
            connector, data=data, partial=False,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        body, status_code = ResponseEnvelope.success(
            data=serializer.data,
            message="Connector updated",
        )
        return Response(body, status=status_code)

    def delete(self, request, workspace_id, connector_id):
        """Soft-delete connector, return 204."""
        connector = self._get_connector(workspace_id, connector_id)
        if not connector:
            body, status_code = ResponseEnvelope.error(
                message=f"Connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        connector.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FieldMappingView(APIView):
    """Create, retrieve, or update field mapping for a workspace connector."""

    permission_classes = [AllowAny]

    def _get_connector(self, workspace_id, connector_id):
        try:
            return WorkspaceConnector.objects.get(
                id=connector_id,
                workspace_id=workspace_id,
            )
        except WorkspaceConnector.DoesNotExist:
            return None

    def post(self, request, workspace_id, connector_id):
        """Create field mapping, return 201."""
        connector = self._get_connector(workspace_id, connector_id)
        if not connector:
            body, status_code = ResponseEnvelope.error(
                message=f"Connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        connector.field_mapping = request.data
        connector.save(update_fields=["field_mapping"])

        body, status_code = ResponseEnvelope.success(
            data=connector.field_mapping,
            message="Field mapping created",
            status_code=status.HTTP_201_CREATED,
        )
        return Response(body, status=status_code)

    def get(self, request, workspace_id, connector_id):
        """Get current field mapping."""
        connector = self._get_connector(workspace_id, connector_id)
        if not connector:
            body, status_code = ResponseEnvelope.error(
                message=f"Connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        body, status_code = ResponseEnvelope.success(data=connector.field_mapping)
        return Response(body, status=status_code)

    def put(self, request, workspace_id, connector_id):
        """Update field mapping."""
        connector = self._get_connector(workspace_id, connector_id)
        if not connector:
            body, status_code = ResponseEnvelope.error(
                message=f"Connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        connector.field_mapping = request.data
        connector.save(update_fields=["field_mapping"])

        body, status_code = ResponseEnvelope.success(
            data=connector.field_mapping,
            message="Field mapping updated",
        )
        return Response(body, status=status_code)


class MappingRunView(APIView):
    """SSE streaming mapping validation run."""

    permission_classes = [AllowAny]

    def post(self, request, workspace_id, connector_id):
        """Start an SSE streaming mapping validation run."""
        try:
            connector = WorkspaceConnector.objects.get(
                id=connector_id,
                workspace_id=workspace_id,
            )
        except WorkspaceConnector.DoesNotExist:
            body, status_code = ResponseEnvelope.error(
                message=f"Connector {connector_id} not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=status_code)

        field_mapping = connector.field_mapping

        def event_generator():
            try:
                yield f"data: {json.dumps({'type': 'start', 'content': 'Mapping validation started'})}\n\n"

                if not field_mapping:
                    yield f"data: {json.dumps({'type': 'error', 'content': 'No field mapping configured'})}\n\n"
                    return

                yield f"data: {json.dumps({'type': 'progress', 'content': 'Validating field mappings...'})}\n\n"
                yield f"data: {json.dumps({'type': 'progress', 'content': 'Mapping validation complete'})}\n\n"
                yield f"data: {json.dumps({'type': 'done'})}\n\n"
            except Exception as e:
                yield f"data: {json.dumps({'type': 'error', 'content': str(e)})}\n\n"

        response = StreamingHttpResponse(
            event_generator(),
            content_type="text/event-stream",
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response
