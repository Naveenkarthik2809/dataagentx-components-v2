from django.urls import path

from workflows.views import (
    WorkflowCancelView,
    WorkflowPauseView,
    WorkflowResumeView,
    WorkflowRetryView,
    WorkflowStatusView,
    WorkflowTerminateView,
)

urlpatterns = [
    path("workflows/<str:workflow_id>/pause", WorkflowPauseView.as_view(), name="workflow-pause"),
    path("workflows/<str:workflow_id>/resume", WorkflowResumeView.as_view(), name="workflow-resume"),
    path("workflows/<str:workflow_id>/cancel", WorkflowCancelView.as_view(), name="workflow-cancel"),
    path("workflows/<str:workflow_id>/terminate", WorkflowTerminateView.as_view(), name="workflow-terminate"),
    path("workflows/<str:workflow_id>/retry", WorkflowRetryView.as_view(), name="workflow-retry"),
    path("workflows/<str:workflow_id>/status", WorkflowStatusView.as_view(), name="workflow-status"),
]
