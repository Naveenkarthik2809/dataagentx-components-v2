# system/urls.py
from django.urls import path

from system.views import SystemMetadataView

urlpatterns = [
    path("system/metadata", SystemMetadataView.as_view(), name="system-metadata"),
]
