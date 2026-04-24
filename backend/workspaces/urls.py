from django.urls import path

from workspaces.views import (
    WorkspaceConnectorListCreateView,
    WorkspaceConnectorDetailView,
    FieldMappingView,
    MappingRunView,
)

urlpatterns = [
    path(
        "workspaces/<uuid:workspace_id>/connectors",
        WorkspaceConnectorListCreateView.as_view(),
        name="workspace-connector-list-create",
    ),
    path(
        "workspaces/<uuid:workspace_id>/connectors/<uuid:connector_id>",
        WorkspaceConnectorDetailView.as_view(),
        name="workspace-connector-detail",
    ),
    path(
        "workspaces/<uuid:workspace_id>/connectors/<uuid:connector_id>/field-mapping",
        FieldMappingView.as_view(),
        name="workspace-field-mapping",
    ),
    path(
        "workspaces/<uuid:workspace_id>/connectors/<uuid:connector_id>/mapping-run",
        MappingRunView.as_view(),
        name="workspace-mapping-run",
    ),
]
