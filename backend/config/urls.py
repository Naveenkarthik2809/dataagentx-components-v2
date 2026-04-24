# config/urls.py
"""Root URL configuration for DataAgentX."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

# API v1 namespace — static path segments ordered before dynamic to prevent route shadowing
api_v1_patterns = [
    # Connectors (static paths first, then dynamic)
    path("", include("connectors.urls")),
    # Workspaces
    path("", include("workspaces.urls")),
    # Pipeline
    path("", include("pipeline.urls")),
    # System
    path("", include("system.urls")),
    # Subscriptions
    path("", include("subscriptions.urls")),
    # Personas
    path("", include("personas.urls")),
    # Agents
    path("", include("agents.urls")),
    # API Keys
    path("", include("api_keys.urls")),
    # Workflows
    path("", include("workflows.urls")),
    # Infrastructure (stubs — 501)
    path("infrastructure/", include("infrastructure.urls")),
]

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
