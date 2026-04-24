import pytest
from django.urls import include, path


# Provide URL patterns for workspace tests since root urls.py
# may not have wired all app URLs yet.
urlpatterns = [
    path("api/v1/", include("workspaces.urls")),
]


@pytest.fixture(autouse=True)
def use_workspace_urls(settings):
    """Point ROOT_URLCONF at this module so workspace routes resolve."""
    settings.ROOT_URLCONF = "workspaces.tests.conftest"
