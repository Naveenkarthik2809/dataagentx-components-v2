from django.urls import path

from connectors.views import (
    ConnectorColumnsView,
    ConnectorRegistryDetailView,
    ConnectorRegistryListView,
    ConnectorSchemasView,
    ConnectorTablesView,
    ConnectorTestView,
    OAuthAuthorizeView,
    OAuthCallbackView,
    OAuthRefreshView,
)

urlpatterns = [
    # Static paths first
    path("connectors/registry", ConnectorRegistryListView.as_view(), name="connector-registry-list"),
    path("connectors/registry/<str:connector_type>", ConnectorRegistryDetailView.as_view(), name="connector-registry-detail"),
    path("connectors/test", ConnectorTestView.as_view(), name="connector-test"),
    # OAuth paths (static prefix before dynamic connector_id)
    path("connectors/oauth/<str:connector_type>/authorize", OAuthAuthorizeView.as_view(), name="connector-oauth-authorize"),
    path("connectors/oauth/<str:connector_type>/callback", OAuthCallbackView.as_view(), name="connector-oauth-callback"),
    path("connectors/oauth/<str:connector_type>/refresh", OAuthRefreshView.as_view(), name="connector-oauth-refresh"),
    # Dynamic metadata paths last
    path("connectors/<uuid:connector_id>/metadata/schemas", ConnectorSchemasView.as_view(), name="connector-metadata-schemas"),
    path("connectors/<uuid:connector_id>/metadata/tables", ConnectorTablesView.as_view(), name="connector-metadata-tables"),
    path("connectors/<uuid:connector_id>/metadata/columns/<str:table_name>", ConnectorColumnsView.as_view(), name="connector-metadata-columns"),
]
