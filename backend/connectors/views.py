from dataclasses import asdict

from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from connectors.registry import connector_registry
from connectors.service import connector_service
from core.api.response import ResponseEnvelope


# ------------------------------------------------------------------
# Registry views
# ------------------------------------------------------------------


class ConnectorRegistryListView(APIView):
    """GET /connectors/registry — list all supported connector types."""

    permission_classes = [AllowAny]

    def get(self, request):
        connectors = [asdict(c) for c in connector_registry.list_all()]
        body, status_code = ResponseEnvelope.success(data=connectors)
        return Response(body, status=status_code)


class ConnectorRegistryDetailView(APIView):
    """GET /connectors/registry/{connector_type} — detail for one type."""

    permission_classes = [AllowAny]

    def get(self, request, connector_type: str):
        defn = connector_registry.get(connector_type)
        if defn is None:
            body, sc = ResponseEnvelope.error(
                message=f"Connector type '{connector_type}' not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
            return Response(body, status=sc)

        body, sc = ResponseEnvelope.success(data=asdict(defn))
        return Response(body, status=sc)


# ------------------------------------------------------------------
# Connection test view
# ------------------------------------------------------------------


class ConnectorTestView(APIView):
    """POST /connectors/test — test a connection."""

    permission_classes = [AllowAny]

    def post(self, request):
        params = request.data
        result = connector_service.test_connection(params)
        body, sc = ResponseEnvelope.success(data=result)
        return Response(body, status=sc)


# ------------------------------------------------------------------
# Metadata views
# ------------------------------------------------------------------


class ConnectorSchemasView(APIView):
    """GET /connectors/{connector_id}/metadata/schemas"""

    permission_classes = [AllowAny]

    def get(self, request, connector_id):
        schemas = connector_service.get_schemas(connector_id)
        body, sc = ResponseEnvelope.success(data=schemas)
        return Response(body, status=sc)


class ConnectorTablesView(APIView):
    """GET /connectors/{connector_id}/metadata/tables"""

    permission_classes = [AllowAny]

    def get(self, request, connector_id):
        schema = request.query_params.get("schema")
        tables = connector_service.get_tables(connector_id, schema)
        body, sc = ResponseEnvelope.success(data=tables)
        return Response(body, status=sc)


class ConnectorColumnsView(APIView):
    """GET /connectors/{connector_id}/metadata/columns/{table_name}"""

    permission_classes = [AllowAny]

    def get(self, request, connector_id, table_name: str):
        columns = connector_service.get_columns(connector_id, table_name)
        body, sc = ResponseEnvelope.success(data=columns)
        return Response(body, status=sc)


# ------------------------------------------------------------------
# OAuth views
# ------------------------------------------------------------------


class OAuthAuthorizeView(APIView):
    """GET /connectors/oauth/{connector_type}/authorize"""

    permission_classes = [AllowAny]

    def get(self, request, connector_type: str):
        workspace_id = request.query_params.get("workspace_id", "")
        redirect_uri = request.query_params.get("redirect_uri", "")
        url = connector_service.get_oauth_authorize_url(
            connector_type, workspace_id, redirect_uri,
        )
        body, sc = ResponseEnvelope.success(data={"authorize_url": url})
        return Response(body, status=sc)


class OAuthCallbackView(APIView):
    """GET /connectors/oauth/{connector_type}/callback"""

    permission_classes = [AllowAny]

    def get(self, request, connector_type: str):
        code = request.query_params.get("code", "")
        result = connector_service.handle_oauth_callback(connector_type, code)
        body, sc = ResponseEnvelope.success(data=result)
        return Response(body, status=sc)


class OAuthRefreshView(APIView):
    """POST /connectors/oauth/{connector_type}/refresh"""

    permission_classes = [AllowAny]

    def post(self, request, connector_type: str):
        connector_id = request.data.get("connector_id")
        result = connector_service.refresh_oauth_tokens(connector_id)
        body, sc = ResponseEnvelope.success(data=result)
        return Response(body, status=sc)
