# pipeline/urls.py
from django.urls import path

from pipeline.views import (
    PipelineGenerateDAGView,
    PipelinePreviewDAGView,
    PipelineTriggerView,
    PipelineValidateView,
)

urlpatterns = [
    path("pipeline/validate", PipelineValidateView.as_view(), name="pipeline-validate"),
    path("pipeline/preview-dag", PipelinePreviewDAGView.as_view(), name="pipeline-preview-dag"),
    path("pipeline/generate-dag", PipelineGenerateDAGView.as_view(), name="pipeline-generate-dag"),
    path("pipeline/trigger", PipelineTriggerView.as_view(), name="pipeline-trigger"),
]
