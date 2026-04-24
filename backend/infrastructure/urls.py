from django.urls import path

from infrastructure.views import (
    InfrastructureProvisionView,
    InfrastructureDestroyView,
    InfrastructureStatusView,
    InfrastructureListView,
)

urlpatterns = [
    path("provision", InfrastructureProvisionView.as_view(), name="infra-provision"),
    path("destroy", InfrastructureDestroyView.as_view(), name="infra-destroy"),
    path("status/<uuid:provision_id>", InfrastructureStatusView.as_view(), name="infra-status"),
    path("", InfrastructureListView.as_view(), name="infra-list"),
]
