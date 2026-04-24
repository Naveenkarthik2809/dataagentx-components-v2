from django.urls import path

from api_keys.views import ApiKeyListCreateView, ApiKeyDetailView

urlpatterns = [
    path("api-keys", ApiKeyListCreateView.as_view(), name="api-key-list-create"),
    path("api-keys/<uuid:key_id>", ApiKeyDetailView.as_view(), name="api-key-detail"),
]
