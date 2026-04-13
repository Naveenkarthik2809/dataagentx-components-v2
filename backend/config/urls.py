# config/urls.py
"""Root URL configuration for DataAgentX."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

# API v1 namespace (will be populated as domain apps add endpoints)
api_v1_patterns = []

urlpatterns = [
    # Health checks
    path("health/", include("core.health.urls")),
    # OpenAPI schema & docs
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    # Django admin
    path("admin/", admin.site.urls),
    # API v1
    path("api/v1/", include((api_v1_patterns, "api-v1"))),
]
